/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import {
  AttackStrengthOption,
  GameState,
  HeroEntity,
  ProjectileEntity,
  StatusPropertyTag,
  SubWeaponId,
} from '../types';
import { soundManager } from '../utils/audio';
import {
  spawnBowserFireSpark,
  spawnExplosion,
  spawnFireballPop,
  spawnScoreEffect,
  spawnSlashArc,
  spawnSophiaExplosion,
  spawnStarBurst,
} from './effects';
import { damageEnemy } from './enemies';
import { InputSnapshot, isJustPressed } from './input';
import { nextUid } from './levels';
import { aabbOverlap, damagePlayer, getHeroCollisionBounds, hitBlockFromBelow, hitBlockWithProjectile, isSolidAt } from './physics';
import { getSophiaBulletRotation, getSophiaCannonAim, getSophiaTripleMissileRotation } from './sophia';
import {
  UPGRADE_TO_SUBWEAPON,
  addUpgradeFlag,
  applySingleExclusionAndReplaceable,
  hasCharUpgrade,
} from './upgrades';

function isSophiaHomingTargetEligible(state: GameState, enemy: GameState['enemies'][number]): boolean {
  if (enemy.state === 'dead' || enemy.state === 'squished') return false;
  const left = state.cameraX;
  const right = state.cameraX + SCREEN_WIDTH;
  const top = state.cameraY;
  const bottom = state.cameraY + 480;
  return (
    enemy.x + enemy.width / 2 >= left &&
    enemy.x - enemy.width / 2 <= right &&
    enemy.y >= top &&
    enemy.y - enemy.height <= bottom
  );
}

function findSophiaHomingTarget(
  state: GameState,
  x: number,
  y: number
): GameState['enemies'][number] | undefined {
  let target: GameState['enemies'][number] | undefined;
  let initialDistance = Number.POSITIVE_INFINITY;
  for (const enemy of state.enemies) {
    if (!isSophiaHomingTargetEligible(state, enemy)) continue;
    const distance = Math.hypot(enemy.x - x, enemy.y - enemy.height / 2 - y);
    if (!target) {
      target = enemy;
      initialDistance = distance;
    } else if (distance < initialDistance) {
      target = enemy;
    }
  }
  return target;
}

const MAX_WPN_ENGY = 112;

export const DAMAGE_VALUE = {
  MARIO_FIREBALL: 1000,
  MEGAMAN_BUSTER: 100,
  BASS_BUSTER: 50,
  SAMUS_MISSILE: 400,
  BOWSER_STOMP: 1000,
} as const;

const ATTACK_STRENGTH_MULT: Record<AttackStrengthOption, number> = {
  very_weak: 0.66,
  weak: 0.75,
  normal: 1,
  strong: 1.75,
  very_strong: 3,
};

export function getAttackMultiplier(state: GameState): number {
  const opt = state.settingsSnapshot?.attackStrength ?? 'normal';
  return ATTACK_STRENGTH_MULT[opt] ?? 1;
}

export function scaleDamage(state: GameState, baseDmg: number): number {
  if (baseDmg >= 999999) return 999999;
  return Math.max(1, Math.round(baseDmg * getAttackMultiplier(state)));
}

export function findOverlappingSolidTiles(
  state: GameState,
  x: number,
  y: number,
  width: number,
  height: number
): Array<{ col: number; row: number }> {
  const c0 = Math.floor(x / TILE_SIZE);
  const c1 = Math.floor((x + Math.max(0.01, width) - 0.01) / TILE_SIZE);
  const r0 = Math.floor(y / TILE_SIZE);
  const r1 = Math.floor((y + Math.max(0.01, height) - 0.01) / TILE_SIZE);
  const hits: Array<{ col: number; row: number }> = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (isSolidAt(state, c, r)) {
        hits.push({ col: c, row: r });
      }
    }
  }
  return hits;
}

function findOverlappingBlockTiles(
  state: GameState,
  x: number,
  y: number,
  width: number,
  height: number
): Array<{ col: number; row: number }> {
  const c0 = Math.floor(x / TILE_SIZE);
  const c1 = Math.floor((x + Math.max(0.01, width) - 0.01) / TILE_SIZE);
  const r0 = Math.floor(y / TILE_SIZE);
  const r1 = Math.floor((y + Math.max(0.01, height) - 0.01) / TILE_SIZE);
  const hits: Array<{ col: number; row: number }> = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const tile = state.tiles[r]?.[c];
      if (tile && !tile.broken && (tile.kind === 'brick' || tile.kind === 'qblock' || tile.kind === 'ice_block')) {
        hits.push({ col: c, row: r });
      }
    }
  }
  return hits;
}

function hitTilesInMeleeBox(
  state: GameState,
  x: number,
  y: number,
  width: number,
  height: number,
  canBreakBrick: boolean
): void {
  const effectiveBreak = canBreakBrick || Boolean(state.activeCheats?.alwaysBreakBricks);
  for (const { col, row } of findOverlappingBlockTiles(state, x, y, width, height)) {
    hitBlockFromBelow(state, col, row, effectiveBreak);
  }
}

function getWeaponEnergyCost(subWeapon: SubWeaponId): number {
  switch (subWeapon) {
    case 'metal_blade':
    case 'screw_crusher':
    case 'magma_bazooka':
      return 2;
    case 'pharaoh_shot':
    case 'rush_coil':
    case 'charge_kick':
    case 'flame_blast':
      return 4;
    case 'super_arm':
    case 'hard_knuckle':
      return 8;
    case 'water_shield':
      return 16;
    default:
      return 1;
  }
}

function spendWeaponEnergyOrAmmo(state: GameState, p: HeroEntity, subWeapon: SubWeaponId, fallbackCost = 1): boolean {
  if (state.activeCheats?.infiniteAmmo) return true;
  if (p.type === 'megaman' || p.type === 'bass') {
    const cost = getWeaponEnergyCost(subWeapon);
    const cur = p.weaponEnergy[subWeapon] ?? MAX_WPN_ENGY;
    if (cur < cost) return false;
    p.weaponEnergy[subWeapon] = Math.max(0, cur - cost);
    p.ammo = Math.round((p.weaponEnergy[subWeapon] / MAX_WPN_ENGY) * p.maxAmmo);
    return true;
  }
  if (p.type === 'link' && (subWeapon === 'boomerang' || subWeapon === 'magic_boomerang')) {
    return true;
  }
  const cost =
    p.type === 'simon' && subWeapon === 'stopwatch'
      ? 5
      : p.type === 'ryu' && subWeapon === 'shuriken'
      ? 3
      : p.type === 'ryu' && (subWeapon === 'windmill_shuriken' || subWeapon === 'fire_wheel')
      ? 5
      : fallbackCost;
  if (p.ammo < cost) return false;
  p.ammo -= cost;
  return true;
}

function canMegaManCharge(p: HeroEntity): boolean {
  if (p.type !== 'megaman') return false;
  // AS3 MegaManBase.as: Rock (NES=16, SNES=17) & Rokko Chan (11) cannot charge shot
  if (p.skinNum === 16 || p.skinNum === 17 || p.skinNum === 11) return false;
  return true;
}

function updateHammerPickupAura(state: GameState): void {
  const p = state.player;
  const timer = Math.max(p.hammerWeaponTimer ?? 0, p.hammerTimer ?? 0);
  if (timer <= 0) return;

  const pose = p.hammerWeaponPose ?? p.hammerFrame ?? 'above';
  const dir = p.facing;
  const hx = pose === 'above' ? p.x - 16 : dir > 0 ? p.x + 8 : p.x - 42;
  const hy = pose === 'above' ? p.y - p.height - 28 : p.y - p.height * 0.78;
  const hw = pose === 'above' ? 32 : 34;
  const hh = 28;

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    if (pr.owner !== 'enemy') continue;
    if (aabbOverlap(hx, hy, hw, hh, pr.x - pr.width / 2, pr.y - pr.height / 2, pr.width, pr.height)) {
      spawnFireballPop(state, pr.x, pr.y);
      state.projectiles.splice(i, 1);
    }
  }
  hitTilesInMeleeBox(state, hx, hy, hw, hh, true);
}

function getSamusActiveShotCount(state: GameState): number {
  return state.projectiles.filter(
    (pr) =>
      pr.owner === 'player' &&
      (pr.kind === 'samus_beam' ||
        pr.kind === 'samus_ice' ||
        pr.kind === 'samus_wave' ||
        pr.kind === 'missile')
  ).length;
}

function isClassicSamusActive(state: GameState, p: HeroEntity): boolean {
  return (
    p.type === 'samus' &&
    (state.settingsSnapshot?.powerupMode === 'classic' || Boolean(state.activeCheats?.classicSamus))
  );
}

function fireSamusMissile(state: GameState, p: HeroEntity, shootUp: boolean): boolean {
  if (getSamusActiveShotCount(state) >= 3) return false;
  if (!spendWeaponEnergyOrAmmo(state, p, 'missile', 1)) return false;
  const dir = p.facing;
  const startY = shootUp ? p.y - p.height - 6 : p.y - p.height * 0.62;
  soundManager.playSound('samusMissile');
  state.projectiles.push({
    id: nextUid('prj'),
    owner: 'player',
    kind: 'missile',
    x: shootUp ? p.x + dir * 2 : p.x + dir * 18,
    y: startY,
    vx: shootUp ? 0 : dir * 420,
    vy: shootUp ? -420 : 0,
    width: 24,
    height: 14,
    damage: scaleDamage(state, 400),
    facing: dir,
    age: 0,
    maxAge: 1.8,
    bounces: 0,
    gravityScale: 0,
    properties: ['explosive', 'pierce_armor'],
  });
  return true;
}

function firePharaohShot(state: GameState, holdDuration: number): void {
  const activePharaoh = state.projectiles.filter(
    (pr) => pr.owner === 'player' && pr.kind === 'pharaoh_shot'
  ).length;
  if (activePharaoh >= 1) return;
  const p = state.player;
  const dir = p.facing;
  const tier = holdDuration >= 0.85 ? 'big' : holdDuration >= 0.35 ? 'med' : 'small';
  if (!spendWeaponEnergyOrAmmo(state, p, 'pharaoh_shot', tier === 'big' ? 8 : 4)) return;
  const baseDmg = tier === 'big' ? 400 : tier === 'med' ? 200 : 150;
  const size = tier === 'big' ? 32 : tier === 'med' ? 24 : 18;
  soundManager.playSound(tier === 'big' ? 'megaManPharaohBig' : 'megaManPharaohSmall');
  p.shootAnimTimer = 0.25;
  state.projectiles.push({
    id: nextUid('prj'),
    owner: 'player',
    kind: 'pharaoh_shot',
    x: p.x + dir * 18,
    y: tier === 'big' ? p.y - p.height - 8 : p.y - p.height * 0.58,
    vx: dir * (tier === 'big' ? 430 : 390),
    vy: 0,
    width: size,
    height: size,
    damage: scaleDamage(state, baseDmg),
    facing: dir,
    age: 0,
    maxAge: 1.6,
    bounces: 0,
    gravityScale: 0,
    properties: tier === 'big' ? ['fire', 'pierce_armor', 'pierce_always'] : ['fire', 'pierce_armor'],
  });
}

