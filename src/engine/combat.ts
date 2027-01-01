/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, resolveSourceSkinNum } from '../data/catalog';
import { GameState, ProjectileEntity, StatusPropertyTag, SubWeaponId, TileData } from '../types';
import { soundManager } from '../utils/audio';
import {
  spawnExplosion,
  spawnFireballPop,
  spawnScoreEffect,
  spawnSophiaExplosion,
  spawnSlashArc,
  spawnStarBurst,
} from './effects';
import { damageEnemy } from './enemies';
import { assets } from './assets';
import { getSuperArmCarriedBrickPosition, getSuperArmParentFrameLabel, getSuperArmProjectileCenter, setMegaManArmFrame } from './superArm';
import {
  getEnemySpriteHitRects,
  getLinkAttackWorldRect,
  getRyuFireDragonBallWorldHitRect,
  getRyuWindmillWorldHitRect,
  shouldRyuWindmillDamageEnemy,
  worldHitRectsOverlap,
} from './spritehitboxes';
import { InputSnapshot, isJustPressed } from './input';
import { nextUid } from './levels';
import { getMegaManEnergyKey, queueMegaManEnergyPickup, spendMegaManWeaponEnergy } from './megaManEnergy';
import { cycleMegaManPrimaryWeapon, getMegaManClassicSecondaryWeapon } from './megaManWeapons';
import { aabbOverlap, getHeroCollisionBounds, damagePlayer, hitBlockFromBelow, hitBlockWithProjectile, isSolidAt } from './physics';
import { getSophiaBulletRotation, getSophiaCannonAim, getSophiaTripleMissileRotation } from './sophia';
import { recordDirectSurvivalUpgradePickup } from './survivalUpgradeEffects';
import { getSurvivalCharacterUpgradeCatalog } from './survivalUpgradeCatalog';

const MEGAMAN_NON_DEFAULT_PROJECTILE_KINDS = new Set([
  'super_arm_brick', 'metal_blade', 'hard_knuckle', 'pharaoh_shot', 'pharaoh_balloon',
  'flame_blast', 'magma_bazooka', 'magma_bazooka_charge', 'water_shield_orb', 'screw_crusher',
]);

/** Original MegaManProjectile.metalBladeSetDir(): source input, launch point and damage. */
export function getMetalBladeLaunch(
  player: { x: number; y: number; height: number; facing: -1 | 1 },
  aim: { up: boolean; down: boolean; horizontal: boolean },
) {
  let vx = 0;
  let vy = 0;
  if (aim.up) vy = -450;
  else if (aim.down) vy = 450;
  if (aim.horizontal || (!aim.up && !aim.down)) vx = 450 * player.facing;
  if (vx !== 0 && vy !== 0) {
    vx *= 0.75;
    vy *= 0.75;
  }
  return {
    x: player.x,
    y: player.y - player.height / 2,
    vx,
    vy,
    damage: 1.5,
  };
}

/** The source default PR_PIERCE_AGG is rejected by targets that resist pierce. */
export function shouldMegaManProjectileDeflect(
  pierceResistance: number | undefined,
  armored: boolean,
  pierceStrength = 0,
  allWeaponsPierce = false,
): boolean {
  return !allWeaponsPierce && (pierceResistance ?? (armored ? 5 : 0)) > pierceStrength;
}

/** Original MegaManProjectile.screwCrusher(): fixed launch vector and source damage. */
export function getScrewCrusherLaunch(player: { x: number; y: number; height: number; facing: -1 | 1 }) {
  return {
    x: player.x + 48 * player.facing,
    y: player.y - player.height / 2,
    vx: 150 * player.facing,
    vy: -562.5,
    gravityScale: 1.25,
    damage: 1.75,
  };
}

/** Original attackObjNonPiercing() reverses Metal Blade, or chooses ±SPEED for a vertical shot. */
export function resolveMetalBladeContact(vx: number, projectileX: number, targetX: number) {
  return { vx: vx === 0 ? (projectileX < targetX ? -450 : 450) : -vx, vy: -350, stopHit: true as const };
}

/** Original attackObjNonPiercing() deflects Screw Crusher once, then sets stopHit. */
export function resolveScrewCrusherEnemyContact(vx: number) {
  return { vx: -vx, vy: -350, stopHit: true as const };
}

/** Original MegaManProjectile.hitGround(): explode on non-Brick ground or an item Brick. */
export function shouldFlameBlastExplodeOnGround(tile: TileData | undefined): boolean {
  return !tile || (tile.kind !== 'brick' && tile.kind !== 'qblock') || Boolean(tile.item);
}

/** Return true only on the first update that overlaps a Flame Blast block. */
export function shouldFlameBlastHitBlock(previousTileIds: string[], tileId: string): boolean {
  return !previousTileIds.includes(tileId);
}

export interface FlameBlastGroundContactInput {
  currentX: number; currentY: number; previousX: number; previousY: number;
  width: number; height: number; tileLeft: number; tileTop: number; tileSize: number;
}
/** Resolve the original Ground hit side and the Flame Blast registration point. */
export function resolveFlameBlastGroundContact(input: FlameBlastGroundContactInput): {
  x: number; y: number; rotationDeg: 0 | 90 | 180 | 270; side: 'bottom' | 'top' | 'left' | 'right';
} {
  const { currentX: x, currentY: y, previousX: px, previousY: py, width, height, tileLeft, tileTop, tileSize } = input;
  const tileRight = tileLeft + tileSize, tileBottom = tileTop + tileSize;
  const dx = x - px, dy = y - py;
  const crossedRight = dx > 0 && px + width / 2 <= tileLeft && x + width / 2 >= tileLeft;
  const crossedLeft = dx < 0 && px - width / 2 >= tileRight && x - width / 2 <= tileRight;
  const crossedBottom = dy > 0 && py + height / 2 <= tileTop && y + height / 2 >= tileTop;
  const crossedTop = dy < 0 && py - height / 2 >= tileBottom && y - height / 2 <= tileBottom;
  if (crossedBottom) return { x, y: tileTop, rotationDeg: 0, side: 'bottom' };
  if (crossedTop) return { x, y: tileBottom, rotationDeg: 180, side: 'top' };
  if (crossedLeft) return { x: tileRight, y, rotationDeg: 90, side: 'left' };
  if (crossedRight) return { x: tileLeft, y, rotationDeg: 270, side: 'right' };
  const overlapX = Math.max(0, Math.min(x + width / 2, tileRight) - Math.max(x - width / 2, tileLeft));
  const overlapY = Math.max(0, Math.min(y + height / 2, tileBottom) - Math.max(y - height / 2, tileTop));
  if (dx !== 0 && (dy === 0 || overlapX <= overlapY)) return dx < 0
    ? { x: tileRight, y, rotationDeg: 90, side: 'left' }
    : { x: tileLeft, y, rotationDeg: 270, side: 'right' };
  return dy < 0 ? { x, y: tileBottom, rotationDeg: 180, side: 'top' }
    : { x, y: tileTop, rotationDeg: 0, side: 'bottom' };
}

function getMegaManHardKnuckleYOffset(player: GameState['player']): number {
  const grounded = player.onGround || player.onPlatform;
  if (player.type !== 'megaman' && player.type !== 'bass') return grounded ? 26 : 34;
  const sourceSkinNum = resolveSourceSkinNum(player.type, player.skinNum);
  if (player.type === 'megaman' && [2, 3, 4, 5, 8, 9, 19].includes(sourceSkinNum)) {
    return grounded ? 19 : 31;
  }
  if (player.type === 'megaman' && sourceSkinNum === 11) return grounded ? 22 : 32;
  return grounded ? 26 : 34;
}

function fireMagmaBazookaVolley(state: GameState, charged: boolean): boolean {
  const player = state.player;
  if (!charged && state.projectiles.some(projectile =>
    projectile.owner === 'player' && MEGAMAN_NON_DEFAULT_PROJECTILE_KINDS.has(projectile.kind)
  )) return false;
  const energyCost = charged ? 12 : 2;
  if (!state.activeCheats?.infiniteAmmo &&
      !spendMegaManWeaponEnergy(player, 'magma_bazooka', energyCost)) return false;
  const facing = player.facing;
  const isMegaManSkin = player.type === 'megaman';
  const skin = isMegaManSkin
    ? CHAR_META.megaman.defaultSkins.find(definition => definition.skinNum === player.skinNum)
    : undefined;
  const isGameBoySkin = isMegaManSkin && player.skinNum === 2;
  const isRokkoSkin = isMegaManSkin && player.skinNum === 11;
  const groundOffset = skin?.isProtoMan || isGameBoySkin ? 19 : isRokkoSkin ? 22 : 26;
  const airOffset = skin?.isProtoMan || isGameBoySkin ? 31 : isRokkoSkin ? 32 : 34;
  const originX = player.x + facing * 38;
  const originY = player.y - (player.onGround ? groundOffset : airOffset);
  for (const trajectory of ['up', 'mid', 'down'] as const) {
    state.projectiles.push({
      id: nextUid('prj'),
      owner: 'player',
      kind: charged ? 'magma_bazooka_charge' : 'magma_bazooka',
      attackId: charged ? 'megaman_magma_bazooka_charge' : 'megaman_magma_bazooka',
      x: originX,
      y: originY,
      vx: facing * 450 * (trajectory === 'mid' ? 1 : 0.75),
      vy: trajectory === 'up' ? -337.5 : trajectory === 'down' ? 337.5 : 0,
      width: charged ? 30 : 16,
      height: charged ? 25 : 12,
      damage: charged ? 3 : 1,
      facing,
      age: 0,
      maxAge: Number.MAX_SAFE_INTEGER,
      bounces: 0,
      gravityScale: 0,
      properties: charged ? ['pierce_on_defeat'] : [],
      pierceStrength: 0,
    });
  }
  player.shootAnimTimer = 0.22;
  setMegaManArmFrame(player, 'shoot');
  return true;
}

/** Pharaoh Balloon's MovieClip advances on DEL_SLOW (100 ms).
 * Frame 47 sets MEDIUM at 500 ms; frame 51 transitions beyond frame 50
 * and sets FULL at 800 ms after the 250 ms visibility delay. */
export function getPharaohChargeLevel(elapsedSinceVisibleSeconds: number): 0 | 1 | 2 {
  return elapsedSinceVisibleSeconds >= 0.8 ? 2 : elapsedSinceVisibleSeconds >= 0.5 ? 1 : 0;
}

/** Source attackObjNonPiercing(): stop further hits and deflect away from the enemy. */
export function resolvePharaohBalloonEnemyContact(balloonX: number, enemyX: number) {
  return {
    vx: balloonX < enemyX ? -450 : 450,
    vy: -350,
    stopHit: true as const,
  };
}

/** Original createWaterShield(): eight 45px orbs, offset by π when facing left. */
export function getWaterShieldOrbInitialState(facing: -1 | 1, index: number) {
  const orbitAngle = (Math.PI * 2 * index) / 8 - (facing < 0 ? Math.PI : 0);
  return {
    orbitAngle,
    orbitRadius: 45,
    orbitDirection: facing,
    visible: orbitAngle <= 0,
    stopHit: orbitAngle > 0,
  };
}

function launchPharaohBalloon(
  state: GameState,
  balloon: ProjectileEntity,
  facing: -1 | 1,
  aimUp: boolean,
  aimDown: boolean,
): boolean {
  const player = state.player;
  if ((balloon.pharaohChargeLevel ?? 0) < 1) return false;
  if (!state.activeCheats?.infiniteAmmo && !spendMegaManWeaponEnergy(player, 'pharaoh_shot', 8)) return false;

  balloon.kind = 'pharaoh_shot';
  balloon.pharaohAttached = false;
  balloon.pharaohReleasePending = false;
  balloon.visible = true;
  balloon.damage = balloon.pharaohChargeLevel === 2 ? 4 : 2;
  balloon.x = player.x + facing * 38;
  balloon.y = player.y - (player.onGround ? 26 : 34);
  balloon.vx = facing * 450 * (aimUp || aimDown ? 0.75 : 1);
  balloon.vy = (aimUp ? -450 : aimDown ? 450 : 0) * (aimUp || aimDown ? 0.75 : 1);
  balloon.facing = facing;
  balloon.age = 0;
  balloon.maxAge = Number.MAX_SAFE_INTEGER;
  balloon.width = 32;
  balloon.height = 32;
  balloon.properties = balloon.pharaohChargeLevel === 2 ? ['pierce_on_defeat'] : [];
  balloon.pharaohStopHit = false;
  player.shootAnimTimer = 0.22;
  if (player.type === 'megaman' || player.type === 'bass') {
    setMegaManArmFrame(player, player.onGround ? 'standThrow' : 'throw');
    player.stopWhileShootingTimer = 0.2;
  }
  return true;
}

/**
 * BillBullet.setDir() uses character- and posture-specific muzzle registration
 * points. Keep these values aligned with BillBullet.OFS_ARR in the read-only AS3 source.
 */
function getBillMuzzleOrigin(
  player: GameState['player'],
  nx: number,
  ny: number,
  spreadDistance = 0,
): { x: number; y: number } {
  const gameBoySkin = [2, 5, 12, 13].includes(player.skinNum);
  const offsets = gameBoySkin
    ? {
        upX: 7, upY: 77, diagonalUpX: 28, diagonalUpY: 60,
        standX: 33, standY: 34, diagonalDownX: 25, diagonalDownY: 20,
        crouchX: 36, crouchY: 10, flipTopY: 45, flipDiagonal: 6,
        flipMidY: 25, flipRightX: 25, flipBottomY: 0,
        fallTopY: 68, fallDiagonalUpY: 61, fallRightX: 25,
        fallBottomY: 26, fallMidY: 45,
      }
    : {
        upX: 9, upY: 93, diagonalUpX: 27, diagonalUpY: 69,
        standX: 35, standY: 45, diagonalDownX: 30, diagonalDownY: 26,
        crouchX: 36, crouchY: 15, flipTopY: 45, flipDiagonal: 6,
        flipMidY: 25, flipRightX: 25, flipBottomY: 0,
        fallTopY: 78, fallDiagonalUpY: 61, fallRightX: 25,
        fallBottomY: 26, fallMidY: 45,
      };
  const direction = nx === 0 ? player.facing : Math.sign(nx);
  const airborneJump = !player.onGround && !player.onPlatform && player.billJumped === true;
  let x = player.x;
  let y = player.y;

  if (ny < 0 && nx === 0) {
    if (player.onGround || player.onPlatform) {
      x += direction * offsets.upX;
      y -= offsets.upY;
    } else {
      y -= airborneJump ? offsets.flipTopY : offsets.fallTopY;
    }
    y += spreadDistance;
  } else if (ny < 0 && nx !== 0) {
    x += direction * (player.onGround || player.onPlatform
      ? offsets.diagonalUpX
      : airborneJump ? offsets.flipRightX - offsets.flipDiagonal : offsets.fallRightX);
    y -= player.onGround || player.onPlatform
      ? offsets.diagonalUpY
      : airborneJump ? offsets.flipTopY - offsets.flipDiagonal : offsets.fallDiagonalUpY;
    x -= direction * spreadDistance;
    y += spreadDistance;
  } else if (ny > 0 && nx !== 0) {
    x += direction * (player.onGround || player.onPlatform
      ? offsets.diagonalDownX
      : airborneJump ? offsets.flipRightX - offsets.flipDiagonal : offsets.fallRightX);
    y -= player.onGround || player.onPlatform
      ? offsets.diagonalDownY
      : airborneJump ? offsets.flipBottomY + offsets.flipDiagonal : offsets.fallBottomY;
    x -= direction * spreadDistance;
    y -= spreadDistance;
  } else if (ny > 0 && nx === 0 && !player.onGround && !player.onPlatform && airborneJump) {
    y -= offsets.flipBottomY + spreadDistance;
  } else if (ny > 0 && nx === 0 && !player.onGround && !player.onPlatform) {
    x += direction * offsets.fallRightX - direction * spreadDistance;
    y -= offsets.fallMidY;
  } else if (ny > 0 && nx === 0) {
    x += direction * offsets.crouchX - direction * spreadDistance;
    y -= offsets.crouchY;
  } else if (player.crouching && (player.onGround || player.onPlatform)) {
    x += direction * offsets.crouchX - direction * spreadDistance;
    y -= offsets.crouchY;
  } else {
    x += direction * (player.onGround || player.onPlatform
      ? offsets.standX
      : airborneJump ? offsets.flipRightX : offsets.fallRightX);
    y -= player.onGround || player.onPlatform
      ? offsets.standY
      : airborneJump ? offsets.flipMidY : offsets.fallMidY;
    x -= direction * spreadDistance;
  }

  return { x, y };
}

function isSophiaHomingTargetEligible(state: GameState, enemy: GameState['enemies'][number]): boolean {
  // SophiaBullet.getEnemyToTrack() accepts every on-screen Enemy unless stopHit
  // is set (the original sets that flag on death); frozen and shell states remain valid.
  return enemy.state !== 'dead' && enemy.state !== 'squished' &&
    enemy.x >= state.cameraX - 80 && enemy.x <= state.cameraX + SCREEN_WIDTH + 80 &&
    (!enemy.armored || state.activeCheats?.allWeaponsPierce === true);
}

/** Preserve SophiaBullet.getEnemyToTrack()'s original iteration-order quirk. */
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
      // The AS3 implementation does not update cDist after replacing target.
      target = enemy;
    }
  }
  return target;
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

/** Brick.hitProj() is registered independently of visibility in the original. */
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
      if (tile && !tile.broken && (tile.kind === 'brick' || tile.kind === 'qblock')) {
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
  // Ground.hitByAttack() is registered for Brick objects regardless of visibility.
  for (const { col, row } of findOverlappingBlockTiles(state, x, y, width, height)) {
    hitBlockFromBelow(state, col, row, effectiveBreak);
  }
}

function fireSubWeapon(state: GameState, input: InputSnapshot, weaponOverride?: SubWeaponId): void {
  const p = state.player;
  const dir = p.facing;
  const weapon = weaponOverride ?? p.subWeapon;
  const isMegaManCharacter = p.type === 'megaman' || p.type === 'bass';
  const startMegaManStopWhileShooting = () => {
    if (isMegaManCharacter) p.stopWhileShootingTimer = 0.2;
  };
  const startMegaManArmShot = (frame: 'shoot' | 'throw' | 'fist' | 'standThrow') => {
    if (!isMegaManCharacter) return;
    p.shootAnimTimer = 0.22;
    setMegaManArmFrame(p, frame);
  };
  const cx = p.x + dir * 14;
  const cy = p.y - p.height * 0.58;
  const simonX = p.x + dir * 22;
  const simonY = p.y - (p.crouching ? 30 : 50);

  if (p.type === 'simon') {
    const maxProjectiles = p.upgrades.includes('UPG_triple') ? 3 : p.upgrades.includes('UPG_double') ? 2 : 1;
    if (state.projectiles.filter(projectile => projectile.owner === 'player').length >= maxProjectiles) return;
  }
  if (p.type === 'ryu' && state.projectiles.some(projectile =>
    projectile.owner === 'player' && projectile.kind === weapon
  )) return;

  // Check if hero uses ammo for secondary weapon
  const spendAmmo = (cost: number, megaManWeapon?: SubWeaponId) => {
    if (state.activeCheats?.infiniteAmmo) return true;
    if ((p.type === 'megaman' || p.type === 'bass') && megaManWeapon) return spendMegaManWeaponEnergy(p, megaManWeapon, cost);
    if (p.type === 'link') {
      const reserve = weapon === 'bomb'
        ? 'linkBombAmmo'
        : weapon === 'bow'
          ? 'linkArrowAmmo'
          : undefined;
      if (!reserve || p[reserve] < cost) return false;
      p[reserve] -= cost;
      return true;
    }
    if (p.type === 'samus') {
      if (p.samusMissileAmmo < cost) return false;
      p.samusMissileAmmo -= cost;
      return true;
    }
    if (p.type === 'simon') {
      if (p.simonHearts < cost) return false;
      p.simonHearts -= cost;
      return true;
    }
    if (p.type === 'ryu') {
      if (p.ryuNinjitsuAmmo < cost) return false;
      p.ryuNinjitsuAmmo -= cost;
      return true;
    }
    if (p.ammo < cost) return false;
    p.ammo -= cost;
    return true;
  };

  if (!isMegaManCharacter) p.shootAnimTimer = 0.22;

  if (p.type === 'sophia' && (p.subWeapon === 'sophia_missile' || p.subWeapon === 'homing_missile')) {
    const aim = getSophiaCannonAim(p, input);
    if (p.subWeapon === 'sophia_missile') {
      if (state.projectiles.some(projectile => projectile.kind === 'sophia_missile')) return;
      if (!state.activeCheats?.infiniteAmmo && (p.sophiaMissileAmmo ?? 0) < 3) return;
      if (!state.activeCheats?.infiniteAmmo) p.sophiaMissileAmmo = (p.sophiaMissileAmmo ?? 0) - 3;
      const axis = aim.x !== 0 ? 'x' : 'y';
      const direction = (axis === 'x' ? aim.x : aim.y) as -1 | 1;
      const launchRotation = getSophiaTripleMissileRotation(p, aim);
      for (const spread of [-1, 0, 1]) {
        state.projectiles.push({
          id: nextUid('prj'), owner: 'player', kind: 'sophia_missile',
          attackId: 'sophia_triple_missile',
          x: aim.originX, y: aim.originY,
          // SophiaBullet.setDir() starts the forward component at zero;
          // updateStats() accelerates it toward the 425 px/s cap.
          vx: axis === 'x' ? 0 : spread * 120,
          vy: axis === 'y' ? 0 : spread * 120,
          width: 24, height: 14, damage: 3, facing: aim.facing,
          age: 0, maxAge: 2.8, bounces: 0, gravityScale: 0,
          properties: [],
          pierceStrength: 10,
          missileAxis: axis, missileDirection: direction,
          ...(launchRotation === undefined ? {} : { rotationDeg: launchRotation }),
        });
      }
    } else {
      const count = state.projectiles.filter(projectile => projectile.kind === 'homing_missile').length;
      if (count >= 4) return;
      const target = findSophiaHomingTarget(state, aim.originX, aim.originY);
      if (!target || (!state.activeCheats?.infiniteAmmo && (p.sophiaHomingMissileAmmo ?? 0) < 1)) return;
      if (!state.activeCheats?.infiniteAmmo) p.sophiaHomingMissileAmmo = (p.sophiaHomingMissileAmmo ?? 0) - 1;
      state.projectiles.push({
        id: nextUid('prj'), owner: 'player', kind: 'homing_missile',
        attackId: 'sophia_homing_missile',
        x: aim.originX, y: aim.originY, vx: 0, vy: 0,
        width: 24, height: 14, damage: 3, facing: aim.facing,
        age: 0, maxAge: 12, bounces: 0, gravityScale: 0,
        properties: [],
        pierceStrength: 0,
        targetEnemyId: target.id, missileSpeed: 0, inactiveTimer: 0,
      });
    }
    soundManager.playSound('sophiaMissile');
    return;
  }

  switch (weapon) {
    case 'boomerang':
    case 'magic_boomerang': {
      const isMagic = weapon === 'magic_boomerang' ||
        (p.type === 'link' && weapon === 'boomerang' && p.upgrades.includes('magicBoomerang'));
      soundManager.playSound('boomerang');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: isMagic ? 'magic_boomerang' : 'boomerang',
        attackId: 'link_boomerang',
        x: cx,
        y: cy,
        vx: dir * (isMagic ? 400 : 300),
        vy: 0,
        width: 22,
        height: 22,
        damage: isMagic ? 2 : 1,
        facing: dir,
        age: 0,
        maxAge: 2.2,
        bounces: 0,
        gravityScale: 0,
        properties: isMagic ? ['pierce_always'] : ['pierce_always'],
        pierceStrength: p.type === 'link' ? 10 : 0,
        returning: false,
        boomerangStartX: cx,
        boomerangStartY: cy,
        boomerangTurnDistance: isMagic ? 270 : 150,
        boomerangFollowAcceleration: isMagic ? 60 : 25,
        boomerangFrictionStarted: false,
      });
      break;
    }
    case 'bomb': {
      // Link.setBombIfPossible() caps the active bombs at three.
      if (state.projectiles.filter(projectile => projectile.owner === 'player' && projectile.kind === 'link_bomb').length >= 3) return;
      if (!spendAmmo(1)) return;
      p.attackTimer = 0.22;
      p.attackCooldown = 0.26;
      soundManager.playSound('bomb');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'link_bomb',
        attackId: 'link_bomb',
        x: cx,
        y: cy,
        vx: dir * 140,
        vy: -180,
        width: 22,
        height: 22,
        damage: 4,
        facing: dir,
        age: 0,
        maxAge: 1.25,
        bounces: 1,
        gravityScale: 1,
        properties: ['explosive'],
        pierceStrength: 10,
      });
      break;
    }
    case 'bow': {
      if (!spendAmmo(1)) return;
      p.attackTimer = 0.22;
      p.attackCooldown = 0.26;
      soundManager.playSound('bow');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'arrow',
        attackId: 'link_arrow',
        x: cx,
        y: cy,
        vx: dir * 480,
        vy: 0,
        width: 26,
        height: 10,
        damage: 2,
        facing: dir,
        age: 0,
        maxAge: 1.4,
        bounces: 0,
        gravityScale: 0,
        properties: [],
        pierceStrength: 0,
      });
      break;
    }
    case 'metal_blade': {
      if (!spendAmmo(2, 'metal_blade')) return;
      startMegaManStopWhileShooting();
      soundManager.playSound('megaBuster');
      const launch = getMetalBladeLaunch(p, {
        up: input.up,
        down: input.down,
        horizontal: input.left || input.right,
      });
      startMegaManStopWhileShooting();
      startMegaManArmShot(p.onGround ? 'standThrow' : 'throw');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'metal_blade',
        attackId: 'megaman_metal_blade',
        x: launch.x,
        y: launch.y,
        vx: launch.vx,
        vy: launch.vy,
        width: 22,
        height: 22,
        damage: launch.damage,
        facing: dir,
        age: 0,
        maxAge: Number.MAX_SAFE_INTEGER,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_on_defeat'],
        pierceStrength: 0,
      });
      break;
    }
    case 'pharaoh_shot': {
      // The original caps active MegaManProjectile instances before creating the
      // ordinary shot; the attached balloon is a separate projectile object.
      const megaManProjectileCount = state.projectiles.filter(projectile =>
        projectile.owner === 'player' && [
          'mega_buster', 'bass_buster', 'metal_blade', 'pharaoh_shot', 'pharaoh_balloon',
          'flame_blast', 'hard_knuckle', 'screw_crusher', 'water_shield_orb',
        ].includes(projectile.kind),
      ).length;
      const canCreateInitialShot = megaManProjectileCount < 1;
      if (canCreateInitialShot) {
        if (!spendAmmo(4, 'pharaoh_shot')) return;
        startMegaManStopWhileShooting();
        startMegaManArmShot(p.onGround ? 'standThrow' : 'throw');
        state.projectiles.push({
          id: nextUid('prj'), owner: 'player', kind: 'pharaoh_shot',
          attackId: 'megaman_pharaoh_shot',
          x: p.x + dir * 38, y: p.y - (p.onGround ? 26 : 34),
          vx: dir * 450 * (input.up || input.down ? 0.75 : 1),
          vy: (input.up ? -450 : input.down ? 450 : 0) * (input.up || input.down ? 0.75 : 1),
          width: 32, height: 32, damage: 1.5, facing: dir,
          age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0, properties: [],
        });
      } else {
        p.shootAnimTimer = 0;
      }
      if (!state.projectiles.some(projectile => projectile.kind === 'pharaoh_balloon' && projectile.pharaohAttached) &&
          (state.activeCheats?.infiniteAmmo || (p.megaManWeaponEnergy.pharaohShot ?? 0) >= 8)) {
        state.projectiles.push({
          id: nextUid('prj'), owner: 'player', kind: 'pharaoh_balloon',
          attackId: 'megaman_pharaoh_shot',
          x: p.x, y: p.y - p.height - 30, vx: 0, vy: 0,
          width: 32, height: 32, damage: 4, facing: dir,
          age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 0,
          properties: ['pierce_on_defeat'], visible: false, pharaohChargeLevel: 0, pharaohAttached: true,
        });
      }
      break;
    }
    case 'magma_bazooka': {
      fireMagmaBazookaVolley(state, false);
      break;
    }
    case 'flame_blast':
    case 'hard_knuckle':
    case 'screw_crusher': {
      const isHardKnuckle = weapon === 'hard_knuckle';
      if (isHardKnuckle && state.projectiles.some(projectile =>
        projectile.owner === 'player' && MEGAMAN_NON_DEFAULT_PROJECTILE_KINDS.has(projectile.kind)
      )) {
        p.shootAnimTimer = 0;
        return;
      }
      const energyCost = isHardKnuckle ? 8
        : weapon === 'flame_blast' ? 4 : 2;
      if (!spendAmmo(energyCost, weapon)) return;
      if (isHardKnuckle || weapon === 'screw_crusher') startMegaManStopWhileShooting();
      startMegaManArmShot(isHardKnuckle ? 'fist'
        : weapon === 'screw_crusher' ? (p.onGround ? 'standThrow' : 'throw')
          : 'shoot');
      if (isHardKnuckle && !p.onGround && !p.onPlatform) p.hardKnuckleStopUpdateTimer = 0.16;
      setMegaManArmFrame(p, isHardKnuckle ? 'fist'
        : weapon === 'screw_crusher' ? (p.onGround ? 'standThrow' : 'throw')
          : 'shoot');
      if (weapon === 'screw_crusher') soundManager.playSound('screwCrusher');
      else if (isHardKnuckle) soundManager.playSound('megaBuster');
      else soundManager.playSound('chargeShot');
      const screwCrusherLaunch = weapon === 'screw_crusher' ? getScrewCrusherLaunch(p) : undefined;
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: weapon,

        x: isHardKnuckle ? p.x + dir * 38 : screwCrusherLaunch?.x ?? cx,
        y: isHardKnuckle ? p.y - getMegaManHardKnuckleYOffset(p) : screwCrusherLaunch?.y ?? cy,
        attackId: weapon === 'flame_blast' ? 'megaman_flame_blast'
          : isHardKnuckle ? 'megaman_hard_knuckle' : 'megaman_screw_crusher',
        vx: isHardKnuckle ? 0 : screwCrusherLaunch?.vx ?? dir * 450,
        vy: screwCrusherLaunch?.vy ?? 0,
        width: isHardKnuckle ? 16 : 26,
        height: isHardKnuckle ? 12 : 24,
        damage: isHardKnuckle ? 8 : screwCrusherLaunch?.damage ?? (weapon === 'flame_blast' ? 3.5 : 3),
        facing: dir,
        age: 0,
        maxAge: (isHardKnuckle || weapon === 'screw_crusher')
          ? Number.MAX_SAFE_INTEGER : weapon === 'flame_blast' ? 30 : 1.6,
        ...(isHardKnuckle ? { startupTimer: 0.16, startupElapsed: 0, stopHit: true } : {}),
        bounces: 0,
        gravityScale: screwCrusherLaunch?.gravityScale ?? (weapon === 'flame_blast' ? 1300 / 1200 : 0),
        properties: weapon === 'flame_blast' ? ['fire'] : [],
        ...(weapon === 'flame_blast' ? { flameBlastHitIds: [] } : {}),
        pierceStrength: isHardKnuckle ? 10 : 0,
      });
      break;
    }
    case 'water_shield': {
      const activeOrbs = state.projectiles.filter(projectile => projectile.kind === 'water_shield_orb');
      if (activeOrbs.length > 0) {
        // MegaManBase only expands when every remaining orb has completed its appearance sweep.
        if (activeOrbs.some(orb => orb.visible === false)) break;
        for (const orb of activeOrbs) {
          if (orb.waterShieldExpanding) continue;
          orb.waterShieldExpanding = true;
          orb.waterShieldExpandX = p.x;
          orb.waterShieldExpandY = p.y - p.height / 2;
        }
        break;
      }
      if (!spendAmmo(16, 'water_shield')) return;
      startMegaManArmShot('shoot');
      soundManager.playSound('waterShield');
      for (let i = 0; i < 8; i++) {
        const orbit = getWaterShieldOrbInitialState(dir, i);
        const centerY = p.y - p.height / 2;
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'water_shield_orb',
          attackId: 'megaman_water_shield',
          x: p.x + Math.cos(orbit.orbitAngle) * orbit.orbitRadius,
          y: centerY + Math.sin(orbit.orbitAngle) * orbit.orbitRadius,
          vx: 0,
          vy: 0,
          width: 20,
          height: 20,
          damage: 2.75,
          facing: dir,
          age: 0,
          maxAge: Number.MAX_SAFE_INTEGER,
          bounces: 0,
          gravityScale: 0,
          properties: [],
          ...orbit,
        });
      }
      break;
    }
    case 'rush_coil': {
      if (!spendAmmo(4, 'rush_coil')) return;
      p.vy = -760;
      p.onGround = false;
      soundManager.playSound('spring');
      spawnStarBurst(state, p.x, p.y, '#EF4444');
      break;
    }
    case 'missile':
    case 'sophia_missile':
    case 'homing_missile': {
      if (!spendAmmo(1)) return;
      soundManager.playSound(p.type === 'samus' ? 'samusMissile' : 'sophiaMissile');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: weapon,

        x: cx,
        y: cy,
        vx: dir * 420,
        vy: 0,
        width: 24,
        height: 14,
        damage: 3,
        facing: dir,
        age: 0,
        maxAge: 1.8,
        bounces: 0,
        gravityScale: 0,
        properties: ['explosive'],
        attackId: p.type === 'samus' ? 'samus_missile' : undefined,
        pierceStrength: p.type === 'samus' ? 10 : 0,
      });
      break;
    }
    case 'dagger': {
      if (!spendAmmo(1)) return;
      soundManager.playSound('dagger');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'dagger',
        attackId: 'simon_dagger',
        x: simonX,
        y: simonY,
        vx: dir * 500,
        vy: 0,
        width: 24,
        height: 10,
        damage: 2,
        facing: dir,
        age: 0,
        maxAge: 1.2,
        bounces: 0,
        gravityScale: 0,
        properties: [],
        pierceStrength: 0,
      });
      break;
    }
    case 'axe': {
      if (!spendAmmo(1)) return;
      soundManager.playSound('axe');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'simon_axe',
        attackId: 'simon_axe',
        x: simonX,
        y: simonY,
        vx: dir * 250,
        vy: -560,
        width: 24,
        height: 24,
        damage: 3,
        facing: dir,
        age: 0,
        maxAge: 1.8,
        bounces: 0,
        gravityScale: 1.25,
        properties: ['pierce_always'],
        pierceStrength: 0,
      });
      break;
    }
    case 'cross': {
      if (!spendAmmo(2)) return;
      soundManager.playSound('boomerang');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'simon_cross',
        attackId: 'simon_cross',
        x: simonX,
        y: simonY,
        vx: dir * 200,
        vy: 0,
        width: 24,
        height: 24,
        damage: 2,
        facing: dir,
        age: 0,
        maxAge: 2.3,
        bounces: 0,
        gravityScale: 0,
        properties: ['pierce_always'],
        pierceStrength: 0,
        returning: false,
        simonCrossTurnX: simonX + dir * 220,
        simonCrossDirection: dir,
      });
      break;
    }
    case 'holy_water': {
      if (!spendAmmo(1)) return;
      soundManager.playSound('holyWater');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'holy_water',
        attackId: 'simon_holy_water',
        x: simonX,
        y: simonY,
        vx: dir * 250,
        vy: -100,
        width: 20,
        height: 20,
        damage: 2,
        facing: dir,
        age: 0,
        maxAge: 1.8,
        bounces: 0,
        gravityScale: 1,
        properties: ['fire'],
        pierceStrength: 6,
      });
      break;
    }
    case 'stopwatch': {
      if (!spendAmmo(5)) return;
      state.stopwatchTimer = 3;
      soundManager.playSound('stopwatch');
      spawnStarBurst(state, p.x, p.y - p.height / 2, '#60A5FA');
      break;
    }
    case 'fire_dragon_ball':
    case 'shuriken':
    case 'windmill_shuriken':
    case 'fire_wheel': {
      const cost = weapon === 'shuriken' ? 3 : 5;
      if (!state.activeCheats?.infiniteAmmo && p.ryuNinjitsuAmmo < cost) return;
      if (p.ryuThrowTimer !== undefined) return;
      const climbing = p.wallClinging;
      const backwards = climbing && ((dir === 1 && input.left) || (dir === -1 && input.right));
      p.ryuThrowWeapon = weapon;
      p.ryuThrowPose = climbing ? (backwards ? 'climbBackwards' : 'climb')
        : !p.onGround ? 'fall' : p.crouching ? 'crouch' : 'stand';
      p.ryuThrowFacing = dir;
      p.ryuThrowTimer = 0.27;
      p.attackTimer = Math.max(p.attackTimer, 0.27);
      break;
    }
    default:
      break;
  }
}

function spawnRyuProjectile(
  state: GameState,
  weapon: 'shuriken' | 'windmill_shuriken' | 'fire_wheel' | 'fire_dragon_ball',
  pose: NonNullable<GameState['player']['ryuThrowPose']>,
  facing: -1 | 1,
): void {
  const p = state.player;
  const cost = weapon === 'shuriken' ? 3 : 5;
  if (!state.activeCheats?.infiniteAmmo && p.ryuNinjitsuAmmo < cost) return;
  if (!state.activeCheats?.infiniteAmmo) p.ryuNinjitsuAmmo -= cost;

  const backwards = pose === 'climbBackwards';
  const climbing = pose === 'climb' || backwards;
  const projectileFacing = backwards ? (facing === 1 ? -1 : 1) : facing;
  const offsetX = backwards ? 40 : climbing ? 20 : pose === 'crouch' || pose === 'fall' ? 26 : 30;
  const offsetY = climbing ? 45 : pose === 'crouch' ? 32 : 42;
  const x = p.x + projectileFacing * offsetX;
  const y = p.y - offsetY;

  if (weapon === 'fire_wheel') {
    soundManager.playSound('fireWheel');
    state.projectiles.push({
      id: nextUid('prj'), owner: 'player', kind: 'fire_wheel',
      attackId: 'ryu_fire_wheel', x, y,
      vx: projectileFacing * 450, vy: -450,
      width: 26, height: 26, damage: 4, facing: projectileFacing,
      age: 0, maxAge: 1.5, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 0,
    });
    return;
  }

  if (weapon === 'fire_dragon_ball') {
    soundManager.playSound('ryuFireDragonBall');
    state.projectiles.push({
      id: nextUid('prj'), owner: 'player', kind: 'fire_dragon_ball',
      attackId: 'ryu_fire_dragon_ball', x, y,
      vx: projectileFacing * 450, vy: 450,
      width: 24, height: 24, damage: 4, facing: projectileFacing,
      age: 0, maxAge: 2, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 6,
    });
    return;
  }

  const windmill = weapon === 'windmill_shuriken';
  soundManager.playSound('shuriken');
  state.projectiles.push({
    id: nextUid('prj'), owner: 'player', kind: weapon,
    attackId: windmill ? 'ryu_windmill_shuriken' : 'ryu_shuriken',
    x, y, vx: projectileFacing * (windmill ? 800 : 600), vy: 0,
    width: windmill ? 30 : 22, height: windmill ? 30 : 22,
    damage: 3, facing: projectileFacing,
    age: 0, maxAge: windmill ? Number.MAX_SAFE_INTEGER : 2,
    bounces: 0, gravityScale: 0,
    properties: windmill ? ['pierce_always'] : [],
    pierceStrength: windmill ? 6 : 0,
    ...(windmill ? { ryuWindmillOnRightSide: false, ryuWindmillReverse: false } : {}),
  });
}


function performRyuSlash(state: GameState, isJumpSlash: boolean): void {
  const p = state.player;
  const dir = p.facing;
  if (isJumpSlash) {
    p.ryuJumpSlashActive = true;
    p.ryuJumpSlashHitIds = [];
    p.ryuJumpSlashHitTileIds = [];
    p.ryuJumpSlashElapsed = 0;
    p.attackTimer = 0;
    p.attackCooldown = 0.22;
    soundManager.playSound('ryuSlash');
    return;
  }
  p.attackTimer = 0.27; // six source frames at the 45ms Ryu attack cadence.
  p.attackCooldown = 0.22;
  p.ryuSlashElapsed = 0;
  p.ryuSlashHitIds = [];
  p.ryuSlashHitTileIds = [];
  const hasSwordExtension = p.upgrades.includes('UPG_swordExtension') || p.upgrades.includes('swordExtension');
  const crouching = p.crouching;
  const width = hasSwordExtension ? (crouching ? 79 : 75) : 48;
  const height = hasSwordExtension ? 32 : (crouching ? 15 : 13);
  const x = dir > 0 ? p.x + 16 : p.x - 16 - width;
  const y = p.y - (crouching ? 38 : 50);
  spawnSlashArc(state, x + width / 2, y + height / 2, dir, '#60A5FA');
  soundManager.playSound('ryuSlash');
}