function fireSubWeapon(state: GameState, input: InputSnapshot): void {
  const p = state.player;
  const dir = p.facing;
  const cx = p.x + dir * 14;
  const cy = p.y - p.height * 0.58;

  // Release orbiting Water Shield outward if already active (MegaManBase.as)
  if (p.subWeapon === 'water_shield') {
    const activeOrbs = state.projectiles.filter(
      (pr) => pr.owner === 'player' && pr.kind === 'water_shield_orb' && !pr.releasedShield
    );
    if (activeOrbs.length > 0) {
      soundManager.playSound('waterShieldExpand');
      for (const orb of activeOrbs) {
        orb.releasedShield = true;
        const ang = orb.orbitAngle ?? 0;
        orb.vx = Math.cos(ang) * 340;
        orb.vy = Math.sin(ang) * 340;
        orb.maxAge = orb.age + 1.4;
      }
      p.shootAnimTimer = 0.22;
      return;
    }
  }

  // Simon Double / Triple Shot simultaneous limit check (Simon.as)
  if (p.type === 'simon' && p.subWeapon !== 'stopwatch') {
    const activeSimonSubs = state.projectiles.filter(
      (pr) =>
        pr.owner === 'player' &&
        (pr.kind === 'dagger' || pr.kind === 'simon_axe' || pr.kind === 'simon_cross' || pr.kind === 'holy_water')
    ).length;
    const maxConcurrent = p.doubleShotLevel ?? 1;
    if (activeSimonSubs >= maxConcurrent) return;
  }

  p.shootAnimTimer = 0.22;

  if (p.type === 'sophia' && (p.subWeapon === 'sophia_missile' || p.subWeapon === 'homing_missile')) {
    const aim = getSophiaCannonAim(p, input);
    if (p.subWeapon === 'sophia_missile') {
      if (state.projectiles.some((projectile) => projectile.kind === 'sophia_missile')) return;
      if (!state.activeCheats?.infiniteAmmo && (p.sophiaMissileAmmo ?? 0) < 3) return;
      if (!state.activeCheats?.infiniteAmmo) p.sophiaMissileAmmo = (p.sophiaMissileAmmo ?? 0) - 3;
      const axis = aim.x !== 0 ? 'x' : 'y';
      const direction = (axis === 'x' ? aim.x : aim.y) as -1 | 1;
      const launchRotation = getSophiaTripleMissileRotation(p, aim);
      for (const spread of [-1, 0, 1]) {
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'sophia_missile',
          x: aim.originX,
          y: aim.originY,
          vx: axis === 'x' ? 0 : spread * 120,
          vy: axis === 'y' ? 0 : spread * 120,
          width: 24,
          height: 14,
          damage: 3,
          facing: aim.facing,
          age: 0,
          maxAge: 2.8,
          bounces: 0,
          gravityScale: 0,
          properties: [],
          missileAxis: axis,
          missileDirection: direction,
          ...(launchRotation === undefined ? {} : { rotationDeg: launchRotation }),
        });
      }
    } else {
      const count = state.projectiles.filter((projectile) => projectile.kind === 'homing_missile').length;
      if (count >= 4) return;
      const target = findSophiaHomingTarget(state, aim.originX, aim.originY);
      if (!target || (!state.activeCheats?.infiniteAmmo && (p.sophiaHomingMissileAmmo ?? 0) < 1)) return;
      if (!state.activeCheats?.infiniteAmmo) p.sophiaHomingMissileAmmo = (p.sophiaHomingMissileAmmo ?? 0) - 1;
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'homing_missile',
        x: aim.originX,
        y: aim.originY,
        vx: 0,
        vy: 0,
        width: 24,
        height: 14,
        damage: 3,
        facing: aim.facing,
        age: 0,
        maxAge: 12,
        bounces: 0,
        gravityScale: 0,
        properties: [],
        targetEnemyId: target.id,
        missileSpeed: 0,
        inactiveTimer: 0,
      });
    }
    soundManager.playSound('sophiaMissile');
    return;
  }

  switch (p.subWeapon) {
    case 'boomerang':
    case 'magic_boomerang': {
      const activeBoom = state.projectiles.some(
        (pr) => pr.owner === 'player' && (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang')
      );
      if (activeBoom) return;
      const isMagic = p.subWeapon === 'magic_boomerang';
      soundManager.setLoop('link-boomerang', 'boomerang', true);
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: isMagic ? 'magic_boomerang' : 'boomerang',
        x: cx,
        y: cy,
        vx: dir * (isMagic ? 390 : 310),
        vy: 0,
        width: 22,
        height: 22,
        damage: scaleDamage(state, isMagic ? 350 : 200),
        facing: dir,
        age: 0,
        maxAge: 2.2,
        bounces: 0,
        gravityScale: 0,
        properties: isMagic ? ['pierce_armor', 'pierce_always'] : ['pierce_always'],
        returning: false,
      });
      break;
    }
    case 'bomb': {
      const activeBombs = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'link_bomb'
      ).length;
      if (activeBombs >= 3) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'bomb', 1)) return;
      soundManager.playSound('linkSetBomb');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'link_bomb',
        x: cx,
        y: cy,
        vx: dir * 140,
        vy: -180,
        width: 22,
        height: 22,
        damage: scaleDamage(state, 800),
        facing: dir,
        age: 0,
        maxAge: 1.25,
        bounces: 1,
        gravityScale: 1,
        properties: ['explosive', 'pierce_armor'],
      });
      break;
    }
    case 'bow': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'bow', 1)) return;
      const isZelda = p.type === 'link' && (p.skinNum === 7 || p.skinNum === 15 || p.skinNum === 17);
      soundManager.playSound('bow');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'arrow',
        x: cx,
        y: cy,
        vx: dir * 480,
        vy: 0,
        width: 26,
        height: 10,
        damage: scaleDamage(state, isZelda ? 400 : 350),
        facing: dir,
        age: 0,
        maxAge: 1.4,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_armor'],
      });
      break;
    }
    case 'metal_blade': {
      const activeMb = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'metal_blade'
      ).length;
      if (activeMb >= 3) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'metal_blade', 2)) return;
      soundManager.playSound('megaManMetalBlade');
      const ax = p.aimX || dir;
      const ay = p.aimY;
      const len = Math.hypot(ax, ay) || 1;
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'metal_blade',
        x: cx,
        y: cy,
        vx: (ax / len) * 430,
        vy: (ay / len) * 430,
        width: 22,
        height: 22,
        damage: scaleDamage(state, 150),
        facing: dir,
        age: 0,
        maxAge: 1.5,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_armor', 'pierce_always'],
      });
      break;
    }
    case 'pharaoh_shot': {
      firePharaohShot(state, 0);
      break;
    }
    case 'flame_blast': {
      const activeFb = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'flame_blast'
      ).length;
      if (activeFb >= 3) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'flame_blast', 4)) return;
      soundManager.playSound('fireball');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'flame_blast',
        x: cx,
        y: cy,
        vx: dir * 270,
        vy: -140,
        width: 24,
        height: 24,
        damage: scaleDamage(state, 350),
        facing: dir,
        age: 0,
        maxAge: 1.6,
        bounces: 0,
        gravityScale: 0.75,
        properties: ['fire', 'pierce_armor'],
      });
      break;
    }
    case 'hard_knuckle': {
      const activeHk = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'hard_knuckle'
      ).length;
      if (activeHk >= 1) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'hard_knuckle', 8)) return;
      soundManager.playSound('chargeShot');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'hard_knuckle',
        x: cx,
        y: cy,
        vx: dir * 340,
        vy: p.aimY * 140,
        width: 28,
        height: 24,
        damage: scaleDamage(state, 800),
        facing: dir,
        age: 0,
        maxAge: 1.6,
        bounces: 0,
        gravityScale: 0,
        properties: ['explosive', 'pierce_armor'],
      });
      break;
    }
    case 'screw_crusher': {
      const activeSc = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'screw_crusher'
      ).length;
      if (activeSc >= 4) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'screw_crusher', 2)) return;
      soundManager.playSound('screwCrusher');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'screw_crusher',
        x: cx,
        y: cy,
        vx: dir * 280,
        vy: -260,
        width: 24,
        height: 24,
        damage: scaleDamage(state, 175),
        facing: dir,
        age: 0,
        maxAge: 1.6,
        bounces: 0,
        gravityScale: 0.7,
        properties: ['pierce_armor', 'pierce_always'],
      });
      break;
    }
    case 'water_shield': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'water_shield', 14)) return;
      soundManager.playSound('waterShield');
      for (let i = 0; i < 4; i++) {
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'water_shield_orb',
          x: p.x,
          y: p.y - p.height / 2,
          vx: 0,
          vy: 0,
          width: 20,
          height: 20,
          damage: scaleDamage(state, 275),
          facing: dir,
          age: 0,
          maxAge: 6.5,
          bounces: 0,
          gravityScale: 0,
          properties: ['pierce_always', 'pierce_armor'],
          orbitAngle: (Math.PI * 2 * i) / 4,
          orbitRadius: 36,
          releasedShield: false,
        });
      }
      break;
    }
    case 'rush_coil': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'rush_coil', 16)) return;
      // Remove any prior active Rush before teleporting in a new one (Rush.as)
      state.pickups = state.pickups.filter((pk) => pk.kind !== 'rush_companion');
      const spawnX = Math.max(24, Math.min(state.worldWidth - 24, p.x + dir * 40));
      const spawnY = Math.max(48, p.y - 110);
      soundManager.playSound('spring');
      spawnStarBurst(state, spawnX, spawnY, '#EF4444');
      state.pickups.push({
        id: nextUid('rush'),
        kind: 'rush_companion',
        x: spawnX,
        y: spawnY,
        vx: 0,
        vy: 140,
        width: 32,
        height: 24,
        emergeTimer: 0,
        emergeStartY: spawnY,
        bounces: false,
        gravityScale: 1,
        age: 0,
        collected: false,
        rushState: 'fall',
        rushTimer: 4.0,
      });
      break;
    }
    case 'missile': {
      fireSamusMissile(state, p, input.up && !input.down);
      break;
    }
    case 'dagger': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'dagger', 1)) return;
      soundManager.playSound('dagger');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'dagger',
        x: cx,
        y: cy,
        vx: dir * 460,
        vy: 0,
        width: 24,
        height: 10,
        damage: scaleDamage(state, 300),
        facing: dir,
        age: 0,
        maxAge: 1.2,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_armor'],
      });
      break;
    }
    case 'axe': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'axe', 1)) return;
      soundManager.setLoop('simon-axe', 'axe', true);
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'simon_axe',
        x: cx,
        y: cy - 8,
        vx: dir * 195,
        vy: -470,
        width: 24,
        height: 24,
        damage: scaleDamage(state, 350),
        facing: dir,
        age: 0,
        maxAge: 1.8,
        bounces: 0,
        gravityScale: 0.95,
        properties: ['pierce_armor', 'pierce_always'],
      });
      break;
    }
    case 'cross': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'cross', 2)) return;
      soundManager.setLoop('simon-cross', 'cross', true);
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'simon_cross',
        x: cx,
        y: cy,
        vx: dir * 320,
        vy: 0,
        width: 24,
        height: 24,
        damage: scaleDamage(state, 300),
        facing: dir,
        age: 0,
        maxAge: 2.3,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_always', 'pierce_armor'],
        returning: false,
      });
      break;
    }
    case 'holy_water': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'holy_water', 1)) return;
      soundManager.playSound('holyWater');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'holy_water',
        x: cx,
        y: cy,
        vx: dir * 185,
        vy: -160,
        width: 20,
        height: 20,
        damage: scaleDamage(state, 50),
        facing: dir,
        age: 0,
        maxAge: 1.8,
        bounces: 0,
        gravityScale: 0.9,
        properties: ['fire', 'pierce_armor'],
      });
      break;
    }
    case 'stopwatch': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'stopwatch', 5)) return;
      state.stopwatchTimer = 3.0; // AS3 Simon.as STOPWATCH_DUR = 3000ms
      soundManager.playSound('stopwatch');
      spawnStarBurst(state, p.x, p.y - p.height / 2, '#60A5FA');
      break;
    }
    case 'shuriken':
    case 'windmill_shuriken': {
      if (state.projectiles.some((pr) => pr.owner === 'player' && pr.kind === p.subWeapon)) return;
      const ryuCost = p.subWeapon === 'windmill_shuriken' ? 5 : 3;
      if (!spendWeaponEnergyOrAmmo(state, p, p.subWeapon, ryuCost)) return;
      soundManager.playSound(
        p.subWeapon === 'windmill_shuriken' ? 'windmillShuriken' : 'shuriken'
      );
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: p.subWeapon,
        x: cx,
        y: cy,
        vx: dir * 420,
        vy: 0,
        width: 22,
        height: 22,
        damage: scaleDamage(state, 300),
        facing: dir,
        age: 0,
        maxAge: 2.0,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_always', 'pierce_armor'],
        returning: false,
      });
      break;
    }
    case 'magma_bazooka': {
      if (state.projectiles.some((pr) => pr.owner === 'player' && pr.kind === 'magma_bazooka')) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'magma_bazooka', 2)) return;
      soundManager.playSound('megaManMagmaBazooka');
      for (const angDeg of [-22, 0, 22]) {
        const ang = (angDeg * Math.PI) / 180;
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'magma_bazooka',
          x: cx,
          y: cy,
          vx: dir * Math.cos(ang) * 390,
          vy: Math.sin(ang) * 390,
          width: 18,
          height: 18,
          damage: scaleDamage(state, 100),
          facing: dir,
          age: 0,
          maxAge: 1.0,
          bounces: 0,
          gravityScale: 0,
          properties: ['fire', 'pierce_armor'],
        });
      }
      break;
    }
    case 'charge_kick': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'charge_kick', 4)) return;
      p.slideTimer = 0.38;
      p.dashTimer = 0.38;
      p.attackSlide = true;
      p.vx = dir * 320;
      soundManager.playSound('chargeShot');
      break;
    }
    case 'super_arm': {
      if (!spendWeaponEnergyOrAmmo(state, p, 'super_arm', 8)) return;
      soundManager.playSound('chargeShot');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'hard_knuckle',
        x: cx,
        y: cy,
        vx: dir * 340,
        vy: -120,
        width: 28,
        height: 28,
        damage: scaleDamage(state, 800),
        facing: dir,
        age: 0,
        maxAge: 1.5,
        bounces: 0,
        gravityScale: 0.75,
        properties: ['pierce_armor', 'pierce_always'],
      });
      break;
    }
    case 'fire_wheel': {
      if (state.projectiles.some((pr) => pr.owner === 'player' && pr.kind === 'fire_wheel')) return;
      if (!spendWeaponEnergyOrAmmo(state, p, 'fire_wheel', 5)) return;
      soundManager.playSound('fireWheel');
      for (let i = -1; i <= 1; i++) {
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'fire_wheel',
          x: p.x + dir * 16,
          y: p.y - p.height / 2 + i * 24,
          vx: dir * 320,
          vy: i * 160,
          width: 26,
          height: 26,
          damage: scaleDamage(state, 400),
          facing: dir,
          age: 0,
          maxAge: 1.5,
          bounces: 0,
          gravityScale: 0,
          properties: ['fire', 'pierce_always', 'pierce_armor'],
        });
      }
      break;
    }
    default:
      break;
  }
}