function updateRyuSlash(state: GameState, dt: number): void {
  const p = state.player;
  if (p.ryuSlashElapsed === undefined) return;
  const elapsed = p.ryuSlashElapsed + dt;
  p.ryuSlashElapsed = elapsed;
  const frame = Math.floor(elapsed / 0.045);
  // Keep the full six-frame pose timeline; contact is only active on source attack frames.
  if (frame > 5 || p.attackTimer <= 0) {
    p.ryuSlashElapsed = undefined;
    p.ryuSlashHitIds = [];
    p.ryuSlashHitTileIds = [];
    return;
  }
  // Ryu.as uses attack-2/3 for skins 0–2, but Start/-2 for Haggle Man skins 3–4.
  const sourceSkinNum = resolveSourceSkinNum('ryu', p.skinNum);
  const firstContactFrame = sourceSkinNum === 3 || sourceSkinNum === 4 ? 0 : 1;
  if (frame > firstContactFrame + 1) {
    p.ryuSlashHitIds = [];
    p.ryuSlashHitTileIds = [];
    return;
  }
  if (frame < firstContactFrame) return;

  const hasSwordExtension = p.upgrades.includes('UPG_swordExtension') || p.upgrades.includes('swordExtension');
  const crouching = p.crouching;
  const width = hasSwordExtension ? (crouching ? 79 : 75) : 48;
  const height = hasSwordExtension ? 32 : (crouching ? 15 : 13);
  const x = p.facing > 0 ? p.x + 16 : p.x - 16 - width;
  const y = p.y - (crouching ? 38 : 50);
  const previousEnemyIds = new Set(p.ryuSlashHitIds ?? []);
  const currentEnemyIds: string[] = [];
  for (const enemy of state.enemies) {
    if (enemy.state === 'dead' || enemy.state === 'squished') continue;
    if (!aabbOverlap(x, y, width, height, enemy.x - enemy.width / 2, enemy.y - enemy.height, enemy.width, enemy.height)) continue;
    currentEnemyIds.push(enemy.id);
    if (!previousEnemyIds.has(enemy.id)) {
      damageEnemy(state, enemy, 0, [], p.x, 'other', 0, 'ryu_slash');
    }
  }
  p.ryuSlashHitIds = currentEnemyIds;

  const previousTileIds = new Set(p.ryuSlashHitTileIds ?? []);
  const currentTileIds: string[] = [];
  for (const { col, row } of findOverlappingBlockTiles(state, x, y, width, height)) {
    const id = `${col}:${row}`;
    currentTileIds.push(id);
    if (!previousTileIds.has(id)) hitBlockFromBelow(state, col, row, true);
  }
  p.ryuSlashHitTileIds = currentTileIds;
}

/** Simon.attackAnimTmrHandler() advances one source frame every 115ms.
 * Simon.checkAtkRect() enables contact only on attackEnd/crouchAttackEnd.
 */
function updateSimonWhip(state: GameState, dt: number): void {
  const p = state.player;
  if (p.simonWhipElapsed === undefined) return;

  const elapsed = p.simonWhipElapsed + dt;
  p.simonWhipElapsed = elapsed;
  const frame = Math.floor(elapsed / 0.115);
  if (frame < 2) return;
  if (frame > 2) {
    p.simonWhipElapsed = undefined;
    p.simonWhipHitIds = [];
    p.simonWhipHitTileIds = [];
    return;
  }

  const flameWhip = p.upgrades.includes('whipLevel3') || p.upgrades.includes('UPG_whipLevel3');
  const width = flameWhip ? 87 : 57;
  const height = 14;
  const x = p.facing > 0 ? p.x + 15 : p.x - 15 - width;
  const y = p.y - (p.crouching ? 30 : 48);

  const previousEnemyIds = new Set(p.simonWhipHitIds ?? []);
  const currentEnemyIds: string[] = [];
  for (const enemy of state.enemies) {
    if (enemy.state === 'dead' || enemy.state === 'squished') continue;
    if (!aabbOverlap(x, y, width, height, enemy.x - enemy.width / 2, enemy.y - enemy.height, enemy.width, enemy.height)) continue;
    currentEnemyIds.push(enemy.id);
    if (!previousEnemyIds.has(enemy.id)) {
      damageEnemy(state, enemy, 0, [], p.x, 'other', 0, 'simon_whip');
    }
  }
  p.simonWhipHitIds = currentEnemyIds;

  const previousTileIds = new Set(p.simonWhipHitTileIds ?? []);
  const currentTileIds: string[] = [];
  for (const { col, row } of findOverlappingBlockTiles(state, x, y, width, height)) {
    const id = `${col}:${row}`;
    currentTileIds.push(id);
    if (!previousTileIds.has(id)) hitBlockFromBelow(state, col, row, true);
  }
  p.simonWhipHitTileIds = currentTileIds;
}

export function handlePlayerCombat(
  state: GameState,
  input: InputSnapshot,
  prevInput: InputSnapshot,
  dt: number
): void {
  const p = state.player;
  if (p.type === 'bill' && state.settingsSnapshot?.powerupMode === 'classic' &&
      input.select && !prevInput.select) {
    p.attackButtonsSwapped = !p.attackButtonsSwapped;
    p.billMachinePauseTimer = 0;
    p.billMachineBurstShots = 0;
    p.attackCooldown = 0;
    return;
  }
  if ((p.hardKnuckleStopUpdateTimer ?? 0) > 0) return;
  if (p.dead || p.goalState || p.pipeState) {
    p.simonWhipElapsed = undefined;
    p.simonWhipHitIds = [];
    p.simonWhipHitTileIds = [];
    return;
  }

  if (p.type === 'simon' && p.simonWhipElapsed !== undefined) updateSimonWhip(state, dt);
  if (p.type === 'ryu' && p.ryuSlashElapsed !== undefined) updateRyuSlash(state, dt);

  if (p.type === 'ryu' && p.ryuJumpSlashActive) {
    if (p.onGround || p.wallClinging || p.climbingVine) {
      p.ryuJumpSlashActive = false;
      p.ryuJumpSlashHitIds = [];
      p.ryuJumpSlashHitTileIds = [];
      p.ryuJumpSlashElapsed = undefined;
    } else {
      p.ryuJumpSlashElapsed = (p.ryuJumpSlashElapsed ?? 0) + dt;
      const bounds = getHeroCollisionBounds(p);
      if (p.starTimer > 0) {
        // Ryu.hitEnemy() skips landAttack() while starPwr is active; do not retain contact IDs.
        p.ryuJumpSlashHitIds = [];
      } else {
        const previousEnemyIds = new Set(p.ryuJumpSlashHitIds ?? []);
        const currentEnemyIds: string[] = [];
        for (const enemy of state.enemies) {
          if (enemy.state === 'dead' || enemy.state === 'squished') continue;
          if (!aabbOverlap(
            bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top,
            enemy.x - enemy.width / 2, enemy.y - enemy.height, enemy.width, enemy.height,
          )) continue;
          currentEnemyIds.push(enemy.id);
          // Character.hitIsAllowed() suppresses only consecutive-frame contact (L_HIT_DCT).
          if (!previousEnemyIds.has(enemy.id)) {
            damageEnemy(state, enemy, 0, [], p.x, 'other', 0, 'ryu_jump_slash');
          }
        }
        p.ryuJumpSlashHitIds = currentEnemyIds;
      }

      // Ryu.hitGround() attacks IAttackable ground on contact; mirror Brick/ItemBlock tiles.
      const previousTileIds = new Set(p.ryuJumpSlashHitTileIds ?? []);
      const currentTileIds: string[] = [];
      // HitTester.groundHitTest() treats touching hRect edges as contact.
      const contactLeft = bounds.left - 0.01;
      const contactTop = bounds.top - 0.01;
      const contactWidth = bounds.right - bounds.left + 0.02;
      const contactHeight = bounds.bottom - bounds.top + 0.02;
      for (const { col, row } of findOverlappingBlockTiles(
        state, contactLeft, contactTop, contactWidth, contactHeight,
      )) {
        const tileId = `${col}:${row}`;
        currentTileIds.push(tileId);
        if (!previousTileIds.has(tileId)) hitBlockFromBelow(state, col, row, true);
      }
      p.ryuJumpSlashHitTileIds = currentTileIds;
      return;
    }
  }

  const isMegaMan = p.type === 'megaman' || p.type === 'bass';
  const classicMode = state.settingsSnapshot?.powerupMode === 'classic';
  const secondaryWeapon = isMegaMan && classicMode && state.settingsSnapshot
    ? getMegaManClassicSecondaryWeapon(p, state.settingsSnapshot)
    : null;
  const canSwapAttackButtons = secondaryWeapon !== null && secondaryWeapon !== 'charge_kick';
  const attackButtonsSwapped = isMegaMan && classicMode && canSwapAttackButtons && p.attackButtonsSwapped === true;
  const billFirstWeapon = state.settingsSnapshot?.billFirstWeapon ?? 'machine_gun';
  const billSecondWeapon = state.settingsSnapshot?.billSecondWeapon ?? 'spread_gun';
  const billPrimaryWeapon = p.type === 'bill' && classicMode
    ? p.powerTier >= 2
      ? p.attackButtonsSwapped ? billFirstWeapon : billSecondWeapon
      : p.powerTier >= 1 ? billFirstWeapon : 'none'
    : p.subWeapon;
  const billSecondaryWeapon = p.type === 'bill' && classicMode && p.powerTier >= 2
    ? p.attackButtonsSwapped ? billSecondWeapon : billFirstWeapon
    : 'none';
  const billPrimaryHeld = input.attack;
  const billSecondaryHeld = input.special;
  const billMachineGunHeld =
    (billPrimaryWeapon === 'machine_gun' && billPrimaryHeld) ||
    (billSecondaryWeapon === 'machine_gun' && billSecondaryHeld);

  if (p.type === 'megaman' || p.type === 'bass') {
    if (p.slideTimer <= 0) {
      p.chargeKickSlideStarted = false;
      p.chargeKickActive = false;
      p.chargeKickElapsed = 0;
      p.chargeKickHitIds = [];
      p.chargeKickGroundHitIds = [];
    } else if (!p.chargeKickSlideStarted) {
      p.chargeKickSlideStarted = true;
      p.chargeKickElapsed = 0;
      p.chargeKickHitIds = [];
      p.chargeKickGroundHitIds = [];
      p.chargeKickActive = (p.subWeapon === 'charge_kick' || (secondaryWeapon === 'charge_kick' && p.chargeKickSecondaryEnabled === true)) && (
        state.activeCheats?.infiniteAmmo === true || spendMegaManWeaponEnergy(p, 'charge_kick', 4)
      );
    } else if (p.chargeKickActive) {
      p.chargeKickElapsed = (p.chargeKickElapsed ?? 0) + dt;
    }
  }

  if (p.type === 'ryu' && p.ryuThrowTimer !== undefined) {
    p.ryuThrowTimer = Math.max(0, p.ryuThrowTimer - dt);
    if (p.ryuThrowWeapon && p.ryuThrowTimer <= 0.225) {
      if (p.ryuThrowPose && p.ryuThrowFacing) {
        spawnRyuProjectile(state, p.ryuThrowWeapon, p.ryuThrowPose, p.ryuThrowFacing);
      }
      p.ryuThrowWeapon = undefined;
    }
    if (p.ryuThrowTimer === 0) {
      p.ryuThrowTimer = undefined;
      p.ryuThrowWeapon = undefined;
      p.ryuThrowPose = undefined;
      p.ryuThrowFacing = undefined;
    }
    return;
  }

  if (p.type === 'bill') {
    const pauseBefore = p.billMachinePauseTimer ?? 0;
    if (pauseBefore > 0) {
      const pauseRemaining = Math.max(0, pauseBefore - dt);
      p.billMachinePauseTimer = pauseRemaining;
      if (pauseRemaining === 0) p.billMachineBurstShots = 0;
    }
    if ((billPrimaryWeapon === 'machine_gun' || billSecondaryWeapon === 'machine_gun') && !billMachineGunHeld) {
      p.attackCooldown = 0;
    }
    if (!billMachineGunHeld && (p.billMachinePauseTimer ?? 0) === 0) {
      p.billMachineBurstShots = 0;
    }
  }

  const pressedAttack = isJustPressed(input, prevInput, 'attack');
  const pressedSpecial = isJustPressed(input, prevInput, 'special');
  const pressedRun = isJustPressed(input, prevInput, 'run');
  const releasedAttack = !input.attack && prevInput.attack;
  const releasedSpecial = !input.special && prevInput.special;
  const pressedSelect = isJustPressed(input, prevInput, 'select');
  const releasedSelect = !input.select && prevInput.select;
  if (p.type === 'samus' && classicMode && pressedSelect) {
    p.samusMissileMode = !p.samusMissileMode;
  }
  if (p.type === 'samus' && classicMode && pressedSpecial && p.upgrades.includes('missile')) {
    p.samusMissileMode = !p.samusMissileMode;
  }
  const pressedPrimary = attackButtonsSwapped ? pressedSpecial : pressedAttack;
  const pressedSecondary = attackButtonsSwapped ? pressedAttack : pressedSpecial;
  const primaryHeld = attackButtonsSwapped ? input.special : input.attack;
  const secondaryHeld = attackButtonsSwapped ? input.attack : input.special;
  const releasedPrimary = attackButtonsSwapped ? releasedSpecial : releasedAttack;
  const releasedSecondary = attackButtonsSwapped ? releasedAttack : releasedSpecial;
  if (p.type === 'bill' && p.climbingVine && (input.attack || input.special)) return;
  let rushCoilRequested = false;

  if (pressedSelect && classicMode && p.type === 'link') {
    const weapon = state.settingsSnapshot?.linkWeapon === 'bow_and_arrow' ? 'bow' : 'bomb';
    const upgrade = weapon === 'bow' ? 'UPG_bow' : 'UPG_bomb';
    const hasWeapon = p.upgrades.includes(upgrade) || p.upgrades.includes(weapon);
    const ammo = weapon === 'bow' ? p.linkArrowAmmo : p.linkBombAmmo;
    const bombCount = state.projectiles.filter(projectile =>
      projectile.owner === 'player' && projectile.kind === 'link_bomb'
    ).length;
    if (hasWeapon && !p.climbingVine && p.attackTimer <= 0 && p.attackCooldown <= 0 &&
        ammo > 0 && (weapon !== 'bomb' || bombCount < 3)) {
      fireSubWeapon(state, input, weapon);
    }
    return;
  }

  if (pressedSelect && classicMode && p.type === 'ryu' && p.powerTier >= 2 && p.attackCooldown <= 0) {
    const extraWeapon = state.settingsSnapshot?.ryuExtraWeapon;
    if (extraWeapon === 'jump_slash') {
      const infiniteJumpSlash = state.activeCheats?.infiniteAmmo === true || p.upgrades.includes('UPG_infiniteJumpSlash');
      if (!p.onGround && !p.wallClinging && p.attackTimer <= 0 &&
          (infiniteJumpSlash || p.ryuNinjitsuAmmo >= 5)) {
        if (!infiniteJumpSlash) p.ryuNinjitsuAmmo -= 5;
        performRyuSlash(state, true);
      }
    } else if (extraWeapon && !state.projectiles.some(projectile =>
      projectile.owner === 'player' && projectile.kind === extraWeapon
    )) {
      const ammoCost = extraWeapon === 'shuriken' ? 3 : 5;
      if (state.activeCheats?.infiniteAmmo || p.ryuNinjitsuAmmo >= ammoCost) {
        p.attackTimer = 0.24;
        p.attackCooldown = 0.22;
        fireSubWeapon(state, input, extraWeapon);
      }
    }
    return;
  }

  if (pressedSelect && classicMode && p.type === 'simon' && p.powerTier >= 2 &&
      !p.climbingVine && p.attackTimer <= 0 && p.attackCooldown <= 0) {
    const extraWeapon = state.settingsSnapshot?.simonExtraWeapon;
    if (extraWeapon === 'stopwatch') {
      if (state.stopwatchTimer <= 0 && p.simonHearts >= 5) fireSubWeapon(state, input, extraWeapon);
    } else if (extraWeapon) {
      const ammoCost = extraWeapon === 'cross' ? 2 : 1;
      const maxProjectiles = p.upgrades.includes('UPG_triple') ? 3 : p.upgrades.includes('UPG_double') ? 2 : 1;
      const activeProjectiles = state.projectiles.filter(projectile => projectile.owner === 'player').length;
      if (p.simonHearts >= ammoCost && activeProjectiles < maxProjectiles) {
        p.attackTimer = 0.24;
        p.attackCooldown = 0.22;
        fireSubWeapon(state, input, extraWeapon);
      }
    }
    return;
  }

  const pressedClassicSpecial = state.settingsSnapshot?.classicSpecialInput === true &&
    pressedAttack && input.up;
  if (pressedClassicSpecial && p.type === 'ryu') {
    if (p.attackCooldown <= 0) {
      if (p.subWeapon === 'jump_slash') {
        const infiniteJumpSlash = state.activeCheats?.infiniteAmmo === true || p.upgrades.includes('UPG_infiniteJumpSlash');
        if (!p.onGround && !p.wallClinging && p.attackTimer <= 0 &&
            (infiniteJumpSlash || p.ryuNinjitsuAmmo >= 5)) {
          if (!infiniteJumpSlash) p.ryuNinjitsuAmmo -= 5;
          performRyuSlash(state, true);
        }
      } else if (p.subWeapon !== 'none' && !state.projectiles.some(projectile =>
        projectile.owner === 'player' && projectile.kind === p.subWeapon
      )) {
        const ammoCost = p.subWeapon === 'shuriken' ? 3 : 5;
        if (state.activeCheats?.infiniteAmmo || p.ryuNinjitsuAmmo >= ammoCost) {
          p.attackTimer = 0.24;
          p.attackCooldown = 0.22;
          fireSubWeapon(state, input);
        }
      }
    }
    return;
  }

  if (pressedClassicSpecial && p.type === 'simon') {
    if (!p.climbingVine && p.attackTimer <= 0 && p.attackCooldown <= 0) {
      if (p.subWeapon === 'stopwatch') {
        if (state.stopwatchTimer <= 0 && p.simonHearts >= 5) fireSubWeapon(state, input);
      } else if (p.subWeapon !== 'none') {
        const ammoCost = p.subWeapon === 'cross' ? 2 : 1;
        const maxProjectiles = p.upgrades.includes('UPG_triple') ? 3 : p.upgrades.includes('UPG_double') ? 2 : 1;
        const activeProjectiles = state.projectiles.filter(projectile => projectile.owner === 'player').length;
        if (p.simonHearts >= ammoCost && activeProjectiles < maxProjectiles) {
          p.attackTimer = 0.24;
          p.attackCooldown = 0.22;
          fireSubWeapon(state, input);
        }
      }
    }
    return;
  }

  if (isMegaMan) {
    const magmaIsPrimary = p.subWeapon === 'magma_bazooka';
    const magmaIsSecondary = secondaryWeapon === 'magma_bazooka';
    if (!magmaIsPrimary && !magmaIsSecondary) p.magmaBazookaChargeTimer = undefined;
    if (magmaIsPrimary || magmaIsSecondary) {
      const held = magmaIsPrimary ? primaryHeld : secondaryHeld;
      const pressed = magmaIsPrimary ? pressedPrimary : pressedSecondary;
      const released = magmaIsPrimary ? releasedPrimary : releasedSecondary;
      if (pressed) {
        p.magmaBazookaChargeTimer = state.activeCheats?.infiniteAmmo ||
          (p.megaManWeaponEnergy.magmaBazooka ?? 0) >= 12 ? 0 : undefined;
      } else if (held && p.magmaBazookaChargeTimer !== undefined) {
        p.magmaBazookaChargeTimer += dt;
      } else if (released && p.magmaBazookaChargeTimer !== undefined) {
        const chargeDuration = p.magmaBazookaChargeTimer;
        p.magmaBazookaChargeTimer = undefined;
        if (chargeDuration >= 1.45 - 1e-9) fireMagmaBazookaVolley(state, true);
        return;
      }
    }
  }

  if (isMegaMan && classicMode) {
    if (p.type === 'bass' && pressedSelect && canSwapAttackButtons) {
      p.attackButtonsSwapped = !p.attackButtonsSwapped;
      p.chargeTimer = 0;
      soundManager.stopLoop('charge');
    } else if (p.type === 'megaman') {
      if (pressedSelect) {
        p.classicSelectElapsed = 0;
        p.classicSelectTriggered = false;
      }
      if (input.select && p.classicSelectElapsed !== undefined && !p.classicSelectTriggered) {
        p.classicSelectElapsed += dt;
        if (p.classicSelectElapsed >= 0.35) {
          p.classicSelectElapsed = undefined;
          p.classicSelectTriggered = true;
          if (canSwapAttackButtons) {
            p.attackButtonsSwapped = !p.attackButtonsSwapped;
            p.chargeTimer = 0;
            soundManager.stopLoop('charge');
          }
        }
      }
      if (releasedSelect) {
        rushCoilRequested = p.classicSelectElapsed !== undefined && !p.classicSelectTriggered;
        p.classicSelectElapsed = undefined;
        p.classicSelectTriggered = false;
      }
    }
  }

  if (isMegaMan && p.superArmCarry && (pressedPrimary || (secondaryWeapon !== null && secondaryWeapon !== 'charge_kick' && pressedSecondary))) {
    // Snapshot the carried-item origin before clearing carry or changing the pose.
    const parentLabel = getSuperArmParentFrameLabel(p);
    const arm = assets.getFrame('MegaMan', parentLabel)?.subClips?.find((clip) => clip.clip === 'MegaManArm');
    const armLayers = assets.getFrame('MegaManArm', 'superArm')?.layers ?? [];
    const armHeight = Math.max(0, ...armLayers.map((layer) => layer.uv[3] * 2));
    if (!arm || armLayers.length === 0) return;
    const brickPosition = getSuperArmCarriedBrickPosition(p, arm, armHeight);
    const projectileCenter = getSuperArmProjectileCenter(brickPosition);
    if (!state.activeCheats?.infiniteAmmo && !spendMegaManWeaponEnergy(p, 'super_arm', 8)) return;
    const direction = p.facing;
    state.projectiles.push({
      id: nextUid('prj'), owner: 'player', kind: 'super_arm_brick',
      attackId: 'megaman_super_arm', x: projectileCenter.x,
      y: projectileCenter.y, vx: direction * 280, vy: -320,
      width: 32, height: 32, damage: 8, facing: direction,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 4 / 3,
      properties: [], pierceStrength: 0,
      superArmBrickVariant: p.superArmCarry.variant,
    });
    p.superArmCarry = undefined;
    p.shootAnimTimer = 0.2;
    p.superArmThrowTimer = 0.2;
    p.superArmRetainedArmFrame = p.onGround ? 'standThrow' : 'throw';
    p.superArmAirThrowPose = !p.onGround;
    p.stopWhileShootingTimer = 0.2;
    p.attackCooldown = 0.22;
    return;
  }

  if (isMegaMan && rushCoilRequested) {
    fireSubWeapon(state, input, 'rush_coil');
    return;
  }

  if (isMegaMan && ((p.subWeapon === 'pharaoh_shot' && releasedPrimary) || (secondaryWeapon === 'pharaoh_shot' && releasedSecondary))) {
    const balloon = state.projectiles.find(projectile => projectile.kind === 'pharaoh_balloon' && projectile.pharaohAttached);
    if (balloon) {
      if ((balloon.pharaohChargeLevel ?? 0) >= 1) {
        if (p.slideTimer > 0) {
          balloon.pharaohReleasePending = true;
          balloon.pharaohLaunchFacing = p.facing;
          balloon.pharaohLaunchUp = input.up;
          balloon.pharaohLaunchDown = input.down;
        } else if (!launchPharaohBalloon(state, balloon, p.facing, input.up, input.down)) {
          const index = state.projectiles.indexOf(balloon);
          if (index >= 0) state.projectiles.splice(index, 1);
        }
      } else {
        const index = state.projectiles.indexOf(balloon);
        if (index >= 0) state.projectiles.splice(index, 1);
      }
      return;
    }
  }

  // Special cycles the primary weapon in Modern Mode; Classic Mode uses the configured secondary.


  if (
    (p.type === 'megaman' || p.type === 'bass') &&
    pressedSpecial &&
    state.settingsSnapshot?.powerupMode !== 'classic'
  ) {
    const previousWeapon = p.subWeapon;
    const selectedWeapon = cycleMegaManPrimaryWeapon(p, 1);
    if (selectedWeapon !== previousWeapon) {
      p.chargeTimer = 0;
      soundManager.stopLoop('charge');
      soundManager.playSound('cursor');
    }
    return;
  }

  // Mega Man/Bass select a primary weapon: Attack fires it; Run remains movement.
  if (isMegaMan && p.subWeapon !== 'charge_kick' && getMegaManEnergyKey(p.subWeapon) && pressedPrimary) {
    if (p.attackCooldown <= 0) {
      p.attackCooldown = 0.22;
      fireSubWeapon(state, input);
    }
    return;
  }

  if (isMegaMan && secondaryWeapon && pressedSecondary) {
    if (secondaryWeapon === 'charge_kick') {
      p.chargeKickSecondaryEnabled = !p.chargeKickSecondaryEnabled;
      return;
    }
    if (getMegaManEnergyKey(secondaryWeapon) && p.attackCooldown <= 0) {
      p.attackCooldown = 0.22;
      fireSubWeapon(state, input, secondaryWeapon);
    }
    return;
  }

  // MegaManBase.pressSelBtn() cycles primary weapons backward in WEAPON_VEC_DEF order.
  if (pressedSelect && !(isMegaMan && classicMode) && !(p.type === 'samus' && classicMode) &&
      !(classicMode && (p.type === 'bill' || p.type === 'link' || p.type === 'ryu' || p.type === 'simon'))) {
    if (p.type === 'megaman' || p.type === 'bass') {
      const previousWeapon = p.subWeapon;
      const selectedWeapon = cycleMegaManPrimaryWeapon(p);
      if (selectedWeapon !== previousWeapon) {
        p.chargeTimer = 0;
        soundManager.stopLoop('charge');
        soundManager.playSound('cursor');
      }
    } else if (p.unlockedWeapons.length > 1) {
      const idx = p.unlockedWeapons.indexOf(p.subWeapon);
      p.subWeapon = p.unlockedWeapons[(idx + 1) % p.unlockedWeapons.length];
      soundManager.playSound('cursor');
    }
  }

  // Secondary / Sub-Weapon trigger (Up+Attack or Run for armed heroes)
  const usesRunAsSub =
    p.type === 'link' ||
    p.type === 'samus' ||
    p.type === 'simon' ||
    p.type === 'ryu' ||
    p.type === 'sophia';

  if (
    usesRunAsSub &&
    !(p.type === 'sophia' && (p.sophiaWallTransitionActive || p.climbingVine)) &&
    p.attackCooldown <= 0 &&
    pressedRun &&
    p.subWeapon !== 'none'
  ) {
    if (p.type === 'simon') {
      p.attackTimer = 0.24;
    }
    p.attackCooldown = 0.22;
    fireSubWeapon(state, input);
    return;
  }

  // MegaManBase charge timers: 550ms start, 250ms outline 2,
  // 300ms to weak charge, then 350ms to full charge.
  if (p.type === 'megaman' && p.subWeapon === 'none' && p.upgrades.includes('chargeShot')) {
    if (primaryHeld) {
      p.chargeTimer += dt;
      if (p.chargeTimer >= 0.55) {
        soundManager.startChargeLoop();
      }
    } else if (releasedPrimary) {
      soundManager.stopLoop('charge');
      const isFullCharge = p.chargeTimer >= 1.45;
      const isWeakCharge = p.chargeTimer >= 0.8;
      if (isWeakCharge) {
        const dir = p.facing;
        const sourceSkinNum = resolveSourceSkinNum('megaman', p.skinNum);
        const isCutManSkin = sourceSkinNum === 13 || sourceSkinNum === 21;
        const isIceManSkin = sourceSkinNum === 14;
        const bx = p.x + dir * 38;
        const by = p.y - getMegaManHardKnuckleYOffset(p);
        const properties: StatusPropertyTag[] = isCutManSkin
          ? ['pierce_always']
          : isFullCharge
            ? ['pierce_on_defeat']
            : [];
        if (isFullCharge && isIceManSkin) properties.push('freeze');

        soundManager.playSound('chargeShot');
        p.shootAnimTimer = 0.28;
        setMegaManArmFrame(p, 'shoot');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: isFullCharge ? 'mega_charge' : 'mega_charge_weak',
          attackId: isFullCharge ? 'megaman_charge_shot' : 'megaman_weak_charge_shot',
          x: bx,
          y: by,
          vx: dir * 450,
          vy: 0,
          width: 34,
          height: 26,
          hitboxWidth: isFullCharge ? 30.00146484375 : 18.00048828125,
          hitboxHeight: isFullCharge ? 25.0009765625 : 15.00048828125,
          hitboxOffsetX: dir * (isFullCharge ? -1.999267578125 : -0.999755859375),
          hitboxOffsetY: isFullCharge ? 0.00048828125 : 0.000244140625,
          damage: isFullCharge ? 3 : 2,
          facing: dir,
          age: 0,
          maxAge: Number.MAX_SAFE_INTEGER,
          bounces: 0,
          gravityScale: 0,
          properties,
          freezeDuration: isFullCharge && isIceManSkin ? 2 : undefined,
          pierceStrength: 0,
        });
      }
      p.chargeTimer = 0;
      if (isWeakCharge) return;
    }
  } else {
    p.chargeTimer = 0;
  }

  // Samus Screw Attack is active only during the source flip lifecycle, not the entire jump.
  if (p.type === 'samus' && p.upgrades.includes('screwAttack') && p.samusFlipActive && !p.starTimer && !p.onGround) {
    for (const en of state.enemies) {
      if (en.state === 'dead' || en.state === 'squished' || en.kind === 'bowser') continue;
      if (
        aabbOverlap(
          p.x - p.width * 0.7,
          p.y - p.height,
          p.width * 1.4,
          p.height,
          en.x - en.width / 2,
          en.y - en.height,
          en.width,
          en.height
        )
      ) {
        damageEnemy(state, en, 0, [], p.x, 'other', 10, 'samus_screw_attack');
      }
    }
  }

  // Primary Attack
  const wantsAutoBill = p.type === 'bill' && billPrimaryWeapon === 'machine_gun' && primaryHeld;
  const wantsAutoBillSecondary = p.type === 'bill' && billSecondaryWeapon === 'machine_gun' && secondaryHeld;
  const pressedBillSecondary = p.type === 'bill' && billSecondaryWeapon !== 'none' && pressedSecondary;
  const wantsBassAuto = p.type === 'bass' && p.subWeapon === 'none' && input.attack;
  if (!pressedPrimary && !wantsAutoBill && !wantsAutoBillSecondary && !pressedBillSecondary && !wantsBassAuto) return;
  if (p.attackCooldown > 0) return;

  const dir = p.facing;
  const centerY = p.y - p.height * 0.56;

  switch (p.type) {
    case 'mario':
    case 'luigi': {
      if (p.subWeapon === 'hammer' || p.upgrades.includes('hammer')) {
        p.attackCooldown = 0.26;
        p.shootAnimTimer = 0.2;
        soundManager.playSound('axe');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'player_hammer',
          attackId: 'mario_hammer',
          x: p.x + dir * 12,
          y: p.y - p.height + 6,
          vx: dir * 210,
          vy: -430,
          width: 22,
          height: 22,
          damage: 3,
          facing: dir,
          age: 0,
          maxAge: 1.8,
          bounces: 0,
          gravityScale: 0.95,
          properties: ['pierce_always'],
          pierceStrength: 0,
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
            attackId: 'mario_fireball',
            x: p.x + dir * 14,
            y: p.y - p.height * 0.6,
            vx: dir * 340,
            vy: 80,
            width: 16,
            height: 16,
            damage: 1,
            facing: dir,
            age: 0,
            maxAge: 2.0,
            bounces: 6,
            gravityScale: 0.85,
            properties: ['fire'],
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
      const sx = isUpThrust || isDownThrust ? p.x - 12 : dir > 0 ? p.x + 8 : p.x - 42;
      const sy = isUpThrust ? p.y - p.height - 26 : isDownThrust ? p.y - 4 : p.y - p.height * 0.72;
      const sw = isUpThrust || isDownThrust ? 24 : 34;
      const sh = isUpThrust || isDownThrust ? 26 : 18;
      spawnSlashArc(state, sx + sw / 2, sy + sh / 2, dir, '#E2E8F0');

      const attackFrame = !p.onGround && p.aimY > 0
        ? 'dwnThrustStart'
        : !p.onGround && p.aimY < 0 ? 'upThrustStart' : 'attackStart';
      const sourceAttackRect = getLinkAttackWorldRect(p, attackFrame);
      for (const en of state.enemies) {
        if (en.state === 'dead' || en.state === 'squished') continue;
        const spriteHitRects = getEnemySpriteHitRects(en);
        const hasSourceHitboxes = Boolean(
          sourceAttackRect &&
          spriteHitRects &&
          (spriteHitRects.primary || spriteHitRects.secondary),
        );
        const sourceRectHit = Boolean(
          hasSourceHitboxes &&
          sourceAttackRect &&
          spriteHitRects &&
          [spriteHitRects.primary, spriteHitRects.secondary].some(
            (rect) => rect !== null && worldHitRectsOverlap(sourceAttackRect, rect),
          ),
        );
        const fallbackHit = !hasSourceHitboxes && aabbOverlap(
          sx, sy, sw, sh,
          en.x - en.width / 2, en.y - en.height, en.width, en.height,
        );
        if (sourceRectHit || fallbackHit) {
          damageEnemy(state, en, 0, [], p.x, 'other', 0, 'link_sword');
          if (isDownThrust) {
            p.vy = -440; // Down-thrust pogo bounce
          }
        }
      }
      hitTilesInMeleeBox(state, sx, sy, sw, sh, true);

      // Full-HP Sword Beam
      if (p.hp >= p.maxHp && !isUpThrust && !isDownThrust) {
        const activeBeams = state.projectiles.filter((pr) => pr.kind === 'sword_beam').length;
        if (activeBeams === 0) {
          soundManager.playSound('swordBeam');
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'sword_beam',
            attackId: 'link_sword_beam',
            x: p.x + dir * 20,
            y: p.y - p.height * 0.6,
            vx: dir * 420,
            vy: 0,
            width: 24,
            height: 14,
            damage: 2,
            facing: dir,
            age: 0,
            maxAge: 1.0,
            bounces: 0,
            gravityScale: 0,
            properties: [],
            pierceStrength: 0,
          });
        }
      }
      break;
    }

    case 'megaman': {
      const count = state.projectiles.filter((pr) => pr.owner === 'player' && pr.kind === 'mega_buster').length;
      if (count < 3) {
        p.attackCooldown = 0.12;
        p.shootAnimTimer = 0.22;
        setMegaManArmFrame(p, 'shoot');
        soundManager.playSound('megaBuster');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'mega_buster',
          attackId: 'megaman_buster',
          x: p.x + dir * 18,
          y: p.y - p.height * 0.56,
          vx: dir * 460,
          vy: 0,
          width: 16,
          height: 12,
          damage: 1,
          facing: dir,
          age: 0,
          maxAge: Number.MAX_SAFE_INTEGER,
          bounces: 0,
          gravityScale: 0,
          properties: [],
        });
      }
      break;
    }

    case 'bass': {
      const activeBusterShots = state.projectiles.filter(pr => pr.owner === 'player' && pr.kind === 'bass_buster').length;
      const maxBusterShots = p.powerTier >= 1 ? 4 : 3;
      if (activeBusterShots >= maxBusterShots) break;
      p.attackCooldown = 0.11;
      p.shootAnimTimer = 0.18;
      setMegaManArmFrame(p, 'shoot');
      soundManager.playSound('megaBuster');
      const ax = p.aimX || dir;
      const ay = p.aimY;
      const len = Math.hypot(ax, ay) || 1;
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: 'bass_buster',
        attackId: 'bass_buster',
        x: p.x + (ax / len) * 18,
        y: p.y - p.height * 0.58 + (ay / len) * 14,
        vx: (ax / len) * 470,
        vy: (ay / len) * 470,
        width: 14,
        height: 12,
        damage: 1,
        facing: dir,
        age: 0,
        maxAge: Number.MAX_SAFE_INTEGER,
        bounces: 0,
        gravityScale: 0,
        properties: [],
      });
      break;
    }

    case 'samus': {
      if (classicMode && p.samusMissileMode && p.upgrades.includes('missile') && !p.morphBall) {
        p.attackCooldown = 0.16;
        fireSubWeapon(state, input, 'missile');
      } else if (p.morphBall && p.upgrades.includes('bomb')) {
        p.attackCooldown = 0.28;
        soundManager.playSound('bomb');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'morph_bomb',
          attackId: 'samus_morph_bomb',
          x: p.x,
          y: p.y - 10,
          vx: 0,
          vy: 0,
          width: 16,
          height: 16,
          damage: 3,
          facing: dir,
          age: 0,
          maxAge: 0.75,
          bounces: 0,
          gravityScale: 0,
          properties: ['explosive'],
          pierceStrength: 0,
        });
      } else {
        p.attackCooldown = 0.16;
        p.shootAnimTimer = 0.22;
        const isIce = p.subWeapon === 'ice_beam' || p.upgrades.includes('iceBeam');
        const isWave = p.subWeapon === 'wave_beam' || p.upgrades.includes('waveBeam');
        const isLong = p.upgrades.includes('longBeam');
        const shootUp = input.up && !input.down;
        const props: StatusPropertyTag[] = [];
        if (isIce) props.push('freeze');
        if (isWave) props.push('pierce_always');

        soundManager.playSound(isIce ? 'samusIce' : 'samusShot');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: isIce ? 'samus_ice' : isWave ? 'samus_wave' : 'samus_beam',
          attackId: isIce ? 'samus_ice_beam' : isWave ? 'samus_wave_beam' : 'samus_beam',
          x: shootUp ? p.x + dir * 2 : p.x + dir * 18,
          y: shootUp ? p.y - p.height - 6 : p.y - p.height * 0.62,
          vx: shootUp ? 0 : dir * 480,
          vy: shootUp ? -480 : 0,
          width: 18,
          height: 14,
          damage: isWave ? 2 : 1,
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
      // Simon.as advances attackStart -> attack-2 -> attackEnd at 115ms/frame.
      // Contact is resolved by updateSimonWhip() only on the third frame.
      p.attackTimer = 0.345;
      p.attackCooldown = 0.345;
      p.simonWhipElapsed = 0;
      p.simonWhipHitIds = [];
      p.simonWhipHitTileIds = [];
      soundManager.playSound('whip');
      break;
    }

    case 'bill': {
      const useSecondary = billSecondaryWeapon !== 'none' &&
        (pressedBillSecondary || (!pressedPrimary && wantsAutoBillSecondary));
      const weap = classicMode
        ? useSecondary ? billSecondaryWeapon : billPrimaryWeapon
        : p.subWeapon;
      if (classicMode && weap === 'none') break;
      const billWeaponHeld = useSecondary ? secondaryHeld : primaryHeld;
      const billWeaponWasHeld = useSecondary ? prevInput.special : prevInput.attack;
      const rapidSpeedMultiplier = 1 + (p.rapidLevel ?? 0) * 0.1;
      const activePlayerProjectiles = state.projectiles.filter((pr) => pr.owner === 'player').length;
      p.attackCooldown = weap === 'machine_gun' ? 0.11 : weap === 'laser_gun' ? 0.28 : 0.18;
      if (weap === 'machine_gun' && (p.billMachineBurstShots ?? 0) >= 7) {
        if (activePlayerProjectiles >= 6) {
          p.billMachineBurstShots = 0;
        } else if ((p.billMachinePauseTimer ?? 0) > 0 && billWeaponHeld && !billWeaponWasHeld) {
          p.billMachineBurstShots = 0;
        } else {
          p.billMachinePauseTimer = 0.05;
          break;
        }
      }
      p.shootAnimTimer = 0.2;

      const ax = p.aimX;
      const ay = p.aimY;
      const len = Math.hypot(ax, ay) || 1;
      const nx = ax / len;
      const ny = ay / len;

      // BillBullet.setDir() registers each shot against Bill's source OFS_ARR.
      const { x: muzzleX, y: muzzleY } = getBillMuzzleOrigin(p, nx, ny);

      if (weap === 'spread_gun') {
        const availableSlots = Math.max(0, 10 - activePlayerProjectiles);
        if (availableSlots === 0) break;
        soundManager.playSound('billSpread');
        const spreadOffsets = [0, 1, -1, -2, 2].slice(0, availableSlots);
        const spreadSpeed = 333 * rapidSpeedMultiplier;
        for (const spreadOffset of spreadOffsets) {
          let vx: number;
          let vy: number;
          const { x: originX, y: originY } = getBillMuzzleOrigin(p, nx, ny, 6 * Math.abs(spreadOffset));
          if (ny < 0 && nx === 0) {
            vx = 60 * spreadOffset;
            vy = -spreadSpeed;
          } else if (ny > 0 && nx === 0 && !p.onGround && !p.onPlatform && p.billJumped) {
            vx = 60 * spreadOffset;
            vy = spreadSpeed;
          } else if (ny > 0 && nx === 0) {
            vx = p.facing * spreadSpeed;
            vy = 60 * spreadOffset;
          } else if (ny === 0) {
            vx = nx * spreadSpeed;
            vy = 60 * spreadOffset;
          } else if (ny < 0 && nx > 0) {
            vx = spreadSpeed * 0.75 + 50 * spreadOffset;
            vy = -spreadSpeed * 0.75 + 50 * spreadOffset;
          } else if (ny < 0) {
            vx = -spreadSpeed * 0.75 - 50 * spreadOffset;
            vy = -spreadSpeed * 0.75 + 50 * spreadOffset;
          } else if (nx > 0) {
            vx = spreadSpeed * 0.75 - 50 * spreadOffset;
            vy = spreadSpeed * 0.75 + 50 * spreadOffset;
          } else {
            vx = -spreadSpeed * 0.75 + 50 * spreadOffset;
            vy = spreadSpeed * 0.75 + 50 * spreadOffset;
          }
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'bill_red',
            attackId: 'bill_spread',
            x: originX,
            y: originY,
            vx,
            vy,
            width: 6,
            height: 6,
            damage: 1.25,
            facing: dir,
            age: 0,
            maxAge: 1.0,
            bounces: 0,
            gravityScale: 0,
            properties: [],
            pierceStrength: 0,
            spreadScale: 1,
          });
        }
      } else if (weap === 'laser_gun') {
        // BillBullet.createLaser() clears existing player projectiles before spawning.
        state.projectiles = state.projectiles.filter((pr) => pr.owner !== 'player');
        soundManager.playSound('billLaser');
        const segmentSpacing = nx !== 0 && ny !== 0 ? 18 : 26;
        const appearX = muzzleX - Math.sign(nx) * 6;
        const appearY = muzzleY - Math.sign(ny) * 6;
        for (let s = 0; s < 4; s++) {
          state.projectiles.push({
            id: nextUid('prj'),
            owner: 'player',
            kind: 'bill_laser',
            attackId: 'bill_laser',
            x: muzzleX - Math.sign(nx) * segmentSpacing * s,
            y: muzzleY - Math.sign(ny) * segmentSpacing * s,
            vx: nx * 333 * rapidSpeedMultiplier,
            vy: ny * 333 * rapidSpeedMultiplier,
            width: 6,
            height: 6,
            damage: 1,
            facing: dir,
            age: 0,
            maxAge: 0.9,
            bounces: 0,
            gravityScale: 0,
            properties: ['pierce_always'],
            pierceStrength: 0,
            laserActive: s === 0,
            laserAppearX: appearX,
            laserAppearY: appearY,
          });
        }
      } else if (weap === 'flare_gun') {
        // The source cap counts the visible flare and its invisible center as a pair.
        if (activePlayerProjectiles >= 3) break;
        soundManager.playSound('billSpread');
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: 'bill_flare',
          attackId: 'bill_flare',
          x: muzzleX,
          y: muzzleY,
          vx: nx * 211.5 * rapidSpeedMultiplier,
          vy: ny * 211.5 * rapidSpeedMultiplier,
          width: 6,
          height: 6,
          damage: 2,
          facing: dir,
          age: 0,
          maxAge: 1.3,
          bounces: 0,
          gravityScale: 0,
          properties: ['pierce_armor'],
          pierceStrength: 6,
          flareCenterX: muzzleX,
          flareCenterY: muzzleY,
          flareAngle: p.facing < 0 ? -Math.PI / 2 : -1,
          flareRotationDirection: p.facing < 0 ? -1 : 1,
        });
      } else {
        const isMachineGun = weap === 'machine_gun';
        if (activePlayerProjectiles >= (isMachineGun ? 6 : 4)) break;
        soundManager.playSound(isMachineGun ? 'billMachine' : 'billShot');
        const speed = (isMachineGun ? 315 : 288) * rapidSpeedMultiplier;
        state.projectiles.push({
          id: nextUid('prj'),
          owner: 'player',
          kind: isMachineGun ? 'bill_red' : 'bill_normal',
          attackId: isMachineGun ? 'bill_machine_gun' : 'bill_normal_shot',
          x: muzzleX,
          y: muzzleY,
          vx: nx * speed,
          vy: ny * speed,
          width: 6,
          height: 6,
          damage: isMachineGun ? 1.25 : 1,
          facing: dir,
          age: 0,
          maxAge: 1.1,
          bounces: 0,
          gravityScale: 0,
          properties: [],
          pierceStrength: 0,
        });
        if (isMachineGun) p.billMachineBurstShots = (p.billMachineBurstShots ?? 0) + 1;
      }
      break;
    }

    case 'ryu': {
      performRyuSlash(state, !p.onGround && (p.upgrades.includes('UPG_jumpSlash') || p.upgrades.includes('jumpSlash')));
      break;
    }

    case 'sophia': {
      p.attackCooldown = 0.16;
      p.shootAnimTimer = 0.2;
      const aim = getSophiaCannonAim(p, input);
      const isCrusher = p.upgrades.includes('crusher');
      const isHyper = !isCrusher && p.upgrades.includes('hyper');
      soundManager.playSound('sophiaCannon');
      state.projectiles.push({
        id: nextUid('prj'),
        owner: 'player',
        kind: isCrusher ? 'sophia_crusher' : isHyper ? 'sophia_hyper' : 'sophia_bullet',
        attackId: isCrusher ? 'sophia_crusher_shot' : isHyper ? 'sophia_hyper_shot' : 'sophia_normal_shot',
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

function beginBillProjectileHitCleanup(projectile: ProjectileEntity): void {
  projectile.vx = 0;
  projectile.vy = 0;
  if (projectile.spreadScale !== undefined) projectile.spreadScale = 1;
  projectile.billHitTimer = 0.05;
}

function spawnSuperArmDebris(state: GameState, projectile: ProjectileEntity): void {
  if (projectile.superArmImpactHandled) return;
  projectile.superArmImpactHandled = true;
  projectile.visible = false;
  const velocities = [
    { x: -100, y: -600 }, { x: 100, y: -600 },
    { x: -100, y: -300 }, { x: 100, y: -300 },
  ];
  velocities.forEach((velocity, index) => {
    state.projectiles.push({
      id: nextUid('prj'), owner: 'player', kind: 'super_arm_debris',
      attackId: 'megaman_super_arm_debris',
      x: projectile.x + (index % 2 === 0 ? -8 : 8),
      y: projectile.y + (index < 2 ? -8 : 8),
      vx: velocity.x, vy: velocity.y, width: 16, height: 16,
      damage: 2.5, facing: velocity.x < 0 ? -1 : 1,
      age: 0, maxAge: Number.MAX_SAFE_INTEGER, bounces: 0, gravityScale: 4 / 3,
      properties: [], pierceStrength: 0,
    });
  });
}

export function updateProjectiles(state: GameState, dt: number, input?: InputSnapshot): void {
  const p = state.player;

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    const previousProjectileX = pr.x;
    const previousProjectileY = pr.y;
    const previousFlameBlastTileIds = pr.kind === 'flame_blast' ? pr.flameBlastHitTileIds ?? [] : [];
    if (pr.kind === 'flame_blast') pr.flameBlastHitTileIds = [];
    const isBillProjectile = pr.owner === 'player' &&
      (pr.kind === 'bill_normal' || pr.kind === 'bill_red' || pr.kind === 'bill_laser' || pr.kind === 'bill_flare');
    if (pr.billHitTimer !== undefined) {
      pr.billHitTimer = Math.max(0, pr.billHitTimer - dt);
      if (pr.billHitTimer <= 1e-9) state.projectiles.splice(i, 1);
      continue;
    }
    pr.age += dt;
    if (pr.kind === 'flame_blast' && pr.flameBlastExploded) {
      pr.flameBlastElapsed = (pr.flameBlastElapsed ?? 0) + dt;
      // The source's 15-frame burst advances on DEL_MIN_FAST (50ms) and
      // destroys itself immediately after flameBlastFlameEnd.
      if (pr.flameBlastElapsed >= 15 * 0.05) {
        state.projectiles.splice(i, 1);
        continue;
      }
    }
    let projectileDt = dt;
    if (pr.kind === 'hard_knuckle' && (pr.startupTimer ?? 0) > 0) {
      const remainingStartup = pr.startupTimer ?? 0;
      pr.startupElapsed = (pr.startupElapsed ?? 0) + dt;
      pr.startupTimer = Math.max(0, remainingStartup - dt);
      if (pr.startupTimer > 0) continue;
      projectileDt = Math.max(0, dt - remainingStartup);
      pr.vx = 0;
      pr.vy = 0;
      pr.stopHit = false;
    }
    if (pr.kind === 'pharaoh_balloon' && pr.pharaohReleasePending && p.slideTimer <= 0) {
      if (!launchPharaohBalloon(
        state, pr, pr.pharaohLaunchFacing ?? p.facing,
        pr.pharaohLaunchUp ?? false, pr.pharaohLaunchDown ?? false,
      )) {
        state.projectiles.splice(i, 1);
      }
      continue;
    }
    if (pr.kind === 'pharaoh_balloon') {
      if (pr.age < 0.25) {
        pr.visible = false;
        pr.vx = 0;
        pr.vy = 0;
      } else {
        pr.visible = true;
        const chargeAge = pr.age - 0.25;
        pr.pharaohChargeLevel = getPharaohChargeLevel(chargeAge);
        // The source starts with BIG damage, switches to MEDIUM after frame 47,
        // and returns to BIG after advancing beyond frame 50 (then jumps to frame 53).
        if (pr.pharaohChargeLevel === 1) pr.damage = 2;
        else if (pr.pharaohChargeLevel === 2) pr.damage = 4;
        if (pr.pharaohAttached) {
          const horizontalDirection = Math.sign(p.vx);
          if (horizontalDirection !== 0) {
            pr.vx = -horizontalDirection * 75;
          } else if (p.facing > 0) {
            pr.vx = pr.x < p.x ? 150 : 0;
          } else {
            pr.vx = pr.x > p.x ? -150 : 0;
          }
          const nextX = Math.max(p.x - 20, Math.min(p.x + 20, pr.x + pr.vx * dt));
          pr.x = nextX;
          pr.y = p.y - p.height - 30;
          pr.vx = 0;
        }
      }
      if (pr.visible === false && (pr.kind as string) !== 'super_arm_brick') continue;
    }
    if (pr.kind === 'bill_red' && pr.spreadScale !== undefined) {
      pr.spreadScale = Math.min(1.6, pr.spreadScale + 0.018);
    }
    const projectileScale = pr.kind === 'bill_red' ? (pr.spreadScale ?? 1) : 1;
    const hitboxWidth = (pr.hitboxWidth ?? pr.width) * projectileScale;
    const hitboxHeight = (pr.hitboxHeight ?? pr.height) * projectileScale;
    const fireDragonBallHitRect = pr.kind === 'fire_dragon_ball'
      ? getRyuFireDragonBallWorldHitRect(pr)
      : null;
    // Sophia's normal missile has no source-side age timer; it is destroyed by
    // brick collision or when it leaves the screen. Only homing missiles use
    // their dedicated two-second inactive expiry timer.
    if (!isBillProjectile && pr.kind !== 'homing_missile' && pr.kind !== 'sophia_missile' &&
      pr.kind !== 'super_arm_brick' && pr.kind !== 'super_arm_debris' &&
      pr.kind !== 'water_shield_orb' && pr.kind !== 'hard_knuckle' &&
      pr.kind !== 'metal_blade' && pr.kind !== 'screw_crusher' &&
      pr.kind !== 'magma_bazooka' && pr.kind !== 'magma_bazooka_charge' &&
      pr.kind !== 'mega_buster' && pr.kind !== 'bass_buster' &&
      pr.kind !== 'mega_charge_weak' && pr.kind !== 'mega_charge' &&
      pr.kind !== 'pharaoh_shot' && pr.kind !== 'pharaoh_balloon' && pr.age >= pr.maxAge) {
      if (pr.kind === 'morph_bomb' || pr.kind === 'link_bomb') {
        triggerBombExplosion(state, pr);
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // BillBullet keeps an invisible, linearly moving center and orbits the
    // visible flare around it. The source adds 22 directly to a radian angle.
    if (pr.kind === 'bill_flare') {
      pr.flareCenterX = (pr.flareCenterX ?? pr.x) + pr.vx * dt;
      pr.flareCenterY = (pr.flareCenterY ?? pr.y) + pr.vy * dt;
      const angle = pr.flareAngle ?? -1;
      pr.x = pr.flareCenterX + Math.cos(angle) * 32;
      pr.y = pr.flareCenterY + Math.sin(angle) * 32;
      pr.flareAngle = angle + 22 * dt * (pr.flareRotationDirection ?? 1);
    } else if (pr.kind === 'water_shield_orb') {
      pr.orbitAngle = (pr.orbitAngle ?? 0) + dt * 4 * (pr.orbitDirection ?? pr.facing);
      if (pr.visible === false && (
        (pr.orbitDirection ?? pr.facing) > 0
          ? pr.orbitAngle >= Math.PI * 2
          : pr.orbitAngle <= -Math.PI
      )) {
        pr.visible = true;
        pr.stopHit = false;
      }
      if (pr.waterShieldExpanding) {
        pr.orbitRadius = (pr.orbitRadius ?? 45) + 120 * dt;
      }
      const centerX = pr.waterShieldExpanding ? pr.waterShieldExpandX ?? p.x : p.x;
      const centerY = pr.waterShieldExpanding ? pr.waterShieldExpandY ?? (p.y - p.height / 2) : p.y - p.height / 2;
      pr.x = centerX + Math.cos(pr.orbitAngle) * (pr.orbitRadius ?? 45);
      pr.y = centerY + Math.sin(pr.orbitAngle) * (pr.orbitRadius ?? 45);
      if (pr.waterShieldExpanding && (
        pr.x + pr.width / 2 < state.cameraX ||
        pr.x - pr.width / 2 > state.cameraX + SCREEN_WIDTH ||
        pr.y + pr.height / 2 < state.cameraY ||
        pr.y - pr.height / 2 > state.cameraY + SCREEN_HEIGHT
      )) {
        state.projectiles.splice(i, 1);
        continue;
      }
    } else if (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang') {
      const isMagicBoomerang = pr.kind === 'magic_boomerang';
      const dxToLink = p.x - pr.x;
      const dyToLink = p.y - p.height / 2 - pr.y;
      const xDistance = Math.abs(dxToLink);
      const yDistance = Math.abs(dyToLink);
      const nextX = pr.x + pr.vx * dt;
      const nextY = pr.y + pr.vy * dt;
      const crossedStageBoundary =
        nextX - pr.width / 2 <= 0 ||
        nextX + pr.width / 2 >= state.worldWidth ||
        nextY - pr.height / 2 <= 0 ||
        nextY + pr.height / 2 >= state.worldHeight;
      // LinkBoomerang.checkLoc() reverses at all four stage bounds for both variants.
      if (!pr.returning && crossedStageBoundary) {
        pr.returning = true;
        pr.vx = -pr.vx;
        pr.vy = -pr.vy;
      }

      const distanceFromStart = Math.hypot(
        pr.x - (pr.boomerangStartX ?? pr.x),
        pr.y - (pr.boomerangStartY ?? pr.y),
      );

      // LinkBoomerang.checkDist(): the yellow boomerang starts exponential
      // friction after 150 world px. The blue magic variant uses its own
      // 270 px range and turns on a stage boundary or enemy contact.
      if (
        !isMagicBoomerang &&
        !pr.returning &&
        !pr.boomerangFrictionStarted &&
        distanceFromStart > (pr.boomerangTurnDistance ?? 150)
      ) {
        pr.boomerangFrictionStarted = true;
      }

      if (pr.boomerangFrictionStarted && !pr.returning) {
        const friction = Math.pow(0.000001, dt);
        pr.vx *= friction;
        pr.vy *= friction;
        if (
          (pr.vx > 0 && pr.vx < 100) ||
          (pr.vx < 0 && pr.vx > -100) ||
          (pr.vy > 0 && pr.vy < 100) ||
          (pr.vy < 0 && pr.vy > -100)
        ) {
          pr.returning = true;
          pr.vx = -pr.vx;
          pr.vy = -pr.vy;
        }
      }

      if (pr.returning) {
        const acceleration = pr.boomerangFollowAcceleration ?? (isMagicBoomerang ? 60 : 25);
        const minFrictionDistance = 30;
        const minMoveDistance = 80;
        if (xDistance > 0) pr.vx += Math.sign(dxToLink) * xDistance * acceleration * dt;
        if (yDistance > 0) pr.vy += Math.sign(dyToLink) * yDistance * acceleration * dt;
        if (xDistance <= minFrictionDistance) pr.vx *= Math.pow(0.000001, dt);
        if (yDistance <= minFrictionDistance) pr.vy *= Math.pow(0.000001, dt);
        if (Math.hypot(dxToLink, dyToLink) < minMoveDistance) {
          pr.vx += Math.sign(dxToLink) * 2500 * dt;
          pr.vy += Math.sign(dyToLink) * 2500 * dt;
        }
        const heroBounds = getHeroCollisionBounds(p);
        if (aabbOverlap(
          pr.x - pr.width / 2, pr.y - pr.height / 2, pr.width, pr.height,
          heroBounds.left, heroBounds.top,
          heroBounds.right - heroBounds.left, heroBounds.bottom - heroBounds.top
        )) {
          for (let pickupIndex = state.pickups.length - 1; pickupIndex >= 0; pickupIndex--) {
            const pickup = state.pickups[pickupIndex];
            if (pickup.boomerangCapturedBy !== pr.id) continue;
            pickup.collected = true;
            applyPickupToHero(state, pickup.kind);
            state.pickups.splice(pickupIndex, 1);
          }
          state.projectiles.splice(i, 1);
          continue;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // LinkBoomerang.movePickups(): captured pickups remain attached to its center.
      for (const pickup of state.pickups) {
        if (pickup.boomerangCapturedBy !== pr.id) continue;
        pickup.x = pr.x;
        pickup.y = pr.y + pickup.height / 2;
        pickup.vx = 0;
        pickup.vy = 0;
      }

      // LinkBoomerang.hitPickup(): only explicitly grabbable pickups are retained.
      for (const pickup of state.pickups) {
        if (pickup.collected || pickup.boomerangCapturedBy || !pickup.boomerangGrabbable) continue;
        if (aabbOverlap(
          pr.x - pr.width / 2, pr.y - pr.height / 2, pr.width, pr.height,
          pickup.x - pickup.width / 2, pickup.y - pickup.height, pickup.width, pickup.height
        )) {
          pickup.boomerangCapturedBy = pr.id;
          pickup.vx = 0;
          pickup.vy = 0;
        }
      }
    } else if (pr.kind === 'simon_cross') {
      const direction = pr.simonCrossDirection ?? pr.facing;
      const nextX = pr.x + pr.vx * projectileDt;
      const crossedTurnPoint = direction > 0
        ? nextX > (pr.simonCrossTurnX ?? Number.POSITIVE_INFINITY)
        : nextX < (pr.simonCrossTurnX ?? Number.NEGATIVE_INFINITY);
      const crossedBoundary = direction > 0
        ? nextX + pr.width / 2 >= state.worldWidth
        : nextX - pr.width / 2 <= 0;

      // Source updateObj() moves first, then starts acceleration after 220 px.
      pr.x = nextX;
      if (pr.simonCrossAccelerationStarted) {
        pr.vx -= direction * 700 * projectileDt;
        if (direction * pr.vx < 0) {
          pr.returning = true;
          pr.facing = direction === 1 ? -1 : 1;
        }
      } else if (crossedTurnPoint) {
        pr.simonCrossAccelerationStarted = true;
      }

      // Source checkLoc() forces a reverse at either horizontal stage edge.
      if (!pr.returning && crossedBoundary) {
        pr.vx = -direction * 200;
        pr.returning = true;
        pr.facing = direction === 1 ? -1 : 1;
      }
      if (pr.returning) {
        const hero = getHeroCollisionBounds(p);
        if (aabbOverlap(
          pr.x - pr.width / 2, pr.y - pr.height / 2, pr.width, pr.height,
          hero.left, hero.top, hero.right - hero.left, hero.bottom - hero.top,
        )) {
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    } else if (pr.kind === 'windmill_shuriken') {
      const dx = p.x - pr.x;
      const distance = Math.abs(dx);
      const onRightSide = dx < 0;
      if (onRightSide !== (pr.ryuWindmillOnRightSide ?? false)) {
        pr.ryuWindmillOnRightSide = onRightSide;
        pr.ryuWindmillReverse = false;
      }
      let acceleration = onRightSide ? 2300 : -2300;
      if (distance >= 50) pr.ryuWindmillReverse = true;
      if (pr.ryuWindmillReverse) acceleration = -acceleration;
      pr.vx = Math.max(-800, Math.min(800, pr.vx + acceleration * dt));
      const ryuMidY = p.y - p.height / 2;
      pr.vy = ryuMidY > pr.y ? 85 : ryuMidY < pr.y ? -85 : 0;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // RyuProjectile enables character contact after its 300ms grace timer.
      if (pr.age >= 0.3) {
        const hero = getHeroCollisionBounds(p);
        const windmillHitRect = getRyuWindmillWorldHitRect(pr);
        const heroHitRect = {
          left: hero.left, top: hero.top, right: hero.right, bottom: hero.bottom,
        };
        const hitsRyu = windmillHitRect
          ? worldHitRectsOverlap(windmillHitRect, heroHitRect)
          : aabbOverlap(
              pr.x - pr.width / 2, pr.y - pr.height / 2, pr.width, pr.height,
              hero.left, hero.top, hero.right - hero.left, hero.bottom - hero.top,
            );
        if (hitsRyu) {
          state.projectiles.splice(i, 1);
          continue;
        }
      }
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
      let target = state.enemies.find(enemy => enemy.id === pr.targetEnemyId &&
        isSophiaHomingTargetEligible(state, enemy));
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
        // SophiaBullet.setDir() fixes scaleX=1 for homing missiles; only
        // rotation follows the target, never mirror the sprite with its velocity.
        pr.rotationDeg = Math.atan2(dy, dx) * 180 / Math.PI;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
      } else {
        pr.targetEnemyId = undefined;
        pr.inactiveTimer = (pr.inactiveTimer ?? 0) + dt;
        // SophiaBullet.deactivateMissile() disables off-screen updates, not
        // on-screen movement. AnimatedObject.updateObj()/LevObj.updateLoc()
        // continue integrating the retained velocity until the 2s timer expires.
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.inactiveTimer >= 2) {
          spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    } else {
      const movementDt = pr.kind === 'hard_knuckle' ? projectileDt : dt;
      if (pr.kind === 'hard_knuckle') {
        pr.vx = Math.max(-350, Math.min(350, pr.vx + pr.facing * 450 * movementDt));
        pr.vy = input?.up ? -50 : input?.down ? 50 : 0;
      }
      if (pr.gravityScale > 0) {
        pr.vy += 1200 * pr.gravityScale * dt;
      }
      // BrickPiece.as caps Super Arm debris passive fall speed at 700 px/s.
      if (pr.kind === 'super_arm_debris') pr.vy = Math.min(700, pr.vy);
      if (pr.kind === 'simon_axe') pr.vy = Math.min(900, pr.vy);
      pr.x += pr.vx * movementDt;
      pr.y += pr.vy * movementDt;
    }

    // Active homing missiles set destroyOffScreen=false in SophiaBullet; they
    // remain simulated outside the viewport while they still have a target.
    const trackingHomingMissile = pr.kind === 'homing_missile' && pr.targetEnemyId !== undefined;
    // Projectile's constructor defaults destroyOffScreen=true; these Mega Man weapons have no age timeout.
    const megaManOffScreen = (
      pr.kind === 'hard_knuckle' || pr.kind === 'metal_blade' || pr.kind === 'screw_crusher' ||
      pr.kind === 'magma_bazooka' || pr.kind === 'magma_bazooka_charge' ||
      pr.kind === 'mega_buster' || pr.kind === 'bass_buster' ||
      pr.kind === 'mega_charge_weak' || pr.kind === 'mega_charge' || pr.kind === 'pharaoh_shot'
    ) && (
      pr.x + pr.width / 2 < state.cameraX ||
      pr.x - pr.width / 2 > state.cameraX + SCREEN_WIDTH ||
      pr.y + pr.height / 2 < state.cameraY ||
      pr.y - pr.height / 2 > state.cameraY + SCREEN_HEIGHT
    );
    const superArmOffScreen =
      (pr.kind === 'super_arm_brick' || pr.kind === 'super_arm_debris') &&
      (pr.x + pr.width / 2 < state.cameraX ||
        pr.x - pr.width / 2 > state.cameraX + SCREEN_WIDTH ||
        pr.y + pr.height / 2 < state.cameraY ||
        pr.y - pr.height / 2 > state.cameraY + SCREEN_HEIGHT);
    const billOffScreen = isBillProjectile && (
      pr.x + pr.width / 2 < state.cameraX ||
      pr.x - pr.width / 2 > state.cameraX + SCREEN_WIDTH ||
      pr.y + pr.height / 2 < state.cameraY ||
      pr.y - pr.height / 2 > state.cameraY + SCREEN_HEIGHT
    );
    if (billOffScreen || superArmOffScreen || megaManOffScreen || (!isBillProjectile && !trackingHomingMissile &&
      pr.kind !== 'super_arm_brick' && pr.kind !== 'super_arm_debris' &&
      pr.kind !== 'windmill_shuriken' &&
      (pr.x < state.cameraX - 80 || pr.x > state.cameraX + 620 || pr.y > state.worldHeight + 60))) {
      state.projectiles.splice(i, 1);
      continue;
    }

    // BillBullet.updateObj() reveals each trailing laser segment only after it
    // reaches the leader's original position minus LASER_APPEAR_OFS (6 px).
    // Inactive segments still move, but cannot render or collide before then.
    if (pr.kind === 'bill_laser' && pr.laserActive === false) {
      const reachedX = pr.vx === 0 || (pr.vx > 0 ? pr.x >= (pr.laserAppearX ?? pr.x) : pr.x <= (pr.laserAppearX ?? pr.x));
      const reachedY = pr.vy === 0 || (pr.vy > 0 ? pr.y >= (pr.laserAppearY ?? pr.y) : pr.y <= (pr.laserAppearY ?? pr.y));
      if (reachedX && reachedY) pr.laserActive = true;
      else continue;
    }

    // Source HRect may be offset from the MovieClip origin; keep visual and hit geometry separate.
    const hitboxCenterX = pr.x + (pr.hitboxOffsetX ?? 0);
    const hitboxCenterY = pr.y + (pr.hitboxOffsetY ?? 0);

    // Full AABB Tile Collision
    const isPassThrough =
      pr.properties.includes('pierce_always') ||
      pr.kind === 'simon_axe' ||
      pr.kind === 'player_hammer' ||
      pr.kind === 'water_shield_orb' ||
      pr.kind === 'bowser_fire' ||
      pr.kind === 'enemy_hammer';

    if (pr.kind === 'sophia_missile') {
      // SH_MISSILE inherits Projectile's HT_BRICK registration, but unlike
      // non-missile SophiaBullet variants it does not register HT_GROUND_NON_BRICK.
      // Homing missiles remove HT_BRICK too, so neither missile collides with
      // ordinary solid terrain; only the triple missile interacts with blocks.
      const boxLeft = hitboxCenterX - pr.width / 2;
      const boxTop = hitboxCenterY - pr.height / 2;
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
      // Original SophiaBullet registers HT_BRICK and HT_GROUND_NON_BRICK.
      const boxLeft = hitboxCenterX - pr.width / 2;
      const boxTop = hitboxCenterY - pr.height / 2;
      const tileHits = findOverlappingSolidTiles(state, boxLeft, boxTop, pr.width, pr.height);
      const blockHits = findOverlappingBlockTiles(state, boxLeft, boxTop, pr.width, pr.height);
      if (blockHits.length > 0) {
        // Sophia's standard cannon projectile keeps one kind; its damage
        // field encodes Normal / Hyper / Crusher as 1 / 2 / 3.
        const blockDamage = pr.damage * 100;
        for (const hit of blockHits) hitBlockWithProjectile(state, hit.col, hit.row, blockDamage);
        spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
        state.projectiles.splice(i, 1);
        continue;
      }
      const hitTerrain = tileHits.some(hit => {
        const tile = state.tiles[hit.row]?.[hit.col];
        return shouldFlameBlastExplodeOnGround(tile);
      });
      if (hitTerrain) {
        spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
        state.projectiles.splice(i, 1);
        continue;
      }
    } else if (pr.kind === 'fire_dragon_ball') {
      // RyuProjectile.hitGround() only processes contacts when PR_PASSTHROUGH_ALWAYS
      // is present. Fire Dragon Ball has PR_PASSTHROUGH_DEFEAT, so it passes through
      // Brick/ItemBlock and ordinary terrain without invoking a ground hit handler.
    } else if (pr.kind === 'windmill_shuriken') {
      // RyuProjectile.hitGround() still damages IAttackable blocks with
      // PR_PASSTHROUGH_ALWAYS; its C_HIT_DCT/L_HIT_DCT prevents per-frame repeats.
      const boxLeft = hitboxCenterX - hitboxWidth / 2;
      const boxTop = hitboxCenterY - hitboxHeight / 2;
      const previousTileHits = pr.ryuWindmillHitTileIds ?? [];
      const blockHits = findOverlappingBlockTiles(state, boxLeft, boxTop, hitboxWidth, hitboxHeight);
      pr.ryuWindmillHitTileIds = blockHits.map(hit => `${hit.col}:${hit.row}`);
      for (const hit of blockHits) {
        if (!previousTileHits.includes(`${hit.col}:${hit.row}`)) {
          hitBlockWithProjectile(state, hit.col, hit.row, pr.damage * 100);
        }
      }
    } else if (isBillProjectile) {
      // BillBullet carries PR_PASSTHROUGH_ALWAYS. Brick.hitProj() rejects it,
      // so Bill shots pass through bricks and item blocks without interacting.
    } else if (pr.kind !== 'homing_missile' && !isPassThrough) {
      const boxLeft = hitboxCenterX - hitboxWidth / 2;
      const boxTop = hitboxCenterY - hitboxHeight / 2;
      const ignoresBricks = pr.kind === 'mario_fireball' || pr.kind === 'holy_water';
      const solidHits = findOverlappingSolidTiles(state, boxLeft, boxTop, hitboxWidth, hitboxHeight)
        .filter(hit => {
          if (!ignoresBricks) return true;
          const tile = state.tiles[hit.row]?.[hit.col];
          return tile?.kind !== 'brick' && tile?.kind !== 'qblock';
        });
      const blockHits = ignoresBricks
        ? []
        : findOverlappingBlockTiles(state, boxLeft, boxTop, hitboxWidth, hitboxHeight);
      const tileHits = [...solidHits, ...blockHits.filter(block =>
        !solidHits.some(solid => solid.col === block.col && solid.row === block.row)
      )];
      if (tileHits.length > 0) {
        if (pr.kind === 'metal_blade') {
          if (!pr.metalBladeStopHit) {
            const blockHit = tileHits.find(hit => {
              const tile = state.tiles[hit.row]?.[hit.col];
              return tile?.kind === 'brick' || tile?.kind === 'qblock';
            });
            if (blockHit) {
              hitBlockWithProjectile(state, blockHit.col, blockHit.row, pr.damage * 100);
              const deflection = resolveMetalBladeContact(pr.vx, pr.x, blockHit.col * TILE_SIZE + TILE_SIZE / 2);
              pr.vx = deflection.vx;
              pr.vy = deflection.vy;
              pr.metalBladeStopHit = deflection.stopHit;
            }
          }
        } else if (pr.kind === 'screw_crusher') {
          if (!pr.screwCrusherStopHit) {
            const blockHit = tileHits.find(hit => {
              const tile = state.tiles[hit.row]?.[hit.col];
              return tile?.kind === 'brick' || tile?.kind === 'qblock';
            });
            if (blockHit) {
              hitBlockWithProjectile(state, blockHit.col, blockHit.row, pr.damage * 100);
            }
            // The original Projectile ground handler deflects Screw Crusher on
            // solid terrain as well as on Brick/ItemBlock contacts.
            const deflection = resolveScrewCrusherEnemyContact(pr.vx);
            pr.vx = deflection.vx;
            pr.vy = deflection.vy;
            pr.screwCrusherStopHit = deflection.stopHit;
          }
        } else if (pr.kind === 'flame_blast') {
          const currentFlameBlastBlockIds = tileHits
            .filter(hit => {
              const tile = state.tiles[hit.row]?.[hit.col];
              return tile?.kind === 'brick' || tile?.kind === 'qblock';
            })
            .map(hit => `${hit.col}:${hit.row}`);
          pr.flameBlastHitTileIds = currentFlameBlastBlockIds;
          if (!pr.flameBlastExploded) {
            const impact = tileHits.find(hit => shouldFlameBlastExplodeOnGround(state.tiles[hit.row]?.[hit.col]));
            if (impact) {
              const tile = state.tiles[impact.row]?.[impact.col];
              if (tile?.kind === 'brick' || tile?.kind === 'qblock') hitBlockWithProjectile(state, impact.col, impact.row, pr.damage * 100);
              const contact = resolveFlameBlastGroundContact({
                currentX: hitboxCenterX, currentY: hitboxCenterY,
                previousX: previousProjectileX + (pr.hitboxOffsetX ?? 0), previousY: previousProjectileY + (pr.hitboxOffsetY ?? 0),
                width: hitboxWidth, height: hitboxHeight,
                tileLeft: impact.col * TILE_SIZE, tileTop: impact.row * TILE_SIZE, tileSize: TILE_SIZE,
              });
              pr.flameBlastExploded = true; pr.flameBlastElapsed = 0; pr.flameBlastHitIds = [];
              pr.vx = 0; pr.vy = 0; pr.gravityScale = 0;
              pr.x = contact.x - (pr.hitboxOffsetX ?? 0); pr.y = contact.y - (pr.hitboxOffsetY ?? 0);
              pr.rotationDeg = contact.rotationDeg; pr.damage = 3.5;
              continue;
            }
            const ordinaryBrick = tileHits.find(hit => {
              const tile = state.tiles[hit.row]?.[hit.col];
              const tileId = `${hit.col}:${hit.row}`;
              return (tile?.kind === 'brick' || tile?.kind === 'qblock') &&
                shouldFlameBlastHitBlock(previousFlameBlastTileIds, tileId);
            });
            if (ordinaryBrick) {
              hitBlockWithProjectile(state, ordinaryBrick.col, ordinaryBrick.row, pr.damage * 100);
              pr.vx = -pr.vx;
            }
            continue;
          }
          // The source burst no longer collides with terrain.
        } else if (pr.kind === 'super_arm_brick') {
          spawnSuperArmDebris(state, pr);
          state.projectiles.splice(i, 1);
          continue;
        } else if (pr.kind === 'super_arm_debris') {
          // BrickPiece.as is a player projectile targeting enemies and Bricks,
          // not ordinary terrain. Only Brick/ItemBlock contacts consume a piece.
          const blockHit = tileHits.find(hit => {
            const tile = state.tiles[hit.row]?.[hit.col];
            return tile?.kind === 'brick' || tile?.kind === 'qblock';
          });
          if (blockHit) {
            hitBlockWithProjectile(state, blockHit.col, blockHit.row, pr.damage * 100);
            state.projectiles.splice(i, 1);
            continue;
          }
        } else {
        const bottomRow = Math.floor((hitboxCenterY + hitboxHeight / 2 - 0.01) / TILE_SIZE);
        const prevX = hitboxCenterX - pr.vx * dt;
        const prevBottom = hitboxCenterY - pr.vy * dt + hitboxHeight / 2;
        const currentRight = hitboxCenterX + hitboxWidth / 2;
        const currentLeft = hitboxCenterX - hitboxWidth / 2;
        const verticalPenetration = hitboxCenterY + hitboxHeight / 2 - bottomRow * TILE_SIZE;
        const sideImpactBeforeFloor = tileHits.some((hit) => {
          if (hit.row !== bottomRow) return false;
          const tileLeft = hit.col * TILE_SIZE;
          const tileRight = tileLeft + TILE_SIZE;
          const previousRight = prevX + hitboxWidth / 2;
          const previousLeft = prevX - hitboxWidth / 2;
          const enteredFromLeft = previousRight <= tileLeft && currentRight > tileLeft;
          const enteredFromRight = previousLeft >= tileRight && currentLeft < tileRight;
          const horizontalPenetration = enteredFromLeft
            ? currentRight - tileLeft
            : enteredFromRight
              ? tileRight - currentLeft
              : Number.POSITIVE_INFINITY;
          // HitTester.calcAxis() chooses the shallower penetration axis for a
          // moving MarioFireBall; a shallower horizontal overlap is a side hit.
          return verticalPenetration > horizontalPenetration;
        });
        const hitFloorFromAbove =
          pr.vy > 0 &&
          prevBottom <= bottomRow * TILE_SIZE + 6 &&
          tileHits.some((h) => h.row === bottomRow) &&
          !sideImpactBeforeFloor;
        const hitNonFloor = tileHits.some((h) => h.row < bottomRow);

        if (pr.kind === 'mario_fireball' && pr.bounces > 0 && hitFloorFromAbove && !hitNonFloor) {
          pr.y = bottomRow * TILE_SIZE - hitboxHeight / 2 - 0.5 - (pr.hitboxOffsetY ?? 0);
          pr.vy = -310;
          pr.bounces -= 1;
        } else if (pr.kind === 'holy_water') {
          pr.attackId = 'simon_holy_water_flame';
          pr.vx = 0;
          pr.vy = 0;
          pr.gravityScale = 0;
          pr.y = tileHits[0].row * TILE_SIZE - hitboxHeight / 2 - (pr.hitboxOffsetY ?? 0);
        } else if (pr.kind === 'morph_bomb' || pr.kind === 'link_bomb') {
          pr.vx = 0;
          pr.vy = 0;
          pr.y = tileHits[0].row * TILE_SIZE - hitboxHeight / 2;
        } else {
          // Player projectiles hit bricks and item blocks in the original game.
          // Mario fireballs are the explicit exception (Projectile.doesntHitBricks).
          if (pr.owner === 'player' && pr.kind !== 'mario_fireball') {
            for (const hit of tileHits) {
              const tile = state.tiles[hit.row]?.[hit.col];
              if (tile?.kind === 'brick' || tile?.kind === 'qblock') {
                // ProjectileEntity.damage is expressed in 100-point units;
                // Brick.takeDamage() uses the original DamageValue scale.
                hitBlockWithProjectile(state, hit.col, hit.row, pr.damage * 100);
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
    }

    // Player projectile vs Enemy
    if (pr.owner === 'player') {
      if (pr.visible === false && (pr.kind as string) !== 'super_arm_brick') continue;
      if (pr.pharaohDetached) continue;
      let consumed = false;
      const isRyuWindmill = pr.kind === 'windmill_shuriken';
      const isFlameBlast = pr.kind === 'flame_blast';
      const previousWindmillHitIds = isRyuWindmill ? pr.hitIds ?? [] : [];
      const previousFlameBlastHitIds = isFlameBlast ? pr.flameBlastHitIds ?? [] : [];
      const currentFlameBlastHitIds: string[] = [];
      const currentWindmillHitIds: string[] = [];
      const windmillHitRect = isRyuWindmill ? getRyuWindmillWorldHitRect(pr) : null;
      for (const en of state.enemies) {
        if (pr.kind === 'hard_knuckle' && pr.stopHit) continue;
        if (
          (pr.kind === 'mega_buster' || pr.kind === 'bass_buster' || pr.kind === 'pharaoh_shot') &&
          pr.stopHit
        ) break;
        if (pr.kind === 'water_shield_orb' && pr.stopHit) continue;
        if (pr.kind === 'pharaoh_balloon' && pr.pharaohStopHit) break;
        if ((pr.kind === 'screw_crusher' && pr.screwCrusherStopHit) ||
            (pr.kind === 'metal_blade' && pr.metalBladeStopHit)) break;
        if (en.state === 'dead' || en.state === 'squished') continue;
        if (!isRyuWindmill && !isFlameBlast && pr.hitIds?.includes(en.id)) continue;

        const enemySpriteHitRects = isRyuWindmill ? getEnemySpriteHitRects(en) : null;
        const hasSourceWindmillHitboxes = Boolean(
          windmillHitRect &&
          enemySpriteHitRects &&
          (enemySpriteHitRects.primary || enemySpriteHitRects.secondary),
        );
        const primaryRectHit = Boolean(
          hasSourceWindmillHitboxes &&
          windmillHitRect &&
          enemySpriteHitRects?.primary &&
          worldHitRectsOverlap(windmillHitRect, enemySpriteHitRects.primary),
        );
        const secondaryRectHit = Boolean(
          hasSourceWindmillHitboxes &&
          windmillHitRect &&
          enemySpriteHitRects?.secondary &&
          worldHitRectsOverlap(windmillHitRect, enemySpriteHitRects.secondary),
        );
        const overlapsEnemy = hasSourceWindmillHitboxes
          ? primaryRectHit || secondaryRectHit
          : fireDragonBallHitRect
            ? worldHitRectsOverlap(fireDragonBallHitRect, {
                left: en.x - en.width / 2,
                top: en.y - en.height,
                right: en.x + en.width / 2,
                bottom: en.y,
              })
            : aabbOverlap(
                hitboxCenterX - hitboxWidth / 2,
                hitboxCenterY - hitboxHeight / 2,
                hitboxWidth,
                hitboxHeight,
                en.x - en.width / 2,
                en.y - en.height,
                en.width,
                en.height,
              );

        if (isRyuWindmill && overlapsEnemy) currentWindmillHitIds.push(en.id);
        if (isFlameBlast && overlapsEnemy && !currentFlameBlastHitIds.includes(en.id)) currentFlameBlastHitIds.push(en.id);
        if (!overlapsEnemy) continue;
        if (isFlameBlast && previousFlameBlastHitIds.includes(en.id)) continue;

        if (isRyuWindmill) {
          if (!shouldRyuWindmillDamageEnemy(
            previousWindmillHitIds.includes(en.id),
            Boolean(enemySpriteHitRects?.secondary),
            en.ryuHitDelayTimer ?? 0,
          )) continue;
          if (enemySpriteHitRects?.secondary) en.ryuHitDelayTimer = 0.25;
        } else if (!isFlameBlast) {
          if (!pr.hitIds) pr.hitIds = [];
          pr.hitIds.push(en.id);
        }
        if (pr.kind === 'boomerang' || pr.kind === 'magic_boomerang') {
          // LinkBoomerang carries PR_STOP_AGG with StatFxStop(null, 3000, false).
          // Enemy.as and Bowser.as both accept PR_STOP_PAS; the hit itself does not damage.
          en.stoppedTimer = Math.max(en.stoppedTimer ?? 0, 3);
          // LinkBoomerang.hitEnemy() calls changeDir(): reverse once, no ordinary damage.
          if (!pr.returning) {
            pr.returning = true;
            pr.vx = -pr.vx;
            pr.vy = -pr.vy;
          }
        } else if (pr.kind === 'sophia_missile' || pr.kind === 'homing_missile') {
          // Standard Sophia missiles carry strength 10; homing missiles retain base strength 0.
          const pierceStrength = state.activeCheats?.allWeaponsPierce ? 99 : pr.pierceStrength ?? 0;
          if ((en.pierceResistance ?? (en.armored ? 5 : 0)) > pierceStrength) {
            spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
          } else {
            damageEnemy(state, en, pr.damage, [], pr.x, 'sophia', pierceStrength, pr.attackId);
          }
          consumed = true;
          break;
        } else if (pr.kind === 'sophia_bullet' || pr.kind === 'sophia_hyper' || pr.kind === 'sophia_crusher') {
          damageEnemy(state, en, pr.damage, pr.properties, pr.x, 'sophia', pr.pierceStrength ?? 0, pr.attackId);
          spawnSophiaExplosion(state, 'bullet', pr.x, pr.y);
          consumed = true;
          break;
        } else if (isBillProjectile) {
          damageEnemy(state, en, pr.damage, pr.properties, pr.x, 'other', pr.pierceStrength ?? 0, pr.attackId);
        } else {
          damageEnemy(
            state, en, pr.damage, pr.properties, pr.x, 'other', pr.pierceStrength ?? 0,
            pr.attackId, pr.freezeDuration,
          );
        }
        if (isBillProjectile) {
          beginBillProjectileHitCleanup(pr);
          break;
        }
        if (
          (pr.kind === 'mega_buster' || pr.kind === 'bass_buster' || pr.kind === 'pharaoh_shot') &&
          shouldMegaManProjectileDeflect(
            en.pierceResistance, en.armored, pr.pierceStrength ?? 0, Boolean(state.activeCheats?.allWeaponsPierce),
          )
        ) {
          // MegaManProjectile.attackObjNonPiercing() reverses these shots and suppresses further hits.
          pr.vx = -pr.vx;
          if (pr.vx === 0) pr.vx = pr.x < en.x ? -450 : 450;
          pr.vy = -350;
          pr.stopHit = true;
          break;
        }
        if (pr.kind === 'hard_knuckle' && shouldMegaManProjectileDeflect(
          en.pierceResistance, en.armored, pr.pierceStrength ?? 0, Boolean(state.activeCheats?.allWeaponsPierce),
        )) {
          // MegaManProjectile.attackObjNonPiercing() does not destroy or reverse Hard Knuckle.
          // HIT_OBJS_DCT prevents repeat contact with this resistant target while it keeps flying.
          break;
        }
        if (pr.kind === 'metal_blade' && shouldMegaManProjectileDeflect(
          en.pierceResistance, en.armored, pr.pierceStrength ?? 0, Boolean(state.activeCheats?.allWeaponsPierce),
        )) {
          const deflection = resolveMetalBladeContact(pr.vx, pr.x, en.x);
          pr.vx = deflection.vx;
          pr.vy = deflection.vy;
          pr.metalBladeStopHit = deflection.stopHit;
          break;
        }
        if (isFlameBlast) {
          if (!pr.flameBlastExploded) pr.vx = -pr.vx;
          continue;
        }
        if (pr.kind === 'screw_crusher') {
          const resistsPiercing = shouldMegaManProjectileDeflect(
            en.pierceResistance, en.armored, pr.pierceStrength ?? 0, Boolean(state.activeCheats?.allWeaponsPierce),
          );
          if (resistsPiercing) {
            const deflection = resolveScrewCrusherEnemyContact(pr.vx);
            pr.vx = deflection.vx;
            pr.vy = deflection.vy;
            pr.screwCrusherStopHit = deflection.stopHit;
            break;
          }
          consumed = true;
          break;
        }
        if (pr.kind === 'super_arm_brick') {
          spawnSuperArmDebris(state, pr);
          // Super Arm's source PR_PIERCE_AGG has strength 0: susceptible
          // enemies consume the carrier; resistant enemies let it continue.
          if (!shouldMegaManProjectileDeflect(
            en.pierceResistance, en.armored, pr.pierceStrength ?? 0,
            Boolean(state.activeCheats?.allWeaponsPierce),
          )) {
            consumed = true;
          }
          break;
        }
        if (pr.kind === 'fire_dragon_ball' || pr.kind === 'fire_wheel') {
          // Both Ryu fire projectiles carry PR_PASSTHROUGH_DEFEAT.
          if (en.hp <= 0) continue;
          spawnFireballPop(state, pr.x, pr.y);
          consumed = true;
          break;
        }
        if (pr.kind === 'pharaoh_balloon' && shouldMegaManProjectileDeflect(
          en.pierceResistance, en.armored, pr.pierceStrength ?? 0, Boolean(state.activeCheats?.allWeaponsPierce),
        )) {
          const deflection = resolvePharaohBalloonEnemyContact(pr.x, en.x);
          pr.pharaohAttached = false;
          pr.pharaohDetached = true;
          pr.pharaohStopHit = deflection.stopHit;
          pr.vx = deflection.vx;
          pr.vy = deflection.vy;
          break;
        }
        if ((pr.kind === 'magma_bazooka_charge' ||
            (pr.kind === 'pharaoh_shot' && pr.pharaohChargeLevel === 2)) && en.hp <= 0) continue;
        // MegaManProjectile.PR_PASSTHROUGH_DEFEAT survives only a lethal enemy hit.
        if (pr.properties.includes('pierce_on_defeat') && en.hp <= 0) continue;
        if (!pr.properties.includes('pierce_always') && !state.activeCheats?.allWeaponsPierce && pr.kind !== 'holy_water') {
          if (pr.properties.includes('explosive')) {
            triggerBombExplosion(state, pr);
          } else {
            spawnFireballPop(state, pr.x, pr.y);
          }
          consumed = true;
          break;
        }
      }
      if (isRyuWindmill) pr.hitIds = currentWindmillHitIds;
      if (isFlameBlast) pr.flameBlastHitIds = currentFlameBlastHitIds;
      if (consumed) {
        state.projectiles.splice(i, 1);
        continue;
      }
    } else {
      // Enemy projectile vs Player (Check Proto Man shield deflection!)
      if (
        !p.dead &&
        aabbOverlap(
          hitboxCenterX - pr.width / 2,
          hitboxCenterY - pr.height / 2,
          pr.width,
          pr.height,
          getHeroCollisionBounds(p).left,
          getHeroCollisionBounds(p).top,
          getHeroCollisionBounds(p).right - getHeroCollisionBounds(p).left,
          getHeroCollisionBounds(p).bottom - getHeroCollisionBounds(p).top
        )
      ) {
        const isProtoMan = p.type === 'megaman' && CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan;
        const facingSource = (pr.x < p.x && p.facing === -1) || (pr.x > p.x && p.facing === 1);
        if (
          pr.properties.includes('deflectable') &&
          ((isProtoMan && facingSource && p.shootAnimTimer <= 0) ||
            (p.type === 'link' && facingSource && p.attackTimer <= 0))
        ) {
          pr.vx = -pr.vx;
          pr.vy = -120;
          pr.owner = 'player';
          soundManager.playSound('bump');
        } else {
          damagePlayer(state, pr.x);
          state.projectiles.splice(i, 1);
        }
      }
    }
  }
}

function triggerBombExplosion(state: GameState, pr: ProjectileEntity): void {
  spawnExplosion(state, pr.x, pr.y, '#F97316');
  soundManager.playSound('bomb');
  // Link's bomb and Samus's morph-ball bomb damage enemies, not bricks.
  // The original LinkProjectile explicitly ignores bricks, including during
  // its explosion; SamusBomb only registers character/enemy hit targets.
  const radius = 56;
  for (const en of state.enemies) {
    if (en.state === 'dead') continue;
    if (Math.hypot(en.x - pr.x, en.y - en.height / 2 - pr.y) < radius) {
      damageEnemy(state, en, pr.damage, ['explosive'], pr.x, 'other', pr.pierceStrength ?? 0, pr.attackId);
    }
  }
}

function fullyPowerupPlayer(state: GameState): void {
  const p = state.player;
  const classicUpgrades = Boolean(
    state.settingsSnapshot?.classicUpgrades || state.settingsSnapshot?.powerupMode === 'classic'
  );
  p.powerTier = p.type === 'sophia' && !classicUpgrades ? 1 : 2;
  p.hp = p.maxHp;
  p.height = CHAR_META[p.type].tallHeight;
  p.ammo = p.maxAmmo;
  if (p.type === 'megaman' || p.type === 'bass') {
    for (const key of Object.keys(p.megaManWeaponEnergy) as Array<keyof typeof p.megaManWeaponEnergy>) {
      p.megaManWeaponEnergy[key] = p.megaManWeaponEnergyMax;
    }
    p.megaManEnergyRefillWeapon = undefined;
    p.megaManEnergyRefillTicksRemaining = 0;
    p.megaManEnergyRefillTimer = 0;
    p.megaManEnergyPickupQueue = [];
  }
  if (p.type === 'link') {
    p.linkBombAmmo = p.linkBombAmmoMax;
    p.linkArrowAmmo = p.linkArrowAmmoMax;
  } else if (p.type === 'samus') {
    p.samusMissileAmmo = p.samusMissileAmmoMax;
  } else if (p.type === 'simon') {
    p.simonHearts = p.simonHeartsMax;
  } else if (p.type === 'ryu') {
    p.ryuNinjitsuAmmo = p.ryuNinjitsuAmmoMax;
  }

  switch (p.type) {
    case 'mario':
    case 'luigi':
      p.subWeapon = 'fire_flower';
      unlockWeapon(p, 'fire_flower');
      break;
    case 'bill':
      addUpgrade(p, 'spread_gun');
      unlockWeapon(p, 'spread_gun');
      unlockWeapon(p, 'laser_gun');
      p.subWeapon = 'spread_gun';
      break;
    case 'samus':
      addUpgrade(p, 'morphBall');
      addUpgrade(p, 'bomb');
      addSamusBeamUpgrade(p, state.settingsSnapshot?.powerupMode === 'classic' && state.settingsSnapshot.samusWeapon === 'ice_beam' ? 'iceBeam' : 'waveBeam');
      addUpgrade(p, 'screwAttack');
      unlockWeapon(p, 'missile');
      p.subWeapon = 'missile';
      break;
    case 'link':
      addUpgrade(p, 'magicShield');
      addUpgrade(p, 'magicSword');
      unlockWeapon(p, 'magic_boomerang');
      unlockWeapon(p, 'bow');
      unlockWeapon(p, 'bomb');
      p.subWeapon = 'magic_boomerang';
      break;
    case 'simon':
      addUpgrade(p, 'whipLevel3');
      unlockWeapon(p, 'cross');
      unlockWeapon(p, 'axe');
      unlockWeapon(p, 'holy_water');
      unlockWeapon(p, 'stopwatch');
      p.subWeapon = 'cross';
      break;
    case 'megaman':
    case 'bass':
      addUpgrade(p, 'pharaoh_shot');
      addUpgrade(p, 'water_shield');
      addUpgrade(p, 'screw_crusher');
      addUpgrade(p, 'rush_coil');
      unlockWeapon(p, 'pharaoh_shot');
      unlockWeapon(p, 'water_shield');
      unlockWeapon(p, 'screw_crusher');
      unlockWeapon(p, 'rush_coil');
      p.subWeapon = 'pharaoh_shot';
      break;
    case 'ryu':
      addUpgrade(p, 'jumpSlash');
      unlockWeapon(p, 'fire_wheel');
      unlockWeapon(p, 'windmill_shuriken');
      p.subWeapon = 'fire_wheel';
      break;
    case 'sophia': {
      addUpgrade(p, 'hyper');
      addUpgrade(p, 'UPG_hover');
      addUpgrade(p, 'crusher');
      addUpgrade(p, 'UPG_wallClimb');
      addUpgrade(p, 'UPG_ceilingClimb');
      p.hoverFuel = p.maxHoverFuel;
      p.sophiaMissileAmmo = 60;
      p.sophiaHomingMissileAmmo = 20;
      if (classicUpgrades) {
        const weapon = state.settingsSnapshot?.sophiaWeapon === 'homing_missile'
          ? 'homing_missile'
          : 'sophia_missile';
        unlockWeapon(p, weapon);
        p.subWeapon = weapon;
      }
      break;
    }
  }

  soundManager.playSound('powerup');
  spawnScoreEffect(state, p.x, p.y - p.height, 1000);
}

export function applyPickupToHero(state: GameState, kind: string, showAnimation = true): void {
  const p = state.player;
  const classicPowerupMode = state.settingsSnapshot?.powerupMode === 'classic';
  const classicSophiaUpgrades = Boolean(state.settingsSnapshot?.classicUpgrades || classicPowerupMode);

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
      soundManager.playSound('1up');
      spawnScoreEffect(state, p.x, p.y - p.height, 0, '1UP');
      break;
    }
    case 'poisonMushroom': {
      damagePlayer(state, p.x);
      break;
    }
    case 'star': {
      p.starTimer = 10.5;
      soundManager.playSound('powerup');
      soundManager.setBgm('star', state.hurryUp, state);
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'clock': {
      // Clock.TIME_TO_ADD is 100 seconds in the original.
      state.timeLeft += 100;
      if (state.hurryUp && state.timeLeft > 100) {
        state.hurryUp = false;
        soundManager.setBgm(p.starTimer > 0 ? 'star' : state.areaType, false, state);
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, '100 SEC');
      break;
    }
    case 'mushroom': {
      const hadSamusMissiles = p.type === 'samus' &&
        (p.upgrades.includes('missile') || p.upgrades.includes('UPG_missile'));
      p.powerTier = Math.max(1, p.powerTier) as 0 | 1 | 2;
      p.hp = Math.min(p.maxHp, Math.max(p.hp, 2));
      if (p.type !== 'sophia') p.ammo = Math.min(p.maxAmmo, p.ammo + 10);
      p.height = CHAR_META[p.type].tallHeight;
      if (p.type === 'bill') {
        if (classicPowerupMode) {
          const billWeaponPickups = {
            flare_gun: ['UPG_flare', 'flare_gun'], laser_gun: ['UPG_laser', 'laser_gun'],
            machine_gun: ['UPG_machine', 'machine_gun'], spread_gun: ['UPG_spread', 'spread_gun'],
          } as const;
          const [pickup, weapon] = billWeaponPickups[state.settingsSnapshot.billFirstWeapon];
          addUpgrade(p, pickup);
          unlockWeapon(p, weapon);
          p.subWeapon = weapon;
        } else {
          unlockWeapon(p, 'machine_gun');
          p.subWeapon = 'machine_gun';
        }
      } else if (p.type === 'link') {
        addUpgrade(p, 'UPG_blueRing');
        addUpgrade(p, 'blueRing');
        if (classicPowerupMode) {
          const weapon = state.settingsSnapshot.linkWeapon === 'bow_and_arrow' ? 'bow' : 'bomb';
          const weaponUpgrade = weapon === 'bow' ? 'UPG_bow' : 'UPG_bomb';
          const hadClassicWeapon = p.upgrades.includes(weaponUpgrade) || p.upgrades.includes(weapon);
          addUpgrade(p, weaponUpgrade);
          addUpgrade(p, weapon);
          unlockWeapon(p, weapon);
          p.subWeapon = weapon;
          if (!hadClassicWeapon) {
            if (weapon === 'bow') p.linkArrowAmmo = 5;
            else p.linkBombAmmo = 3;
          }
        }
      } else if (p.type === 'samus') {
        addUpgrade(p, 'UPG_longBeam');
        addUpgrade(p, 'longBeam');
        if (classicPowerupMode) {
          addUpgrade(p, 'UPG_missile');
          addUpgrade(p, 'missile');
          unlockWeapon(p, 'missile');
          if (p.subWeapon === 'none') p.subWeapon = 'missile';
          if (!hadSamusMissiles) {
            p.samusMissileAmmo = Math.min(p.samusMissileAmmoMax, 4);
          }
        }
      } else if (p.type === 'simon') {
        applySimonUpgradePickup(p, 'UPG_whipLevel2');
        if (classicPowerupMode) applySimonUpgradePickup(p, 'UPG_double');
      } else if (p.type === 'megaman' || (p.type === 'bass' && classicPowerupMode)) {
        addUpgrade(p, 'UPG_chargeShot');
        addUpgrade(p, 'chargeShot');
      } else if (p.type === 'ryu' && state.settingsSnapshot?.powerupMode === 'classic') {
        // Ryu.classicGetMushroomUpgrades(): Sword Extension only.
        addUpgrade(p, 'UPG_swordExtension');
        addUpgrade(p, 'swordExtension');
      } else if (p.type === 'sophia') {
        addUpgrade(p, 'UPG_hyper');
        addUpgrade(p, 'hyper');
        if (classicSophiaUpgrades) addUpgrade(p, 'UPG_hover');
      }
      if (showAnimation) soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_fireFlower':
    case 'fireFlower': {
      if (kind === 'UPG_fireFlower' && p.type !== 'mario' && p.type !== 'luigi') break;
      const hadFireFlower = p.powerTier === 2;
      p.powerTier = 2;
      p.hp = p.maxHp;
      if (p.type !== 'sophia') p.ammo = Math.min(p.maxAmmo, p.ammo + 15);
      p.height = CHAR_META[p.type].tallHeight;
      if (p.type === 'mario' || p.type === 'luigi') {
        addUpgrade(p, 'UPG_fireFlower');
        addUpgrade(p, 'fireFlower');
        p.subWeapon = 'fire_flower';
        unlockWeapon(p, 'fire_flower');
      } else if (p.type === 'bill') {
        if (classicPowerupMode) {
          if (!hadFireFlower) {
            p.attackButtonsSwapped = false;
            p.billMachinePauseTimer = 0;
            p.billMachineBurstShots = 0;
          }
          const billWeaponPickups = {
            flare_gun: ['UPG_flare', 'flare_gun'], laser_gun: ['UPG_laser', 'laser_gun'],
            machine_gun: ['UPG_machine', 'machine_gun'], spread_gun: ['UPG_spread', 'spread_gun'],
          } as const;
          const [pickup, weapon] = billWeaponPickups[state.settingsSnapshot.billSecondWeapon];
          addUpgrade(p, pickup);
          unlockWeapon(p, weapon);
          p.subWeapon = weapon;
        } else {
          unlockWeapon(p, 'spread_gun');
          unlockWeapon(p, 'laser_gun');
          p.subWeapon = 'spread_gun';
        }
      } else if (p.type === 'samus') {
        const beam = classicPowerupMode && state.settingsSnapshot.samusWeapon === 'ice_beam' ? 'iceBeam' : 'waveBeam';
        addSamusBeamUpgrade(p, beam);
        addUpgrade(p, 'UPG_screwAttack');
        addUpgrade(p, 'screwAttack');
        if (classicPowerupMode) {
          addUpgrade(p, 'UPG_missileExpansion');
          addUpgrade(p, 'missileExpansion');
          p.samusMissileAmmoMax = 99;
        }
        if (hadFireFlower) {
          p.samusMissileAmmo = Math.min(p.samusMissileAmmoMax, p.samusMissileAmmo + 4);
        }
        p.subWeapon = 'missile';
        unlockWeapon(p, 'missile');
      } else if (p.type === 'link') {
        if (classicPowerupMode) {
          addUpgrade(p, 'UPG_redRing');
          addUpgrade(p, 'redRing');
          addUpgrade(p, 'UPG_magicBoomerang');
          addUpgrade(p, 'magicBoomerang');
          addUpgrade(p, 'UPG_magicSword');
          addUpgrade(p, 'magicSword');
          addUpgrade(p, 'UPG_bombBag');
          addUpgrade(p, 'bombBag');
          p.linkBombAmmoMax = 40;
          addUpgrade(p, 'UPG_quiver');
          addUpgrade(p, 'quiver');
          p.linkArrowAmmoMax = 40;
        } else {
          addUpgrade(p, 'magicSword');
          p.subWeapon = 'magic_boomerang';
          unlockWeapon(p, 'magic_boomerang');
          unlockWeapon(p, 'bow');
          unlockWeapon(p, 'bomb');
        }
      } else if (p.type === 'simon') {
        if (classicSophiaUpgrades) {
          applySimonUpgradePickup(p, 'UPG_whipLevel3');
          applySimonUpgradePickup(p, 'UPG_triple');
        } else {
          addUpgrade(p, 'whipLevel3');
          p.subWeapon = 'cross';
          unlockWeapon(p, 'cross');
          unlockWeapon(p, 'axe');
          unlockWeapon(p, 'holy_water');
          unlockWeapon(p, 'stopwatch');
        }
        if (hadFireFlower) {
          p.simonHearts = Math.min(p.simonHeartsMax, p.simonHearts + 5);
        }
      } else if (p.type === 'megaman' || p.type === 'bass') {
        if (classicPowerupMode) {
          const choice = p.type === 'megaman'
            ? state.settingsSnapshot.megaManWeapon
            : state.settingsSnapshot.bassWeapon;
          const pickupByChoice = {
            super_arm: ['UPG_superArm', 'super_arm'],
            metal_blade: ['UPG_metalBlade', 'metal_blade'],
            hard_knuckle: ['UPG_hardKnuckle', 'hard_knuckle'],
            pharaoh_shot: ['UPG_pharaohShot', 'pharaoh_shot'],
            charge_kick: ['UPG_chargeKick', 'charge_kick'],
            flame_blast: ['UPG_flameBlast', 'flame_blast'],
            magma_bazooka: ['UPG_magmaBazooka', 'magma_bazooka'],
            water_shield: ['UPG_waterShield', 'water_shield'],
            screw_crusher: ['UPG_screwCrusher', 'screw_crusher'],
          } as const;
          const [pickup, weapon] = pickupByChoice[choice];
          addUpgrade(p, pickup);
          unlockWeapon(p, weapon);
          p.subWeapon = weapon;
          p.megaManPrimaryEnergyWeapon = getMegaManEnergyKey(weapon);
        } else {
          unlockWeapon(p, 'pharaoh_shot');
          unlockWeapon(p, 'water_shield');
          unlockWeapon(p, 'screw_crusher');
          if (p.type === 'megaman') unlockWeapon(p, 'rush_coil');
          p.subWeapon = 'pharaoh_shot';
          p.megaManPrimaryEnergyWeapon = getMegaManEnergyKey(p.subWeapon);
        }
      } else if (p.type === 'ryu') {
        if (state.settingsSnapshot?.powerupMode === 'classic') {
          // Ryu.classicGetFireFlowerUpgrades(): Scroll, not another weapon.
          addUpgrade(p, 'UPG_scroll');
          addUpgrade(p, 'scroll');
          p.ryuNinjitsuAmmoMax = 200;
        } else {
          p.subWeapon = 'fire_wheel';
          unlockWeapon(p, 'fire_wheel');
          unlockWeapon(p, 'windmill_shuriken');
        }
        if (hadFireFlower) {
          p.ryuNinjitsuAmmo = Math.min(p.ryuNinjitsuAmmoMax, p.ryuNinjitsuAmmo + 15);
        }
      } else if (p.type === 'sophia') {
        if (classicSophiaUpgrades) {
          addUpgrade(p, 'UPG_crusher');
          addUpgrade(p, 'crusher');
          addUpgrade(p, 'UPG_wallClimb');
          addUpgrade(p, 'UPG_ceilingClimb');
          const weapon = state.settingsSnapshot.sophiaWeapon === 'homing_missile'
            ? 'homing_missile'
            : 'sophia_missile';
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
      if (showAnimation) soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_whipLevel2':
    case 'UPG_dagger':
    case 'UPG_holyWater':
    case 'UPG_stopWatch':
    case 'UPG_cross':
    case 'UPG_axe':
    case 'UPG_whipLevel3':
    case 'UPG_double':
    case 'UPG_triple': {
      if (p.type === 'simon') applySimonUpgradePickup(p, kind);
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_longBeam': {
      if (p.type === 'samus') {
        addUpgrade(p, 'UPG_longBeam');
        addUpgrade(p, 'longBeam');
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_variaSuit': {
      if (p.type === 'samus') addUpgrade(p, 'variaSuit');
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_screwAttack': {
      if (p.type === 'samus') addUpgrade(p, 'screwAttack');
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_iceBeam':
    case 'UPG_waveBeam': {
      if (p.type === 'samus') {
        addSamusBeamUpgrade(p, kind === 'UPG_iceBeam' ? 'iceBeam' : 'waveBeam');
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_energyBalancer':
      if (p.type === 'megaman' || p.type === 'bass') {
        addUpgrade(p, 'UPG_energyBalancer');
        addUpgrade(p, 'energyBalancer');
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    case 'UPG_chargeShot':
      if (p.type === 'megaman' || p.type === 'bass') {
        addUpgrade(p, 'UPG_chargeShot');
        addUpgrade(p, 'chargeShot');
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    case 'UPG_superArm':
      if (p.type === 'megaman' || p.type === 'bass') {
        addUpgrade(p, 'UPG_superArm');
        unlockWeapon(p, 'super_arm');
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    case 'UPG_chargeKick':
      if (p.type === 'megaman' || p.type === 'bass') {
        addUpgrade(p, 'UPG_chargeKick');
        unlockWeapon(p, 'charge_kick');
        if (p.subWeapon === 'none') p.subWeapon = 'charge_kick';
        p.megaManPrimaryEnergyWeapon = getMegaManEnergyKey(p.subWeapon);
      }
      // No matching Mega Man Charge Kick sound payload exists in the supplied SFX build.
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    case 'UPG_metalBlade':
    case 'UPG_hardKnuckle':
    case 'UPG_pharaohShot':
    case 'UPG_flameBlast':
    case 'UPG_magmaBazooka':
    case 'UPG_waterShield':
    case 'UPG_screwCrusher': {
      if (p.type === 'megaman' || p.type === 'bass') {
        const weapon: SubWeaponId = kind === 'UPG_metalBlade' ? 'metal_blade'
          : kind === 'UPG_hardKnuckle' ? 'hard_knuckle'
            : kind === 'UPG_pharaohShot' ? 'pharaoh_shot'
              : kind === 'UPG_flameBlast' ? 'flame_blast'
                : kind === 'UPG_magmaBazooka' ? 'magma_bazooka'
                  : kind === 'UPG_waterShield' ? 'water_shield' : 'screw_crusher';
        addUpgrade(p, kind);
        unlockWeapon(p, weapon);
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_laser':
    case 'UPG_flare':
    case 'UPG_machine':
    case 'UPG_spread': {
      if (p.type === 'bill') {
        addUpgrade(p, kind);
        const weapon: SubWeaponId = kind === 'UPG_laser' ? 'laser_gun'
          : kind === 'UPG_flare' ? 'flare_gun'
            : kind === 'UPG_machine' ? 'machine_gun' : 'spread_gun';
        unlockWeapon(p, weapon);
        // Bill.getBulletTypeFromUpgrades(): Machine > Spread > Laser > Flare.
        p.subWeapon = p.upgrades.includes('UPG_machine') || p.subWeapon === 'machine_gun' ? 'machine_gun'
          : p.upgrades.includes('UPG_spread') || p.subWeapon === 'spread_gun' ? 'spread_gun'
            : p.upgrades.includes('UPG_laser') || p.subWeapon === 'laser_gun' ? 'laser_gun'
              : 'flare_gun';
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_swordExtension':
      if (p.type === 'ryu') {
        addUpgrade(p, 'UPG_swordExtension');
        addUpgrade(p, 'swordExtension');
      }
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    case 'UPG_shuriken':
    case 'UPG_artOfFireWheel':
    case 'UPG_windmillShuriken':
    case 'UPG_fireDragonBall':
    case 'UPG_jumpSlash': {
      if (p.type === 'ryu') {
        addUpgrade(p, kind);
        if (kind === 'UPG_jumpSlash') addUpgrade(p, 'jumpSlash');
        const pickupWeapon: SubWeaponId = kind === 'UPG_artOfFireWheel' ? 'fire_wheel'
          : kind === 'UPG_windmillShuriken' ? 'windmill_shuriken'
            : kind === 'UPG_fireDragonBall' ? 'fire_dragon_ball'
              : kind === 'UPG_jumpSlash' ? 'jump_slash' : 'shuriken';
        unlockWeapon(p, pickupWeapon);
        // Ryu.setCurSubWeapon(): Fire Wheel > Dragon Ball > Jump Slash > Shuriken > Windmill.
        p.subWeapon = p.upgrades.includes('UPG_artOfFireWheel') ? 'fire_wheel'
          : p.upgrades.includes('UPG_fireDragonBall') ? 'fire_dragon_ball'
            : p.upgrades.includes('UPG_jumpSlash') || p.upgrades.includes('jumpSlash') ? 'jump_slash'
              : p.upgrades.includes('UPG_shuriken') ? 'shuriken'
                : p.upgrades.includes('UPG_windmillShuriken') ? 'windmill_shuriken' : 'none';
      }
      // Ryu uses SFX_RYU_GET_PICKUP in the original; leave audio silent until its buffer is mapped.
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_blueRing':
    case 'UPG_redRing':
    case 'UPG_magicBoomerang':
    case 'UPG_magicSword':
    case 'UPG_bomb':
    case 'UPG_bow':
    case 'UPG_bombBag':
    case 'UPG_quiver':
    case 'UPG_missileExpansion':
    case 'UPG_scroll': {
      if (p.type === 'link') {
        if (kind === 'UPG_blueRing') {
          addUpgrade(p, 'UPG_blueRing');
          addUpgrade(p, 'blueRing');
        } else if (kind === 'UPG_redRing') {
          addUpgrade(p, 'UPG_redRing');
          addUpgrade(p, 'redRing');
        } else if (kind === 'UPG_magicBoomerang') {
          addUpgrade(p, 'magicBoomerang');
        } else if (kind === 'UPG_magicSword') {
          addUpgrade(p, 'magicSword');
        } else if (kind === 'UPG_bomb') {
          addUpgrade(p, 'bomb');
          unlockWeapon(p, 'bomb');
        } else if (kind === 'UPG_bow') {
          addUpgrade(p, 'bow');
          unlockWeapon(p, 'bow');
        } else if (kind === 'UPG_bombBag') {
          addUpgrade(p, 'bombBag');
          p.linkBombAmmoMax = 40;
        } else if (kind === 'UPG_quiver') {
          addUpgrade(p, 'quiver');
          p.linkArrowAmmoMax = 40;
        }
      } else if (p.type === 'samus' && kind === 'UPG_bomb') {
        addUpgrade(p, 'bomb');
      } else if (p.type === 'samus' && kind === 'UPG_missileExpansion') {
        addUpgrade(p, 'UPG_missileExpansion');
        addUpgrade(p, 'missileExpansion');
        p.samusMissileAmmoMax = 99;
      } else if (p.type === 'ryu' && kind === 'UPG_scroll') {
        addUpgrade(p, 'scroll');
        p.ryuNinjitsuAmmoMax = 200;
      }
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_wallClimb':
    case 'UPG_ceilingClimb':
    case 'UPG_hover': {
      addUpgrade(p, kind);
      soundManager.playSound(p.type === 'sophia' ? 'sophiaGetPickup' : 'powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'UPG_crusher':
    case 'UPG_hyper': {
      if (p.type === 'sophia') {
        addUpgrade(p, kind);
        addUpgrade(p, kind === 'UPG_crusher' ? 'crusher' : 'hyper');
      }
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
      } else if (p.type === 'samus' && kind === 'UPG_missile') {
        addUpgrade(p, 'missile');
        unlockWeapon(p, 'missile');
        if (p.subWeapon === 'none') p.subWeapon = 'missile';
      }
      soundManager.playSound(p.type === 'sophia' ? 'sophiaGetPickup' : 'powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000);
      break;
    }
    case 'REG_bombAmmo':
    case 'REG_arrowAmmo':
    case 'REG_heartSmall':
    case 'REG_heartBig':
    case 'REG_ninjitsuAmmoSmall':
    case 'REG_ninjitsuAmmoBig':
    case 'REG_weaponEnergySmall':
    case 'REG_weaponEnergyBig': {
      if ((p.type === 'megaman' || p.type === 'bass') &&
          (kind === 'REG_weaponEnergySmall' || kind === 'REG_weaponEnergyBig')) {
        queueMegaManEnergyPickup(p, kind === 'REG_weaponEnergySmall' ? 8 : 40);
      } else if (p.type === 'link' && kind === 'REG_bombAmmo') {
        p.linkBombAmmo = Math.min(p.linkBombAmmoMax, p.linkBombAmmo + 2);
        if (!p.upgrades.includes('bomb')) {
          addUpgrade(p, 'bomb');
          unlockWeapon(p, 'bomb');
        }
      } else if (p.type === 'link' && kind === 'REG_arrowAmmo') {
        p.linkArrowAmmo = Math.min(p.linkArrowAmmoMax, p.linkArrowAmmo + 2);
      } else if (p.type === 'simon' && kind === 'REG_heartSmall') {
        p.simonHearts = Math.min(p.simonHeartsMax, p.simonHearts + 1);
      } else if (p.type === 'simon' && kind === 'REG_heartBig') {
        p.simonHearts = Math.min(p.simonHeartsMax, p.simonHearts + 5);
      } else if (p.type === 'ryu' && kind === 'REG_ninjitsuAmmoSmall') {
        p.ryuNinjitsuAmmo = Math.min(p.ryuNinjitsuAmmoMax, p.ryuNinjitsuAmmo + 5);
      } else if (p.type === 'ryu' && kind === 'REG_ninjitsuAmmoBig') {
        p.ryuNinjitsuAmmo = Math.min(p.ryuNinjitsuAmmoMax, p.ryuNinjitsuAmmo + 10);
      }
      // Original Character.hitPickup() does not award score for regular ammo.
      // Character-specific pickup sounds remain to be mapped independently.
      break;
    }
    case 'REG_missileAmmo':
    case 'REG_homingMissileAmmo': {
      if (p.type === 'samus' && kind === 'REG_missileAmmo') {
        addUpgrade(p, 'missile');
        unlockWeapon(p, 'missile');
        if (p.subWeapon === 'none') p.subWeapon = 'missile';
        p.samusMissileAmmo = Math.min(p.samusMissileAmmoMax, p.samusMissileAmmo + 2);
      } else if (p.type === 'sophia') {
        // Sophia.hitPickup() unlocks the corresponding missile family, then
        // updSubWeapon() keeps the current selection when both are owned.
        const weapon = kind === 'REG_missileAmmo' ? 'sophia_missile' : 'homing_missile';
        unlockWeapon(p, weapon);
        updateSophiaSubWeapon(p);
        if (weapon === 'sophia_missile') {
          p.sophiaMissileAmmo = Math.min(60, (p.sophiaMissileAmmo ?? 0) + 6);
        } else {
          p.sophiaHomingMissileAmmo = Math.min(20, (p.sophiaHomingMissileAmmo ?? 0) + 2);
        }
      }
      if (p.type === 'sophia') {
        soundManager.playSound('sophiaGetPickup');
        spawnScoreEffect(state, p.x, p.y - p.height, 200);
      }
      break;
    }
    case 'hammer': {
      // HammerWeapon is a 10-second attached projectile that alternates
      // between the owner's head and side; it is not a thrown subweapon.
      p.hammerWeaponTimer = 10;
      p.hammerWeaponFrameTimer = 0.075;
      p.hammerWeaponPose = 'above';
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'HAMMER');
      break;
    }
    case 'wing': {
      // Character.wingTimerHandler() restores non-water stats after 10 seconds.
      p.wingTimer = 10;
      p.inWater = true;
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'WING');
      break;
    }
    case 'hudsonBee': {
      soundManager.playSound('powerup');
      spawnScoreEffect(state, p.x, p.y - p.height, 8000, '8000');
      break;
    }
    case 'explodingRabbit': {
      // Character.hitPickup() routes Exploding Rabbit to fullyPowerup(), not Atom.
      fullyPowerupPlayer(state);
      break;
    }
    case 'atom': {
      // Level.killAllEnemiesOnScreen() kills every active enemy in the viewport.
      const left = state.cameraX - 48;
      const right = state.cameraX + 512 + 48;
      const top = state.cameraY - 48;
      const bottom = state.cameraY + 480 + 48;
      for (const enemy of [...state.enemies]) {
        if (
          enemy.state !== 'dead' &&
          enemy.x + enemy.width / 2 >= left &&
          enemy.x - enemy.width / 2 <= right &&
          enemy.y >= top &&
          enemy.y - enemy.height <= bottom
        ) {
          damageEnemy(state, enemy, enemy.hp + 1, ['explosive'], p.x, 'other', 11);
        }
      }
      soundManager.playSound('bomb');
      spawnScoreEffect(state, p.x, p.y - p.height, 1000, 'POWER BLAST');
      break;
    }
  }
  const obtainedBefore = p.survivalObtainedUpgrades ?? [];
  p.survivalObtainedUpgrades = recordDirectSurvivalUpgradePickup(p.type, kind, obtainedBefore);
  if (p.type === 'sophia' && p.survivalObtainedUpgrades.length > obtainedBefore.length) {
    // StatManager.addCharUpgrade() removes a newly obtained pickup from availability.
    p.sophiaAvailableUpgrades = (p.sophiaAvailableUpgrades ?? []).filter(upgrade => upgrade !== kind);
    const replacement = getSurvivalCharacterUpgradeCatalog('sophia')?.replaceableUpgrades[kind];
    if (replacement && !p.sophiaAvailableUpgrades?.includes(replacement)) {
      p.sophiaAvailableUpgrades = [...(p.sophiaAvailableUpgrades ?? []), replacement];
    }
  }
}

function addUpgrade(p: GameState['player'], key: string): void {
  if (!p.upgrades.includes(key)) p.upgrades.push(key);
}

/** Samus.as declares Ice/Wave Beam in SINGLE_UPGRADES_ARR. */
function addSamusBeamUpgrade(p: GameState['player'], beam: 'iceBeam' | 'waveBeam'): void {
  const otherBeam = beam === 'iceBeam' ? 'waveBeam' : 'iceBeam';
  const otherPickup = beam === 'iceBeam' ? 'UPG_waveBeam' : 'UPG_iceBeam';
  p.upgrades = p.upgrades.filter(upgrade => upgrade !== otherBeam && upgrade !== otherPickup);
  addUpgrade(p, beam === 'iceBeam' ? 'UPG_iceBeam' : 'UPG_waveBeam');
  addUpgrade(p, beam);
}

function unlockWeapon(p: GameState['player'], w: SubWeaponId): void {
  if (!p.unlockedWeapons.includes(w)) p.unlockedWeapons.push(w);
}

const SIMON_WEAPON_PICKUPS: Readonly<Record<string, SubWeaponId>> = {
  UPG_dagger: 'dagger', UPG_holyWater: 'holy_water', UPG_stopWatch: 'stopwatch',
  UPG_cross: 'cross', UPG_axe: 'axe',
};
const SIMON_WEAPON_PRIORITY = [
  ['UPG_axe', 'axe'], ['UPG_cross', 'cross'], ['UPG_dagger', 'dagger'],
  ['UPG_holyWater', 'holy_water'], ['UPG_stopWatch', 'stopwatch'],
] as const;
function applySimonUpgradePickup(p: GameState['player'], pickup: string): void {
  if (pickup === 'UPG_whipLevel2') {
    addUpgrade(p, pickup);
    p.powerTier = Math.max(1, p.powerTier) as 0 | 1 | 2;
  } else if (pickup === 'UPG_whipLevel3') {
    addUpgrade(p, pickup);
    addUpgrade(p, 'whipLevel3');
    p.powerTier = 2;
  } else if (pickup === 'UPG_double') {
    if (!p.upgrades.includes('UPG_triple')) addUpgrade(p, pickup);
  } else if (pickup === 'UPG_triple') {
    p.upgrades = p.upgrades.filter(upgrade => upgrade !== 'UPG_double');
    addUpgrade(p, pickup);
  } else {
    addUpgrade(p, pickup);
    const weapon = SIMON_WEAPON_PICKUPS[pickup];
    if (weapon) unlockWeapon(p, weapon);
  }
  p.subWeapon = SIMON_WEAPON_PRIORITY.find(([upgrade]) => p.upgrades.includes(upgrade))?.[1] ?? 'none';
}

/** Sophia.updSubWeapon(): preserve the selected missile when both are unlocked. */
function updateSophiaSubWeapon(p: GameState['player']): void {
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

export function collectPickups(state: GameState, dt: number): void {
  const p = state.player;
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    if (pk.boomerangCapturedBy) continue;
    if (pk.collected) {
      state.pickups.splice(i, 1);
      continue;
    }
    pk.age += dt;
    if (pk.expiresAt !== undefined && pk.age >= pk.expiresAt) {
      state.pickups.splice(i, 1);
      continue;
    }

    if (pk.emergeTimer > 0) {
      pk.emergeTimer = Math.max(0, pk.emergeTimer - dt);
    } else if (pk.kind !== 'coin' && pk.kind !== 'fireFlower' && pk.kind !== 'hammer') {
      if (pk.gravityScale > 0) {
        pk.vy += 1050 * pk.gravityScale * dt;
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      // Wall turn
      const col = Math.floor((pk.x + Math.sign(pk.vx) * 14) / TILE_SIZE);
      const midRow = Math.floor((pk.y - 12) / TILE_SIZE);
      if (pk.vx !== 0 && isSolidAt(state, col, midRow)) {
        pk.vx = -pk.vx;
      }

      // Ground landing / Star bouncing
      const footRow = Math.floor(pk.y / TILE_SIZE);
      const pkCol = Math.floor(pk.x / TILE_SIZE);
      if (pk.vy > 0 && isSolidAt(state, pkCol, footRow)) {
        pk.y = footRow * TILE_SIZE;
        pk.vy = pk.bounces ? -340 : 0;
      }

      if (pk.y > state.worldHeight + 60) {
        state.pickups.splice(i, 1);
        continue;
      }
    }

    // Use the pickup's actual interpolated position while it is emerging.
    const emergeDelay = pk.emergeDelay ?? 0;
    const emergeDuration = pk.emergeDuration ?? 0.36;
    const emergeProgress = pk.emergeTimer > emergeDelay
      ? Math.max(0, Math.min(1, 1 - (pk.emergeTimer - emergeDelay) / emergeDuration))
      : 1;
    const pickupY = pk.emergeTimer > 0
      ? pk.emergeStartY - (pk.emergeStartY - pk.y) * emergeProgress
      : pk.y;

    // Player collection check; block pickups are collidable as they emerge,
    // just like Pickup.exitBrickStart() in the original.
    if (
      !p.dead &&
      aabbOverlap(
        getHeroCollisionBounds(p).left,
        getHeroCollisionBounds(p).top,
        getHeroCollisionBounds(p).right - getHeroCollisionBounds(p).left,
        getHeroCollisionBounds(p).bottom - getHeroCollisionBounds(p).top,
        pk.x - pk.width / 2,
        pickupY - pk.height,
        pk.width,
        pk.height
      )
    ) {
      pk.collected = true;
      applyPickupToHero(state, pk.kind);
      state.pickups.splice(i, 1);
    }
  }
}