export function handlePlayerCombat(
  state: GameState,
  input: InputSnapshot,
  prevInput: InputSnapshot,
  dt: number
): void {
  const p = state.player;
  if (p.dead || p.goalState || p.pipeState) return;

  updateHammerPickupAura(state);

  const pressedAttack = isJustPressed(input, prevInput, 'attack');
  const pressedRun = isJustPressed(input, prevInput, 'run');

  // Cycle unlocked weapons with Select button (or toggle Classic Samus missile mode)
  if (isJustPressed(input, prevInput, 'select')) {
    if (isClassicSamusActive(state, p)) {
      p.samusMissileMode = !p.samusMissileMode;
      soundManager.playSound('cursor');
    } else if (p.unlockedWeapons.length > 1) {
      const idx = p.unlockedWeapons.indexOf(p.subWeapon);
      p.subWeapon = p.unlockedWeapons[(idx + 1) % p.unlockedWeapons.length];
      if (p.type === 'megaman' || p.type === 'bass') {
        const cur = p.weaponEnergy[p.subWeapon] ?? MAX_WPN_ENGY;
        p.ammo = Math.round((cur / MAX_WPN_ENGY) * p.maxAmmo);
      }
      soundManager.playSound(
        p.type === 'link'
          ? 'linkSelectItem'
          : p.type === 'sophia'
            ? 'sophiaSelectWeapon'
            : 'cursor'
      );
    }
  }

  // Pharaoh Shot hold/charge overhead logic (MegaManBase.as)
  if ((p.type === 'megaman' || p.type === 'bass') && p.subWeapon === 'pharaoh_shot') {
    if (input.run && (pressedRun || p.pharaohCharging)) {
      p.pharaohCharging = true;
      p.chargeTimer += dt;
      // Overhead Pharaoh sphere hits colliding enemies
      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (
          aabbOverlap(
            p.x - 16,
            p.y - p.height - 26,
            32,
            26,
            en.x - en.width / 2,
            en.y - en.height,
            en.width,
            en.height
          )
        ) {
          damageEnemy(state, en, scaleDamage(state, 150), ['fire', 'pierce_armor'], p.x);
        }
      }
      return;
    } else if (p.pharaohCharging && !input.run) {
      const holdDur = p.chargeTimer;
      p.pharaohCharging = false;
      p.chargeTimer = 0;
      p.attackCooldown = 0.22;
      firePharaohShot(state, holdDur);
      return;
    }
  } else {
    p.pharaohCharging = false;
  }

  // Classic Samus toggles missile mode on Special (`run`) when missiles are unlocked
  if (
    isClassicSamusActive(state, p) &&
    pressedRun &&
    (p.subWeapon === 'missile' || p.unlockedWeapons.includes('missile') || hasCharUpgrade(p, 'UPG_missile'))
  ) {
    p.samusMissileMode = !p.samusMissileMode;
    soundManager.playSound('cursor');
    return;
  }

  // Secondary / Sub-Weapon trigger (Run or Up+Attack for armed heroes)
  const usesRunAsSub =
    p.type === 'link' ||
    p.type === 'megaman' ||
    p.type === 'bass' ||
    p.type === 'samus' ||
    p.type === 'simon' ||
    p.type === 'ryu' ||
    p.type === 'sophia';

  if (
    usesRunAsSub &&
    !(p.type === 'sophia' && (p.sophiaWallTransitionActive || p.climbingVine)) &&
    p.attackCooldown <= 0 &&
    (pressedRun || (pressedAttack && input.up && p.type === 'simon')) &&
    p.subWeapon !== 'none'
  ) {
    if (p.type === 'simon') {
      p.attackTimer = 0.24;
    }
    p.attackCooldown = 0.22;
    fireSubWeapon(state, input);
    return;
  }

  // Mega Man Charge Shot hold logic (MegaManBase.as: weak >= 0.35s = 200, full >= 0.9s = 300)
  if (canMegaManCharge(p)) {
    if (input.attack) {
      p.chargeTimer += dt;
      if (p.chargeTimer > 0.35) {
        soundManager.startChargeLoop(p.chargeTimer >= 0.9);
      }
    } else if (prevInput.attack) {
      soundManager.stopLoop('charge');
      if (p.chargeTimer >= 0.35) {
        const isFull = p.chargeTimer >= 0.9;
        const isCutMan = p.skinNum === 13 || p.skinNum === 21;
        const isIceMan = p.skinNum === 14;
        const isProtoMan = Boolean(
          CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan
        );
        const maxShots =
          isCutMan || p.skinNum === 24 || (isProtoMan && p.powerTier === 0 && !p.upgrades.includes('mushroom'))
            ? 2
            : 3;
        const activeShots = state.projectiles.filter(
          (pr) =>
            pr.owner === 'player' &&
            (pr.kind === 'mega_buster' || pr.kind === 'mega_charge' || pr.kind === 'mega_charge_weak')
        ).length;
        if (activeShots < maxShots) {
          const dir = p.facing;
          const bx = p.x + dir * 20;
          const by = p.y - p.height * 0.56;
          soundManager.playSound(isFull ? 'chargeShot' : 'chargeShotWeak');
          p.shootAnimTimer = 0.28;
          const chargeProps: StatusPropertyTag[] =
            isFull || isCutMan ? ['pierce_armor', 'pierce_always'] : ['pierce_armor'];
          if (isFull && isIceMan) {
            chargeProps.push('freeze');
          }
          const chargeDmg = isFull ? 300 : isCutMan ? 250 : 200;
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: isFull ? 'mega_charge' : 'mega_charge_weak',
            x: bx,
            y: by,
            vx: dir * (isFull ? 520 : 480),
            vy: 0,
            width: isFull ? 34 : 24,
            height: isFull ? 26 : 18,
            damage: scaleDamage(state, chargeDmg),
            facing: dir,
            age: 0,
            maxAge: 1.3,
            bounces: 0,
            gravityScale: 0,
            properties: chargeProps,
          });
        }
        p.chargeTimer = 0;
        return;
      }
      p.chargeTimer = 0;
    }
  } else {
    p.chargeTimer = 0;
  }

  // Samus Screw Attack active hitbox while spinning in air (Samus.as:554 excludes Bowser, DamageValue.SCREW_ATTACK = 999999)
  if (p.type === 'samus' && !p.morphBall && hasCharUpgrade(p, 'UPG_screwAttack') && p.jumpSpinTimer > 0 && !p.onGround) {
    for (const en of state.enemies) {
      if (en.state === 'dead' || en.state === 'squished' || en.kind === 'bowser' || en.kind === 'bowser_fake') continue;
      if (
        aabbOverlap(
          p.x - p.width * 0.75,
          p.y - p.height,
          p.width * 1.5,
          p.height,
          en.x - en.width / 2,
          en.y - en.height,
          en.width,
          en.height
        )
      ) {
        damageEnemy(state, en, 999999, ['pierce_armor', 'pierce_always'], p.x);
      }
    }
  }

  // Primary Attack
  const wantsAutoBill = p.type === 'bill' && p.subWeapon === 'machine_gun' && input.attack;
  const wantsBassAuto = p.type === 'bass' && input.attack;
  if (!pressedAttack && !wantsAutoBill && !wantsBassAuto) return;
  if (p.type === 'sophia' && (p.sophiaWallTransitionActive || p.climbingVine)) return;
  if (p.attackCooldown > 0) return;

  const dir = p.facing;
  const centerY = p.y - p.height * 0.56;

  switch (p.type) {
    case 'mario':
    case 'luigi': {
      if (p.subWeapon === 'hammer') {
        p.attackCooldown = 0.26;
        p.shootAnimTimer = 0.2;
        soundManager.playSound('axe');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'player_hammer',
          x: p.x + dir * 12,
          y: p.y - p.height + 6,
          vx: dir * 210,
          vy: -430,
          width: 22,
          height: 22,
          damage: scaleDamage(state, 1000),
          facing: dir,
          age: 0,
          maxAge: 1.8,
          bounces: 0,
          gravityScale: 0.95,
          properties: ['pierce_armor', 'pierce_always'],
        });
      } else if (p.powerTier >= 2) {
        const activeFireballs = state.projectiles.filter(
          (pr) => pr.owner === 'player' && pr.kind === 'mario_fireball'
        ).length;
        if (activeFireballs < 2) {
          p.attackCooldown = 0.16;
          p.shootAnimTimer = 0.2;
          soundManager.playSound('fireball');
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'mario_fireball',
            x: p.x + dir * 10,
            y: p.y - 42,
            vx: dir * 475,
            vy: 300,
            width: 16,
            height: 16,
            damage: scaleDamage(state, 1000),
            facing: dir,
            age: 0,
            maxAge: 2.0,
            bounces: 6,
            gravityScale: 1350 / 1200,
            properties: ['fire', 'mario_fireball'],
          });
        }
      }
      break;
    }

    case 'link': {
      p.attackTimer = 0.22;
      p.attackCooldown = 0.26;
      soundManager.playSound('swordSlash');
      const isUpThrust = !p.onGround && input.up;
      const isDownThrust = !p.onGround && input.down;
      const isZelda = p.skinNum === 7 || p.skinNum === 15 || p.skinNum === 17;
      const baseSwordDmg = p.upgrades.includes('magicSword')
        ? isZelda ? 350 : 400
        : p.powerTier >= 1
        ? isZelda ? 225 : 275
        : isZelda ? 150 : 200;
      const swordDmg = scaleDamage(state, baseSwordDmg);
      const sx = isUpThrust || isDownThrust ? p.x - 12 : dir > 0 ? p.x + 8 : p.x - 42;
      const sy = isUpThrust ? p.y - p.height - 26 : isDownThrust ? p.y - 4 : p.y - p.height * 0.72;
      const sw = isUpThrust || isDownThrust ? 24 : 34;
      const sh = isUpThrust || isDownThrust ? 26 : 18;
      spawnSlashArc(state, sx + sw / 2, sy + sh / 2, dir, '#E2E8F0');

      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (aabbOverlap(sx, sy, sw, sh, en.x - en.width / 2, en.y - en.height, en.width, en.height)) {
          damageEnemy(state, en, swordDmg, ['pierce_armor'], p.x);
          if (isDownThrust) {
            p.vy = -(CHAR_META[p.type].bouncePower ?? 325);
          }
        }
      }
      hitTilesInMeleeBox(state, sx, sy, sw, sh, true);

      // Sword Beam: Full HP OR Link's Red Ring (Link.as:1271)
      if ((p.hp >= p.maxHp || hasCharUpgrade(p, 'UPG_redRing')) && !isUpThrust && !isDownThrust) {
        const activeBeams = state.projectiles.filter((pr) => pr.kind === 'sword_beam').length;
        if (activeBeams === 0) {
          soundManager.playSound('swordBeam');
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'sword_beam',
            x: p.x + dir * 20,
            y: p.y - p.height * 0.6,
            vx: dir * 420,
            vy: 0,
            width: 24,
            height: 14,
            damage: scaleDamage(state, 200),
            facing: dir,
            age: 0,
            maxAge: 1.0,
            bounces: 0,
            gravityScale: 0,
            properties: ['pierce_armor'],
          });
        }
      }
      break;
    }

    case 'megaman': {
      const isCutMan = p.skinNum === 13 || p.skinNum === 21;
      const isFireMan = p.skinNum === 24;
      const isIceMan = p.skinNum === 14;
      const isProtoMan = Boolean(
        CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan
      );
      const maxShots =
        isCutMan || isFireMan || (isProtoMan && p.powerTier === 0 && !p.upgrades.includes('mushroom'))
          ? 2
          : 3;
      const count = state.projectiles.filter(
        (pr) =>
          pr.owner === 'player' &&
          (pr.kind === 'mega_buster' || pr.kind === 'mega_charge' || pr.kind === 'mega_charge_weak')
      ).length;
      if (count < maxShots) {
        p.attackCooldown = 0.12;
        p.shootAnimTimer = 0.22;
        soundManager.playSound('megaBuster');
        const busterDmg = isCutMan || isFireMan ? 125 : isIceMan ? 75 : 100;
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'mega_buster',
          x: p.x + dir * 18,
          y: p.y - p.height * 0.56,
          vx: dir * 460,
          vy: 0,
          width: 16,
          height: 12,
          damage: scaleDamage(state, busterDmg),
          facing: dir,
          age: 0,
          maxAge: 1.1,
          bounces: 0,
          gravityScale: 0,
          properties: isCutMan ? ['pierce_always'] : [],
        });
      }
      break;
    }

    case 'bass': {
      const maxBassShots = p.powerTier > 0 || p.upgrades.includes('mushroom') ? 4 : 3;
      const activeBassShots = state.projectiles.filter(
        (pr) => pr.owner === 'player' && pr.kind === 'bass_buster'
      ).length;
      if (activeBassShots < maxBassShots) {
        p.attackCooldown = 0.075;
        p.shootAnimTimer = 0.18;
        soundManager.playSound('megaBuster');
        const ax = p.aimX || dir;
        const ay = p.aimY;
        const len = Math.hypot(ax, ay) || 1;
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'bass_buster',
          x: p.x + (ax / len) * 18,
          y: p.y - p.height * 0.58 + (ay / len) * 14,
          vx: (ax / len) * 470,
          vy: (ay / len) * 470,
          width: 14,
          height: 12,
          damage: scaleDamage(state, 50),
          facing: dir,
          age: 0,
          maxAge: 1.0,
          bounces: 0,
          gravityScale: 0,
          properties: [],
        });
      }
      break;
    }

    case 'samus': {
      const isPit = p.skinNum === 6 || p.skinNum === 11;
      if (p.morphBall && p.upgrades.includes('bomb') && !isPit) {
        const activeBombs = state.projectiles.filter(
          (pr) => pr.owner === 'player' && pr.kind === 'morph_bomb'
        ).length;
        if (activeBombs < 3) {
          p.attackCooldown = 0.22;
          soundManager.playSound('samusBombSet');
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'morph_bomb',
            x: p.x,
            y: p.y - 10,
            vx: 0,
            vy: 0,
            width: 16,
            height: 16,
            damage: scaleDamage(state, 400),
            facing: dir,
            age: 0,
            maxAge: 0.72,
            bounces: 0,
            gravityScale: 0,
            properties: ['explosive', 'pierce_armor'],
          });
        }
      } else if (
        isClassicSamusActive(state, p) &&
        p.samusMissileMode &&
        (p.subWeapon === 'missile' || p.unlockedWeapons.includes('missile') || hasCharUpgrade(p, 'UPG_missile'))
      ) {
        if (fireSamusMissile(state, p, input.up && !input.down)) {
          p.attackCooldown = 0.16;
          p.shootAnimTimer = 0.22;
        }
      } else if (getSamusActiveShotCount(state) < 3) {
        p.attackCooldown = 0.16;
        p.shootAnimTimer = 0.22;
        const isIce = p.subWeapon === 'ice_beam' || p.upgrades.includes('iceBeam');
        const isWave = p.subWeapon === 'wave_beam' || p.upgrades.includes('waveBeam');
        const isLong = p.upgrades.includes('longBeam') || p.powerTier >= 1;
        const shootUp = input.up && !input.down;
        const props: StatusPropertyTag[] = [];
        if (isIce) props.push('freeze');
        if (isWave) props.push('pierce_always', 'pierce_armor');

        const baseBeamDmg = isWave ? 225 : isIce ? 125 : 150;
        const startY = shootUp ? p.y - p.height - 6 : p.y - p.height * 0.62;
        soundManager.playSound(
          isPit
            ? 'pitShoot'
            : isIce
              ? 'samusIce'
              : isWave
                ? 'samusWaveBeam'
                : isLong
                  ? 'samusShot'
                  : 'samusShortBeam'
        );
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: isIce ? 'samus_ice' : isWave ? 'samus_wave' : 'samus_beam',
          x: shootUp ? p.x + dir * 2 : p.x + dir * 18,
          y: startY,
          baseY: startY,
          vx: shootUp ? 0 : dir * 480,
          vy: shootUp ? -480 : 0,
          width: 18,
          height: 14,
          damage: scaleDamage(state, baseBeamDmg),
          facing: dir,
          age: 0,
          maxAge: isLong || isWave ? 1.1 : 0.42,
          bounces: 0,
          gravityScale: 0,
          properties: props,
        });
      }
      break;
    }

    case 'simon': {
      p.attackTimer = 0.25;
      p.attackCooldown = 0.3;
      const isLv3 = hasCharUpgrade(p, 'UPG_whipLevel3') || p.powerTier >= 2;
      const isLv2 = !isLv3 && (hasCharUpgrade(p, 'UPG_whipLevel2') || p.powerTier >= 1);
      soundManager.playSound(p.skinNum === 6 && isLv3 ? 'flameWhip' : 'whip');
      const whipRange = isLv3 ? 74 : 54;
      const whipDmg = scaleDamage(state, isLv3 ? 400 : isLv2 ? 275 : 200);
      const wx = dir > 0 ? p.x + 8 : p.x - 8 - whipRange;
      const wy = p.y - p.height * 0.68;
      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (aabbOverlap(wx, wy, whipRange, 20, en.x - en.width / 2, en.y - en.height, en.width, en.height)) {
          damageEnemy(state, en, whipDmg, ['pierce_armor'], p.x);
        }
      }
      hitTilesInMeleeBox(state, wx, wy, whipRange, 20, true);
      break;
    }

    case 'bill': {
      const rapid = p.rapidLevel === 2 ? 0.55 : p.rapidLevel ? 0.72 : 1;
      const weap = p.subWeapon;
      p.attackCooldown = (weap === 'machine_gun' ? 0.11 : weap === 'laser_gun' ? 0.28 : 0.18) * rapid;
      p.shootAnimTimer = 0.2;

      const ax = p.aimX;
      const ay = p.aimY;
      const len = Math.hypot(ax, ay) || 1;
      const nx = ax / len;
      const ny = ay / len;

      const muzzleX = p.x + nx * 20;
      const muzzleY = p.crouching ? p.y - 12 : p.y - p.height * 0.64 + ny * 14;

      if (weap === 'spread_gun') {
        soundManager.playSound('billSpread');
        const baseAngle = Math.atan2(ny, nx);
        for (const offsetDeg of [-22, -11, 0, 11, 22]) {
          const ang = baseAngle + (offsetDeg * Math.PI) / 180;
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'bill_red',
            x: muzzleX,
            y: muzzleY,
            vx: Math.cos(ang) * 440,
            vy: Math.sin(ang) * 440,
            width: 14,
            height: 14,
            damage: scaleDamage(state, 125),
            facing: dir,
            age: 0,
            maxAge: 1.0,
            bounces: 0,
            gravityScale: 0,
            properties: ['pierce_armor'],
          });
        }
      } else if (weap === 'laser_gun') {
        soundManager.playSound('billLaser');
        for (let s = 0; s < 3; s++) {
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'bill_laser',
            x: muzzleX + nx * s * 14,
            y: muzzleY + ny * s * 14,
            vx: nx * 560,
            vy: ny * 560,
            width: 24,
            height: 14,
            damage: scaleDamage(state, 100),
            facing: dir,
            age: 0,
            maxAge: 0.9,
            bounces: 0,
            gravityScale: 0,
            properties: ['pierce_always', 'pierce_armor'],
          });
        }
      } else if (weap === 'flare_gun') {
        soundManager.playSound('billFlare');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'bill_flare',
          x: muzzleX,
          y: muzzleY,
          vx: nx * 380,
          vy: ny * 380,
          width: 18,
          height: 18,
          damage: scaleDamage(state, 200),
          facing: dir,
          age: 0,
          maxAge: 1.3,
          bounces: 0,
          gravityScale: 0,
          properties: ['fire', 'pierce_armor'],
        });
      } else {
        soundManager.playSound(weap === 'machine_gun' ? 'billMachine' : 'billShot');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: weap === 'machine_gun' ? 'bill_red' : 'bill_normal',
          x: muzzleX,
          y: muzzleY,
          vx: nx * 470,
          vy: ny * 470,
          width: 12,
          height: 12,
          damage: scaleDamage(state, weap === 'machine_gun' ? 125 : 100),
          facing: dir,
          age: 0,
          maxAge: 1.1,
          bounces: 0,
          gravityScale: 0,
          properties: [],
        });
      }
      break;
    }

    case 'ryu': {
      const isHaggleMan = p.skinNum === 3 || p.skinNum === 4;
      p.attackTimer = isHaggleMan ? 0.13 : 0.2;
      p.attackCooldown = isHaggleMan ? 0.14 : 0.22;
      const canJumpSlash =
        !p.onGround &&
        hasCharUpgrade(p, 'UPG_jumpSlash') &&
        (hasCharUpgrade(p, 'UPG_infiniteJumpSlash') ||
          state.activeCheats?.infiniteAmmo ||
          p.ammo >= 5);
      if (canJumpSlash) {
        if (!hasCharUpgrade(p, 'UPG_infiniteJumpSlash') && !state.activeCheats?.infiniteAmmo) {
          p.ammo -= 5;
        }
        p.jumpSlashActive = true;
        p.jumpSpinTimer = Math.max(p.jumpSpinTimer, 0.5);
      }
      soundManager.playSound(canJumpSlash ? 'ryuJumpSlash' : 'ryuSlash');
      const hasSwordExt = hasCharUpgrade(p, 'UPG_swordExtension');
      const sw = canJumpSlash ? 48 : hasSwordExt ? (p.crouching ? 79 : 75) : 40;
      const sh = canJumpSlash ? 44 : hasSwordExt ? 32 : 26;
      const sx = canJumpSlash ? p.x - 24 : dir > 0 ? p.x + 8 : p.x - 8 - sw;
      const sy = canJumpSlash ? p.y - p.height : hasSwordExt ? p.y - (p.crouching ? 38 : 50) : p.y - p.height * 0.78;
      const slashDmg = scaleDamage(state, canJumpSlash ? 800 : 400);
      spawnSlashArc(state, sx + sw / 2, sy + sh / 2, dir, '#60A5FA');
      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (aabbOverlap(sx, sy, sw, sh, en.x - en.width / 2, en.y - en.height, en.width, en.height)) {
          damageEnemy(state, en, slashDmg, ['pierce_armor'], p.x);
        }
      }
      hitTilesInMeleeBox(state, sx, sy, sw, sh, true);
      break;
    }

    case 'sophia': {
      p.attackCooldown = 0.16;
      p.shootAnimTimer = 0.2;
      const aim = getSophiaCannonAim(p, input);
      const isCrusher = p.upgrades.includes('crusher');
      const isHyper = !isCrusher && p.upgrades.includes('hyper');
      soundManager.playSound(
        isCrusher ? 'sophiaCrusher' : isHyper ? 'sophiaHyper' : 'sophiaCannon'
      );
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: isCrusher ? 'sophia_crusher' : isHyper ? 'sophia_hyper' : 'sophia_bullet',
        x: aim.originX,
        y: aim.originY,
        vx: aim.x * 450,
        vy: aim.y * 450,
        width: aim.vertical ? 14 : 18,
        height: aim.vertical ? 18 : 14,
        damage: isCrusher ? 3 : isHyper ? 2 : 1,
        facing: aim.facing,
        age: 0,
        maxAge: 1.0,
        bounces: 0,
        gravityScale: 0,
        properties: [],
        rotationDeg: getSophiaBulletRotation(p, aim),
      });
      break;
    }
  }
}

export function updateProjectiles(state: GameState, dt: number): void {
  const p = state.player;

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.age += dt;
    if (pr.kind !== 'homing_missile' && pr.kind !== 'sophia_missile' && pr.age >= pr.maxAge) {
      if (pr.kind === 'morph_bomb' || pr.kind === 'link_bomb') {
        triggerBombExplosion(state, pr);
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // Special trajectories
    if (pr.kind === 'water_shield_orb') {
      if (pr.releasedShield) {
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
      } else {
        pr.orbitAngle = (pr.orbitAngle ?? 0) + dt * 5.2;
        pr.x = p.x + Math.cos(pr.orbitAngle) * (pr.orbitRadius ?? 36);
        pr.y = p.y - p.height / 2 + Math.sin(pr.orbitAngle) * (pr.orbitRadius ?? 36);
      }
    } else if (pr.kind === 'samus_wave') {
      pr.x += pr.vx * dt;
      if (pr.vx !== 0 && pr.baseY !== undefined) {
        pr.y = pr.baseY + Math.sin(pr.age * 28) * 14;
      } else {
        pr.y += pr.vy * dt;
        pr.x += Math.sin(pr.age * 28) * 180 * dt;
      }
    } else if (
      pr.kind === 'boomerang' ||
      pr.kind === 'magic_boomerang' ||
      pr.kind === 'simon_cross' ||
      pr.kind === 'windmill_shuriken'
    ) {
      if (!pr.returning && pr.age > 0.36) {
        pr.vx -= pr.facing * 980 * dt;
        if (Math.sign(pr.vx) !== pr.facing) pr.returning = true;
      } else if (pr.returning) {
        const dx = p.x - pr.x;
        const dy = p.y - p.height / 2 - pr.y;
        const dist = Math.hypot(dx, dy) || 1;
        pr.vx = (dx / dist) * 340;
        pr.vy = (dy / dist) * 340;
        if (dist < 22) {
          state.projectiles.splice(i, 1);
          continue;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
    } else if (pr.kind === 'sophia_missile') {
      const direction = pr.missileDirection ?? pr.facing;
      if (pr.missileAxis === 'x') {
        pr.vx = Math.max(-425, Math.min(425, pr.vx + direction * 700 * dt));
        pr.vy *= Math.pow(0.6, dt);
      } else {
        pr.vy = Math.max(-425, Math.min(425, pr.vy + direction * 700 * dt));
        pr.vx *= Math.pow(0.6, dt);
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
    } else if (pr.kind === 'homing_missile') {
      let target = state.enemies.find(
        (enemy) => enemy.id === pr.targetEnemyId && isSophiaHomingTargetEligible(state, enemy)
      );
      if (!target) {
        target = findSophiaHomingTarget(state, pr.x, pr.y);
      }
      if (target) {
        pr.targetEnemyId = target.id;
        pr.inactiveTimer = 0;
        const dx = target.x - pr.x;
        const dy = target.y - target.height / 2 - pr.y;
        const distance = Math.hypot(dx, dy) || 1;
        pr.missileSpeed = (pr.missileSpeed ?? 0) + 3000 * dt;
        pr.vx += (dx / distance) * pr.missileSpeed * dt;
        pr.vy += (dy / distance) * pr.missileSpeed * dt;
        const friction = Math.pow(0.1, dt);
        pr.vx = Math.max(-425, Math.min(425, pr.vx * friction));
        pr.vy = Math.max(-425, Math.min(425, pr.vy * friction));
        pr.facing = 1;
        pr.rotationDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
      } else {
        pr.targetEnemyId = undefined;
        pr.inactiveTimer = (pr.inactiveTimer ?? 0) + dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.inactiveTimer >= 2) {
          spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    } else {
      if (pr.gravityScale > 0) {
        pr.vy += 1200 * pr.gravityScale * dt;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.kind === 'bowser_fire' && pr.baseY !== undefined && pr.y !== pr.baseY) {
        const dy = pr.baseY - pr.y;
        const step = 180 * dt;
        if (Math.abs(dy) <= 5 || Math.abs(dy) <= step) pr.y = pr.baseY;
        else pr.y += Math.sign(dy) * step;
      }
      if (
        pr.kind === 'bowser_fire' &&
        Math.floor(pr.age / 0.13) !== Math.floor(Math.max(0, pr.age - dt) / 0.13)
      ) {
        spawnBowserFireSpark(state, pr.x, pr.y);
      }
    }

    // Remove out of world bounds (tracking homing missiles bypass cull)
    const trackingHomingMissile = pr.kind === 'homing_missile' && pr.targetEnemyId !== undefined;
    if (
      !trackingHomingMissile &&
      (pr.x < state.cameraX - 80 ||
        pr.x > state.cameraX + SCREEN_WIDTH + 108 ||
        pr.y > state.worldHeight + 60)
    ) {
      state.projectiles.splice(i, 1);
      continue;
    }

    // Full AABB Tile Collision
    const isPassThrough =
      pr.properties.includes('pierce_always') ||
      pr.kind === 'simon_axe' ||
      pr.kind === 'player_hammer' ||
      pr.kind === 'water_shield_orb' ||
      pr.kind === 'bowser_fire' ||
      pr.kind === 'enemy_hammer';

    if (pr.kind === 'sophia_missile') {
      const boxLeft = pr.x - pr.width / 2;
      const boxTop = pr.y - pr.height / 2;
      const brickHits = findOverlappingBlockTiles(state, boxLeft, boxTop, pr.width, pr.height);
      if (brickHits.length > 0) {
        for (const hit of brickHits) hitBlockWithProjectile(state, hit.col, hit.row, 400);
        state.projectiles.splice(i, 1);
        continue;
      }
    } else if (
      (pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' || pr.kind === 'sophia_crusher') &&
      !isPassThrough
    ) {
      const boxLeft = pr.x - pr.width / 2;
      const boxTop = pr.y - pr.height / 2;
      const tileHits = findOverlappingSolidTiles(state, boxLeft, boxTop, pr.width, pr.height);
      const blockHits = findOverlappingBlockTiles(state, boxLeft, boxTop, pr.width, pr.height);
      if (blockHits.length > 0) {
        const blockDamage = pr.damage * 100;
        for (const hit of blockHits) hitBlockWithProjectile(state, hit.col, hit.row, blockDamage);
        spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
        state.projectiles.splice(i, 1);
        continue;
      }
      const hitTerrain = tileHits.some((hit) => {
        const tile = state.tiles[hit.row]?.[hit.col];
        return tile?.kind !== 'brick' && tile?.kind !== 'qblock';
      });
      if (hitTerrain) {
        spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
        state.projectiles.splice(i, 1);
        continue;
      }
    } else if (pr.kind !== 'homing_missile' && !isPassThrough) {
      const boxLeft = pr.x - pr.width / 2;
      const boxTop = pr.y - pr.height / 2;
      const ignoresBricks = pr.kind === 'mario_fireball' || pr.kind === 'holy_water';
      const solidHits = findOverlappingSolidTiles(state, boxLeft, boxTop, pr.width, pr.height).filter(
        (hit) => {
          if (!ignoresBricks) return true;
          const tile = state.tiles[hit.row]?.[hit.col];
          return tile?.kind !== 'brick' && tile?.kind !== 'qblock';
        }
      );
      const blockHits = ignoresBricks
        ? []
        : findOverlappingBlockTiles(state, boxLeft, boxTop, pr.width, pr.height);
      const tileHits = [
        ...solidHits,
        ...blockHits.filter(
          (block) => !solidHits.some((solid) => solid.col === block.col && solid.row === block.row)
        ),
      ];
      if (tileHits.length > 0) {
        const bottomRow = Math.floor((pr.y + pr.height / 2 - 0.01) / TILE_SIZE);
        const prevBottom = pr.y - pr.vy * dt + pr.height / 2;
        const hitFloorFromAbove =
          pr.vy > 0 &&
          prevBottom <= bottomRow * TILE_SIZE + 6 &&
          tileHits.some((h) => h.row === bottomRow);
        const hitNonFloor = tileHits.some((h) => h.row < bottomRow);

        if (pr.kind === 'mario_fireball' && pr.bounces > 0 && hitFloorFromAbove && !hitNonFloor) {
          pr.y = bottomRow * TILE_SIZE - pr.height / 2 - 0.5;
          pr.vy = -270;
          pr.bounces -= 1;
        } else if (pr.kind === 'holy_water') {
          if (!pr.phase) {
            pr.phase = 1;
            pr.damage = scaleDamage(state, 200);
            pr.hitIds = [];
            pr.maxAge = pr.age + 1.2;
          }
          pr.vx = 0;
          pr.vy = 0;
          pr.gravityScale = 0;
          pr.y = tileHits[0].row * TILE_SIZE - pr.height / 2;
        } else if (pr.kind === 'flame_blast') {
          pr.vx = 0;
          pr.vy = 0;
          pr.gravityScale = 0;
          pr.width = 28;
          pr.height = 42;
          pr.y = tileHits[0].row * TILE_SIZE - pr.height / 2;
        } else if (pr.kind === 'morph_bomb' || pr.kind === 'link_bomb') {
          pr.vx = 0;
          pr.vy = 0;
          pr.y = tileHits[0].row * TILE_SIZE - pr.height / 2;
        } else {
          if (pr.kind === 'hard_knuckle') {
            for (const { col, row } of tileHits) {
              if (state.tiles[row]?.[col]?.kind === 'brick') {
                hitBlockFromBelow(state, col, row, true);
              }
            }
          } else if (pr.owner === 'player' && !ignoresBricks) {
            const brickDamage = pr.damage <= 20 ? pr.damage * 100 : pr.damage;
            for (const hit of tileHits) {
              const tile = state.tiles[hit.row]?.[hit.col];
              if (tile?.kind === 'brick' || tile?.kind === 'qblock') {
                hitBlockWithProjectile(state, hit.col, hit.row, brickDamage);
                break;
              }
            }
          }
          if (pr.properties.includes('explosive')) {
            triggerBombExplosion(state, pr);
          } else {
            spawnFireballPop(state, pr.x, pr.y);
          }
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    }

    // Player projectile vs Enemy
    if (pr.owner === 'player') {
      let consumed = false;
      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (en.kind.startsWith('piranha') && (en.piranhaState === 'below' || (en.piranhaOffset ?? 0) < 4)) continue;
        if (en.hammerBroFlying) continue;
        if (pr.hitIds?.includes(en.id)) continue;
        if (
          aabbOverlap(
            pr.x - pr.width / 2,
            pr.y - pr.height / 2,
            pr.width,
            pr.height,
            en.x - en.width / 2,
            en.y - en.height,
            en.width,
            en.height
          )
        ) {
          if (!pr.hitIds) pr.hitIds = [];
          pr.hitIds.push(en.id);
          if (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang') {
            pr.returning = true;
          } else if (pr.kind === 'sophia_missile' || pr.kind === 'homing_missile') {
            if (en.armored && !state.activeCheats?.allWeaponsPierce) {
              spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
            } else {
              damageEnemy(
                state,
                en,
                scaleDamage(state, pr.damage * 100),
                state.activeCheats?.allWeaponsPierce ? ['pierce_armor'] : [],
                pr.x,
                'sophia'
              );
            }
            consumed = true;
            break;
          } else if (pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' || pr.kind === 'sophia_crusher') {
            damageEnemy(state, en, scaleDamage(state, pr.damage * 100), pr.properties, pr.x, 'sophia');
            spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
            consumed = true;
            break;
          } else {
            damageEnemy(state, en, pr.damage, pr.properties, pr.x);
            if (
              !pr.properties.includes('pierce_always') &&
              !state.activeCheats?.allWeaponsPierce &&
              pr.kind !== 'holy_water' &&
              pr.kind !== 'flame_blast'
            ) {
              if (pr.properties.includes('explosive')) {
                triggerBombExplosion(state, pr);
              } else {
                spawnFireballPop(state, pr.x, pr.y);
              }
              consumed = true;
              break;
            }
          }
        }
      }
      if (consumed) {
        state.projectiles.splice(i, 1);
        continue;
      }
    } else {
      // Enemy projectile vs Player (Check Proto Man & Link shield deflection!)
      const pBounds = getHeroCollisionBounds(p);
      if (
        !p.dead &&
        aabbOverlap(
          pr.x - pr.width / 2,
          pr.y - pr.height / 2,
          pr.width,
          pr.height,
          pBounds.left,
          pBounds.top,
          pBounds.right - pBounds.left,
          pBounds.bottom - pBounds.top
        )
      ) {
        const isProtoMan =
          p.type === 'megaman' &&
          CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan;
        const facingSource = (pr.x < p.x && p.facing === -1) || (pr.x > p.x && p.facing === 1);
        if (
          pr.properties.includes('deflectable') &&
          ((isProtoMan && facingSource && p.shootAnimTimer <= 0) ||
            (p.type === 'link' && facingSource && p.attackTimer <= 0 && (p.powerTier >= 1 || p.upgrades.includes('magicShield'))))
        ) {
          pr.vx = -pr.vx;
          pr.vy = -120;
          pr.owner = 'player';
          soundManager.playSound(p.type === 'link' ? 'linkHitArmor' : 'megaManDeflect');
        } else {
          damagePlayer(state, pr.x);
          state.projectiles.splice(i, 1);
        }
      }
    }
  }

  // AS3 LoopingSoundEffect parity: stop boomerang / axe / cross loops once last active instance leaves
  const hasBoomerang = state.projectiles.some(
    (pr) => pr.owner === 'player' && (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang')
  );
  const hasAxe = state.projectiles.some((pr) => pr.owner === 'player' && pr.kind === 'simon_axe');
  const hasCross = state.projectiles.some((pr) => pr.owner === 'player' && pr.kind === 'simon_cross');
  soundManager.setLoop('link-boomerang', 'boomerang', hasBoomerang);
  soundManager.setLoop('simon-axe', 'axe', hasAxe);
  soundManager.setLoop('simon-cross', 'cross', hasCross);
}

function triggerBombExplosion(state: GameState, pr: ProjectileEntity): void {
  spawnExplosion(state, pr.x, pr.y, '#F97316');
  soundManager.playSound('bomb');
  const radius = 56;
  for (const en of state.enemies) {
    if (en.state === 'dead') continue;
    if (Math.hypot(en.x - pr.x, en.y - en.height / 2 - pr.y) < radius) {
      damageEnemy(state, en, pr.damage, ['explosive', 'pierce_armor'], pr.x);
    }
  }

  // Samus Morph Ball Bomb Boost (Samus.as: BOMB_BOOST = 230)
  const p = state.player;
  if (pr.kind === 'morph_bomb' && p.type === 'samus' && !p.dead) {
    const dist = Math.hypot(p.x - pr.x, p.y - p.height / 2 - pr.y);
    if (dist <= 38) {
      p.vy = -230;
      p.onGround = false;
    }
  }
}

function addUpgrade(p: HeroEntity, key: string): void {
  addUpgradeFlag(p, key);
}

function unlockWeapon(p: HeroEntity, w: SubWeaponId): void {
  if (!p.unlockedWeapons.includes(w)) {
    p.unlockedWeapons.push(w);
  }
  if (p.type === 'megaman' || p.type === 'bass') {
    p.weaponEnergy[w] = MAX_WPN_ENGY;
  }
}

/** MegaManBase.as:2115-2116: Energy Balancer fills the unlocked weapon with least energy. */
function refillMegaManWeaponEnergy(p: HeroEntity, amount: number): void {
  let targetWeapon: SubWeaponId | null =
    p.subWeapon !== 'none' && p.subWeapon !== 'rush_coil' ? p.subWeapon : null;

  if (
    hasCharUpgrade(p, 'UPG_energyBalancer') &&
    (!targetWeapon || (p.weaponEnergy[targetWeapon] ?? MAX_WPN_ENGY) >= MAX_WPN_ENGY)
  ) {
    let leastAmt = MAX_WPN_ENGY;
    for (const w of p.unlockedWeapons) {
      if (w === 'none') continue;
      const cur = p.weaponEnergy[w] ?? MAX_WPN_ENGY;
      if (cur < leastAmt) {
        leastAmt = cur;
        targetWeapon = w;
      }
    }
  }

  if (targetWeapon) {
    const cur = p.weaponEnergy[targetWeapon] ?? MAX_WPN_ENGY;
    p.weaponEnergy[targetWeapon] = Math.min(MAX_WPN_ENGY, cur + amount);
    if (targetWeapon === p.subWeapon) {
      p.ammo = Math.round((p.weaponEnergy[targetWeapon] / MAX_WPN_ENGY) * p.maxAmmo);
    }
  }
}

/** Sophia.updSubWeapon(): preserve the selected missile when both are unlocked. */
function updateSophiaSubWeapon(p: HeroEntity): void {
  const hasStandard = p.unlockedWeapons.includes('sophia_missile');
  const hasHoming = p.unlockedWeapons.includes('homing_missile');

  if (hasStandard && hasHoming) {
    if (p.subWeapon !== 'sophia_missile' && p.subWeapon !== 'homing_missile') {
      p.subWeapon = 'sophia_missile';
    }
  } else if (hasStandard) {
    p.subWeapon = 'sophia_missile';
  } else if (hasHoming) {
    p.subWeapon = 'homing_missile';
  } else {
    p.subWeapon = 'none';
  }
}

function refillAllWeaponEnergy(p: HeroEntity): void {
  if (p.type === 'megaman' || p.type === 'bass') {
    for (const w of p.unlockedWeapons) {
      p.weaponEnergy[w] = MAX_WPN_ENGY;
    }
    p.weaponEnergy[p.subWeapon] = MAX_WPN_ENGY;
  }
  p.ammo = p.maxAmmo;
}

function fullyPowerupHero(state: GameState): void {
  const p = state.player;
  const classicSophiaUpgrades =
    state.settingsSnapshot?.powerupMode !== undefined
      ? state.settingsSnapshot.powerupMode === 'classic'
      : Boolean(state.settingsSnapshot?.classicUpgrades);
  p.powerTier = p.type === 'sophia' && !classicSophiaUpgrades ? 1 : 2;
  p.hp = p.maxHp;
  p.height = CHAR_META[p.type].tallHeight;
  refillAllWeaponEnergy(p);
  if (p.type === 'mario' || p.type === 'luigi') {
    unlockWeapon(p, 'fire_flower');
    p.subWeapon = 'fire_flower';
  } else if (p.type === 'link') {
    addUpgrade(p, 'UPG_blueRing');
    addUpgrade(p, 'UPG_redRing');
    addUpgrade(p, 'magicShield');
    addUpgrade(p, 'magicSword');
    addUpgrade(p, 'UPG_bombBag');
    addUpgrade(p, 'UPG_quiver');
    p.maxAmmo = 40;
    p.ammo = 40;
    unlockWeapon(p, 'boomerang');
    unlockWeapon(p, 'magic_boomerang');
    unlockWeapon(p, 'bow');
    unlockWeapon(p, 'bomb');
    p.subWeapon = 'magic_boomerang';
  } else if (p.type === 'megaman' || p.type === 'bass') {
    unlockWeapon(p, 'metal_blade');
    unlockWeapon(p, 'pharaoh_shot');
    unlockWeapon(p, 'flame_blast');
    unlockWeapon(p, 'water_shield');
    unlockWeapon(p, 'screw_crusher');
    unlockWeapon(p, 'hard_knuckle');
    unlockWeapon(p, 'super_arm');
    unlockWeapon(p, 'charge_kick');
    unlockWeapon(p, 'magma_bazooka');
    unlockWeapon(p, 'rush_coil');
    addUpgrade(p, 'UPG_energyBalancer');
    p.subWeapon = 'pharaoh_shot';
  } else if (p.type === 'samus') {
    addUpgrade(p, 'morphBall');
    addUpgrade(p, 'bomb');
    addUpgrade(p, 'longBeam');
    addUpgrade(p, 'iceBeam');
    addUpgrade(p, 'waveBeam');
    addUpgrade(p, 'UPG_variaSuit');
    addUpgrade(p, 'highJump');
    addUpgrade(p, 'screwAttack');
    addUpgrade(p, 'UPG_missileExpansion');
    p.maxAmmo = 99;
    p.ammo = 99;
    unlockWeapon(p, 'missile');
    p.subWeapon = 'missile';
  } else if (p.type === 'simon') {
    addUpgrade(p, 'whipLevel3');
    addUpgrade(p, 'UPG_triple');
    p.doubleShotLevel = 3;
    unlockWeapon(p, 'dagger');
    unlockWeapon(p, 'axe');
    unlockWeapon(p, 'cross');
    unlockWeapon(p, 'holy_water');
    unlockWeapon(p, 'stopwatch');
    p.subWeapon = 'cross';
  } else if (p.type === 'bill') {
    addUpgrade(p, 'UPG_rapid1');
    addUpgrade(p, 'UPG_rapid2');
    p.rapidLevel = 2;
    unlockWeapon(p, 'machine_gun');
    unlockWeapon(p, 'spread_gun');
    unlockWeapon(p, 'laser_gun');
    unlockWeapon(p, 'flare_gun');
    p.subWeapon = 'spread_gun';
  } else if (p.type === 'ryu') {
    addUpgrade(p, 'jumpSlash');
    addUpgrade(p, 'swordExtension');
    addUpgrade(p, 'UPG_scroll');
    p.maxAmmo = 200;
    p.ammo = 200;
    unlockWeapon(p, 'shuriken');
    unlockWeapon(p, 'windmill_shuriken');
    unlockWeapon(p, 'fire_wheel');
    p.subWeapon = 'fire_wheel';
  } else if (p.type === 'sophia') {
    addUpgrade(p, 'hyper');
    addUpgrade(p, 'crusher');
    addUpgrade(p, 'UPG_hover');
    addUpgrade(p, 'UPG_wallClimb');
    addUpgrade(p, 'UPG_ceilingClimb');
    p.hoverFuel = p.maxHoverFuel;
    p.sophiaMissileAmmo = 60;
    p.sophiaHomingMissileAmmo = 20;
    if (classicSophiaUpgrades) {
      const weapon =
        state.settingsSnapshot?.sophiaWeapon === 'homing_missile' ? 'homing_missile' : 'sophia_missile';
      unlockWeapon(p, weapon);
      p.subWeapon = weapon;
    }
  }
}

function pushPendingTutorial(state: GameState, tutId: string): void {
  if (!state.pendingTutorials) {
    state.pendingTutorials = [];
  }
  state.pendingTutorials.push(tutId);
}

export function applyPickupToHero(
  state: GameState,
  kind: string,
  upgradeKey?: string,
  sourcePickup?: {
    storedUpgrades?: string[];
    storedViewedUpgrades?: string[];
    storedUpgradeTier?: number | null;
  }
): void {
  const p = state.player;
  const powerupMode = state.settingsSnapshot?.powerupMode ?? 'classic';
  const classicSophiaUpgrades =
    state.settingsSnapshot?.powerupMode !== undefined
      ? state.settingsSnapshot.powerupMode === 'classic'
      : Boolean(state.settingsSnapshot?.classicUpgrades);
  const cw = state.settingsSnapshot?.classicWeapons;

  switch (kind) {
    case 'coin': {
      state.coins += 1;
      if (state.coins >= 100) {
        state.coins -= 100;
        state.lives += 1;
        soundManager.playSound('1up');
        spawnScoreEffect(state, p.x, p.y - p.height, 0, '1UP');
      } else {
        soundManager.playSound('coin');
        spawnScoreEffect(state, p.x, p.y - p.height, 200);
      }
      break;
    }
    case 'oneUp': {
      state.lives += 1;
      soundManager.playSound(
        p.type === 'megaman' || p.type === 'bass' ? 'megaManGetNewLife' : '1up'
      );
      spawnScoreEffect(state, p.x, p.y - p.height, 0, '1UP');
      break;
    }
    case 'poisonMushroom': {
      if (p.starTimer <= 0) {
        damagePlayer(state, p.x);
      }
      break;
    }
    case 'star': {
      p.starTimer = 12.0;
      pushPendingTutorial(state, 'star');
      soundManager.playSound('powerup');
      soundManager.setBgm('star', state.hurryUp);
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'clock': {
      // Clock.as / Character.as: adds 100 seconds to stage timer!
      state.timeLeft += 100;
      if (state.timeLeft > 100 && state.hurryUp) {
        state.hurryUp = false;
        soundManager.setBgm(p.starTimer > 0 ? 'star' : state.areaType, false);
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, '+100 TIME');
      break;
    }
    case 'wing': {
      p.wingTimer = 10.0;
      p.inWater = true;
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'WING');
      break;
    }
    case 'hammer': {
      p.hammerTimer = 10.0;
      p.hammerWeaponTimer = 10.0;
      p.hammerWeaponFrameTimer = 0.075;
      p.hammerWeaponPose = 'above';
      p.hammerFrame = 'above';
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'HAMMER');
      break;
    }
    case 'atom': {
      // Atom.as / Character.as:1612-1615: destroys all on-screen enemies; plays rosary on Castlevania mapSkin (15), else powerup
      const effectiveMapSkin = state.settingsSnapshot?.disableSkins ? 0 : (state.settingsSnapshot?.mapSkin ?? 0);
      soundManager.playSound(effectiveMapSkin === 15 ? 'rosary' : 'powerup');
      for (const en of [...state.enemies]) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (
          en.x + en.width / 2 >= state.cameraX - 48 &&
          en.x - en.width / 2 <= state.cameraX + SCREEN_WIDTH + 48 &&
          en.y >= state.cameraY - 48 &&
          en.y - en.height <= state.cameraY + 480 + 48
        ) {
          damageEnemy(state, en, 999999, ['explosive', 'pierce_armor', 'pierce_always'], p.x);
        }
      }
      spawnExplosion(state, p.x, p.y - p.height / 2, '#FACC15');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'ATOM');
      break;
    }
    case 'hudsonBee': {
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 8000, '8000');
      break;
    }
    case 'explodingRabbit': {
      fullyPowerupHero(state);
      soundManager.playSound('powerup');
      spawnStarBurst(state, p.x, p.y - p.height / 2, '#FACC15');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'MAX POWER');
      break;
    }
    case 'ammo': {
      p.ammo = Math.min(p.maxAmmo, p.ammo + 5);
      if (p.type === 'megaman' || p.type === 'bass') {
        refillMegaManWeaponEnergy(p, 28);
      }
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound('coin');
      spawnScoreEffect(state, p.x, p.y - p.height, 100, '+AMMO');
      break;
    }
    case 'REG_arrowAmmo':
    case 'REG_bombAmmo': {
      p.ammo = Math.min(p.maxAmmo, p.ammo + 2);
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound('linkGetHeart');
      spawnScoreEffect(state, p.x, p.y - p.height, 200);
      break;
    }
    case 'REG_weaponEnergyBig':
    case 'REG_weaponEnergySmall': {
      const amount = kind === 'REG_weaponEnergyBig' ? 40 : 8;
      if (p.type === 'megaman' || p.type === 'bass') {
        refillMegaManWeaponEnergy(p, amount);
      } else {
        p.ammo = Math.min(p.maxAmmo, p.ammo + amount);
      }
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound('megaManGetEnergy');
      spawnScoreEffect(state, p.x, p.y - p.height, kind === 'REG_weaponEnergyBig' ? 200 : 100);
      break;
    }
    case 'REG_heartBig':
    case 'REG_heartSmall': {
      p.ammo = Math.min(p.maxAmmo, p.ammo + (kind === 'REG_heartBig' ? 5 : 1));
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound(p.type === 'simon' ? 'simonGetHeart' : 'coin');
      spawnScoreEffect(state, p.x, p.y - p.height, kind === 'REG_heartBig' ? 200 : 100);
      break;
    }
    case 'REG_ninjitsuAmmoBig':
    case 'REG_ninjitsuAmmoSmall': {
      p.ammo = Math.min(p.maxAmmo, p.ammo + (kind === 'REG_ninjitsuAmmoBig' ? 10 : 5));
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound('ryuGetPickup');
      spawnScoreEffect(state, p.x, p.y - p.height, kind === 'REG_ninjitsuAmmoBig' ? 200 : 100);
      break;
    }
    case 'mushroom': {
      const prevTier = p.powerTier;
      p.powerTier = Math.max(1, p.powerTier) as 0 | 1 | 2;
      addUpgrade(p, 'UPG_mushroom');
      p.hp = Math.min(p.maxHp, p.hp + 1);
      refillAllWeaponEnergy(p);
      p.height = CHAR_META[p.type].tallHeight;
      if (p.type === 'bill') {
        const firstWpn = powerupMode === 'classic' && cw ? cw.billFirst : 'machine_gun';
        p.subWeapon = firstWpn;
        unlockWeapon(p, firstWpn);
      } else if (p.type === 'link') {
        addUpgrade(p, 'UPG_blueRing');
        addUpgrade(p, 'magicShield');
        if (powerupMode === 'classic' && cw) {
          unlockWeapon(p, cw.link);
          p.subWeapon = cw.link;
        }
      } else if (p.type === 'samus') {
        addUpgrade(p, 'morphBall');
        addUpgrade(p, 'bomb');
        addUpgrade(p, 'longBeam');
        if (powerupMode === 'classic') {
          unlockWeapon(p, 'missile');
          if (p.subWeapon === 'none') p.subWeapon = 'missile';
        }
      } else if (p.type === 'megaman') {
        addUpgrade(p, 'UPG_chargeShot');
      } else if (p.type === 'simon') {
        addUpgrade(p, 'whipLevel2');
        p.doubleShotLevel = Math.max(p.doubleShotLevel ?? 1, 2) as 1 | 2 | 3;
        if (powerupMode === 'classic' && cw) {
          unlockWeapon(p, cw.simonStart);
          p.subWeapon = cw.simonStart;
        }
      } else if (p.type === 'ryu') {
        if (powerupMode === 'classic') {
          addUpgrade(p, 'swordExtension');
          if (cw) {
            unlockWeapon(p, cw.ryuStart);
            p.subWeapon = cw.ryuStart;
          }
        }
      } else if (p.type === 'sophia') {
        addUpgrade(p, 'hyper');
        if (classicSophiaUpgrades) addUpgrade(p, 'UPG_hover');
      }
      // Restore AS3 Mushroom stored upgrades (Mushroom.as:144-152) in Modern mode
      if (powerupMode === 'modern' && p.type !== 'mario' && p.type !== 'luigi' && sourcePickup?.storedUpgrades) {
        if (sourcePickup.storedViewedUpgrades) {
          p.viewedUpgrades = [...sourcePickup.storedViewedUpgrades];
          if (p.type === 'sophia') p.sophiaViewedUpgrades = [...sourcePickup.storedViewedUpgrades];
        }
        for (const upg of sourcePickup.storedUpgrades) {
          applyPickupToHero(state, upg);
        }
      }
      if ((prevTier === 0 || (p.type !== 'mario' && p.type !== 'luigi')) && p.type !== 'sophia') {
        if (state.mode !== 'title') state.hitFreezeTimer = 1.0;
        p.transitionTimer = 1.0;
        p.transitionDuration = 1.0;
        p.transitionKind = (p.type === 'mario' || p.type === 'luigi') ? 'grow' : 'upgrade';
        p.transitionFromTier = prevTier;
        p.transitionToTier = p.powerTier;
        if (p.type === 'link') p.liftingPickupKind = 'UPG_mushroom';
      }
      pushPendingTutorial(state, 'mushroom');
      if (p.type === 'megaman') {
        pushPendingTutorial(state, 'megamanPowerUp');
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_fireFlower':
    case 'fireFlower': {
      const prevTier = p.powerTier;
      const hadFireFlower = p.powerTier === 2;
      p.powerTier = 2;
      addUpgrade(p, 'UPG_fireFlower');
      p.hp = p.maxHp;
      refillAllWeaponEnergy(p);
      p.height = CHAR_META[p.type].tallHeight;
      if (state.mode !== 'title') state.hitFreezeTimer = 1.0;
      p.transitionTimer = 1.0;
      p.transitionDuration = 1.0;
      p.transitionKind = 'upgrade';
      p.transitionFromTier = prevTier;
      p.transitionToTier = 2;
      if (p.type === 'link') p.liftingPickupKind = 'UPG_fireFlower';
      if (p.type === 'mario' || p.type === 'luigi') {
        p.subWeapon = 'fire_flower';
        unlockWeapon(p, 'fire_flower');
      } else if (p.type === 'bill') {
        const secondWpn = powerupMode === 'classic' && cw ? cw.billSecond : 'spread_gun';
        p.rapidLevel = 1;
        p.subWeapon = secondWpn;
        unlockWeapon(p, 'machine_gun');
        unlockWeapon(p, secondWpn);
        unlockWeapon(p, 'laser_gun');
      } else if (p.type === 'samus') {
        addUpgrade(p, 'morphBall');
        addUpgrade(p, 'bomb');
        addUpgrade(p, 'longBeam');
        addUpgrade(p, 'iceBeam');
        addUpgrade(p, 'waveBeam');
        addUpgrade(p, 'screwAttack');
        addUpgrade(p, 'UPG_missileExpansion');
        p.maxAmmo = 99;
        const samusWpn = powerupMode === 'classic' && cw ? cw.samus : 'missile';
        p.subWeapon = samusWpn;
        unlockWeapon(p, samusWpn);
      } else if (p.type === 'link') {
        addUpgrade(p, 'UPG_redRing');
        addUpgrade(p, 'magicShield');
        addUpgrade(p, 'magicSword');
        addUpgrade(p, 'UPG_bombBag');
        addUpgrade(p, 'UPG_quiver');
        p.maxAmmo = 40;
        const linkWpn = powerupMode === 'classic' && cw ? cw.link : 'magic_boomerang';
        p.subWeapon = linkWpn;
        unlockWeapon(p, linkWpn);
        unlockWeapon(p, 'bow');
        unlockWeapon(p, 'bomb');
      } else if (p.type === 'simon') {
        addUpgrade(p, 'whipLevel3');
        addUpgrade(p, 'UPG_triple');
        p.doubleShotLevel = 3;
        const simonWpn = powerupMode === 'classic' && cw ? cw.simonExtra : 'cross';
        p.subWeapon = simonWpn;
        unlockWeapon(p, simonWpn);
        unlockWeapon(p, 'axe');
        unlockWeapon(p, 'holy_water');
        unlockWeapon(p, 'stopwatch');
      } else if (p.type === 'megaman' || p.type === 'bass') {
        const megaWpn =
          powerupMode === 'classic' && cw
            ? p.type === 'bass'
              ? cw.bass
              : cw.megaman
            : 'pharaoh_shot';
        unlockWeapon(p, megaWpn);
        unlockWeapon(p, 'water_shield');
        unlockWeapon(p, 'screw_crusher');
        unlockWeapon(p, 'rush_coil');
        p.subWeapon = megaWpn;
      } else if (p.type === 'ryu') {
        addUpgrade(p, 'jumpSlash');
        addUpgrade(p, 'swordExtension');
        addUpgrade(p, 'UPG_scroll');
        p.maxAmmo = 200;
        const ryuWpn = powerupMode === 'classic' && cw ? cw.ryuExtra : 'fire_wheel';
        p.subWeapon = ryuWpn;
        unlockWeapon(p, ryuWpn);
        unlockWeapon(p, 'windmill_shuriken');
      } else if (p.type === 'sophia') {
        if (classicSophiaUpgrades) {
          addUpgrade(p, 'crusher');
          addUpgrade(p, 'UPG_wallClimb');
          addUpgrade(p, 'UPG_ceilingClimb');
          const weapon =
            state.settingsSnapshot?.sophiaWeapon === 'homing_missile'
              ? 'homing_missile'
              : cw?.sophia || 'sophia_missile';
          unlockWeapon(p, weapon);
          if (p.subWeapon === 'none' || p.subWeapon === weapon) p.subWeapon = weapon;
          if (hadFireFlower) {
            if (weapon === 'homing_missile') {
              p.sophiaHomingMissileAmmo = Math.min(20, (p.sophiaHomingMissileAmmo ?? 0) + 4);
            } else {
              p.sophiaMissileAmmo = Math.min(60, (p.sophiaMissileAmmo ?? 0) + 12);
            }
          }
        } else {
          p.subWeapon = 'homing_missile';
          unlockWeapon(p, 'homing_missile');
          addUpgrade(p, 'hyper');
        }
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_wallClimb':
    case 'UPG_ceilingClimb':
    case 'UPG_hover': {
      addUpgrade(p, kind);
      pushPendingTutorial(state, kind);
      soundManager.playSound(p.type === 'sophia' ? 'sophiaGetPickup' : 'powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_crusher':
    case 'UPG_hyper': {
      addUpgrade(p, kind === 'UPG_crusher' ? 'crusher' : 'hyper');
      pushPendingTutorial(state, kind);
      soundManager.playSound(p.type === 'sophia' ? 'sophiaGetPickup' : 'powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_missile':
    case 'UPG_homingMissile': {
      if (p.type === 'sophia') {
        const weapon = kind === 'UPG_missile' ? 'sophia_missile' : 'homing_missile';
        unlockWeapon(p, weapon);
        updateSophiaSubWeapon(p);
      } else if (kind === 'UPG_missile') {
        addUpgrade(p, kind);
        unlockWeapon(p, 'missile');
        if (p.subWeapon === 'none') p.subWeapon = 'missile';
      }
      pushPendingTutorial(state, kind);
      soundManager.playSound(p.type === 'sophia' ? 'sophiaGetPickup' : 'powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'REG_missileAmmo':
    case 'REG_homingMissileAmmo': {
      if (p.type === 'sophia') {
        const weapon = kind === 'REG_missileAmmo' ? 'sophia_missile' : 'homing_missile';
        unlockWeapon(p, weapon);
        updateSophiaSubWeapon(p);
        if (weapon === 'sophia_missile') {
          p.sophiaMissileAmmo = Math.min(60, (p.sophiaMissileAmmo ?? 0) + 6);
        } else {
          p.sophiaHomingMissileAmmo = Math.min(20, (p.sophiaHomingMissileAmmo ?? 0) + 2);
        }
      } else {
        addUpgrade(p, 'UPG_missile');
        unlockWeapon(p, 'missile');
        if (p.subWeapon === 'none') p.subWeapon = 'missile';
        p.ammo = Math.min(p.maxAmmo, p.ammo + 2);
        if (p.type === 'samus') {
          pushPendingTutorial(state, 'samusAmmo');
        }
      }
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.ammoPickupsCollected = (state.statDeltas.ammoPickupsCollected ?? 0) + 1;
      soundManager.playSound(
        p.type === 'sophia'
          ? 'sophiaGetPickup'
          : p.type === 'samus'
            ? 'samusGetMissile'
            : 'powerup'
      );
      spawnScoreEffect(state, p.x, p.y - p.height, 200);
      break;
    }
    case 'charUpgrade': {
      if (upgradeKey) {
        addUpgrade(p, upgradeKey);
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    default: {
      if (kind.startsWith('UPG_')) {
        applySingleExclusionAndReplaceable(p, kind);
        const mappedWeapon = UPGRADE_TO_SUBWEAPON[kind];
        if (mappedWeapon) {
          unlockWeapon(p, mappedWeapon);
          p.subWeapon = mappedWeapon;
        }
        // Character-specific derived upgrade effects (AS3 <Char>.as hitPickup)
        if (kind === 'UPG_bombBag' || kind === 'UPG_quiver') {
          p.maxAmmo = 40;
          p.ammo = Math.min(p.maxAmmo, p.ammo + 10);
        } else if (kind === 'UPG_missileExpansion') {
          p.maxAmmo = 99;
          p.ammo = Math.min(99, p.ammo + 10);
        } else if (kind === 'UPG_double') {
          p.doubleShotLevel = Math.max(p.doubleShotLevel ?? 1, 2) as 1 | 2 | 3;
        } else if (kind === 'UPG_triple') {
          p.doubleShotLevel = 3;
        } else if (kind === 'UPG_rapid1') {
          p.rapidLevel = Math.max(p.rapidLevel ?? 0, 1) as 0 | 1 | 2;
        } else if (kind === 'UPG_rapid2') {
          p.rapidLevel = 2;
        } else if (kind === 'UPG_scroll') {
          p.maxAmmo = 200;
          p.ammo = Math.min(200, p.ammo + 20);
        }
        if (p.type !== 'sophia') {
          if (state.mode !== 'title') state.hitFreezeTimer = 1.0;
          p.transitionTimer = 1.0;
          p.transitionDuration = 1.0;
          p.transitionKind = 'upgrade';
          if (p.type === 'link') p.liftingPickupKind = kind;
        }
        soundManager.playSound('powerup');
        spawnScoreEffect(state, p.x, p.y - p.height, 1000);
        pushPendingTutorial(state, kind);
      }
      break;
    }
  }
}

export function collectPickups(state: GameState, dt: number): void {
  const p = state.player;
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    if (pk.collected) {
      state.pickups.splice(i, 1);
      continue;
    }
    pk.age += dt;
    if (pk.expiresAt !== undefined && pk.age >= pk.expiresAt) {
      state.pickups.splice(i, 1);
      continue;
    }

    // Physical Rush Companion state machine (Rush.as)
    if (pk.kind === 'rush_companion') {
      if (pk.rushState === 'fall') {
        pk.vy += 1050 * dt;
        pk.y += pk.vy * dt;
        const footRow = Math.floor(pk.y / TILE_SIZE);
        const pkCol = Math.floor(pk.x / TILE_SIZE);
        if (isSolidAt(state, pkCol, footRow)) {
          pk.y = footRow * TILE_SIZE;
          pk.vy = 0;
          pk.rushState = 'wait';
          pk.rushTimer = 4.0;
        }
      } else if (pk.rushState === 'wait' || pk.rushState === 'land') {
        pk.rushTimer = (pk.rushTimer ?? 4.0) - dt;
        if (pk.rushTimer <= 0) {
          state.pickups.splice(i, 1);
          continue;
        }
        const bounds = getHeroCollisionBounds(p);
        if (
          !p.dead &&
          p.vy >= 0 &&
          aabbOverlap(
            bounds.left,
            bounds.bottom - 10,
            bounds.right - bounds.left,
            12,
            pk.x - pk.width / 2,
            pk.y - pk.height,
            pk.width,
            14
          )
        ) {
          p.y = pk.y - pk.height;
          p.vy = -800;
          p.onGround = false;
          pk.rushState = 'spring';
          pk.rushTimer = 0.65;
          soundManager.playSound('spring');
        }
      } else if (pk.rushState === 'spring') {
        pk.rushTimer = (pk.rushTimer ?? 0.65) - dt;
        if (pk.rushTimer <= 0) {
          state.pickups.splice(i, 1);
          continue;
        }
      }
      if (pk.y > state.worldHeight + 60) {
        state.pickups.splice(i, 1);
      }
      continue;
    }

    if (pk.emergeTimer > 0) {
      pk.emergeTimer = Math.max(0, pk.emergeTimer - dt);
    } else if (pk.kind !== 'coin' && pk.kind !== 'fireFlower' && pk.kind !== 'clock' && pk.kind !== 'wing' && pk.kind !== 'atom' && pk.kind !== 'hudsonBee' && pk.kind !== 'hammer') {
      // AS3 Mushroom.as: BOUNCE_GRAVITY = 1500 while rising (vy < 0), FALL_GRAVITY = 5000 & FALL_SPEED = 340 otherwise
      if (pk.gravityScale > 0) {
        const grav = pk.vy < 0 ? 1500 : 5000;
        pk.vy = Math.min(340, pk.vy + grav * pk.gravityScale * dt);
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      // Full AABB horizontal wall turn
      if (pk.vx !== 0) {
        const dirSign = Math.sign(pk.vx);
        const edgeX = pk.x + dirSign * (pk.width / 2);
        const wallCol = Math.floor(edgeX / TILE_SIZE);
        const topRow = Math.floor((pk.y - pk.height + 2) / TILE_SIZE);
        const botRow = Math.floor((pk.y - 2) / TILE_SIZE);
        let hitWall = false;
        for (let r = topRow; r <= botRow; r++) {
          if (isSolidAt(state, wallCol, r)) {
            hitWall = true;
            break;
          }
        }
        if (hitWall) {
          pk.x =
            dirSign > 0
              ? wallCol * TILE_SIZE - pk.width / 2
              : (wallCol + 1) * TILE_SIZE + pk.width / 2;
          pk.vx = -pk.vx;
        }
      }

      // Full AABB ground landing / Star bouncing across left & right feet
      if (pk.vy > 0) {
        const footRow = Math.floor(pk.y / TILE_SIZE);
        const leftCol = Math.floor((pk.x - pk.width / 2 + 2) / TILE_SIZE);
        const rightCol = Math.floor((pk.x + pk.width / 2 - 2) / TILE_SIZE);
        let landed = false;
        for (let c = leftCol; c <= rightCol; c++) {
          if (isSolidAt(state, c, footRow)) {
            landed = true;
            break;
          }
        }
        if (landed) {
          pk.y = footRow * TILE_SIZE;
          pk.vy = pk.bounces ? -340 : 0;
        }
      }

      if (pk.y > state.worldHeight + 60) {
        state.pickups.splice(i, 1);
        continue;
      }
    }

    // Interpolate emerging pickup position and allow collection during emergence (Pickup.exitBrickStart())
    const emergeDelay = pk.emergeDelay ?? 0;
    const emergeDuration = pk.emergeDuration ?? 0.36;
    const emergeProgress =
      pk.emergeTimer > emergeDelay
        ? Math.max(0, Math.min(1, 1 - (pk.emergeTimer - emergeDelay) / emergeDuration))
        : 1;
    const pickupY =
      pk.emergeTimer > 0
        ? pk.emergeStartY - (pk.emergeStartY - pk.y) * emergeProgress
        : pk.y;

    // Player collection check
    const bounds = getHeroCollisionBounds(p);
    if (
      !p.dead &&
      aabbOverlap(
        bounds.left,
        bounds.top,
        bounds.right - bounds.left,
        bounds.bottom - bounds.top,
        pk.x - pk.width / 2,
        pickupY - pk.height,
        pk.width,
        pk.height
      )
    ) {
      pk.collected = true;
      applyPickupToHero(state, pk.kind, pk.upgradeKey, pk);
      state.pickups.splice(i, 1);
    }
  }
}
