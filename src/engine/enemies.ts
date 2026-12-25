/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { EnemyEntity, GameState, ItemDropRateOption, StatusPropertyTag } from '../types';
import { soundManager } from '../utils/audio';
import {
  spawnBowserFireSpark,
  spawnCanonSmoke,
  spawnExplosion,
  spawnScoreEffect,
  spawnSophiaExplosion,
  spawnStarBurst,
} from './effects';
import { getEnemyDimensions, getEnemyMaxHp, nextUid } from './levels';
import {
  aabbOverlap,
  damagePlayer,
  getHeroCollisionBounds,
  hitBlockFromBelow,
  isSolidAt,
} from './physics';
import { getSophiaGeometry } from './sophia';
import { createSophiaAmmoPickup, spawnSophiaAmmoDrop } from './sophiaDrops';
import { hasCharUpgrade } from './upgrades';

export { createSophiaAmmoPickup, spawnSophiaAmmoDrop };

const SHELL_KICK_SEQ_SCORES = [500, 800, 1000, 2000, 4000, 5000, 8000] as const;
const STOMP_SEQ_SCORES = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000] as const;

export function canHeroStomp(state: GameState): boolean {
  const p = state.player;
  if (state.mode === 'title') return true;
  if (p.inWater && (p.type === 'mario' || p.type === 'luigi' || p.type === 'sophia')) {
    return false;
  }
  if (state.activeCheats?.everyoneCanStomp) return true;
  return p.type === 'mario' || p.type === 'luigi';
}

export function isEnemyStompable(state: GameState, en: EnemyEntity): boolean {
  if (en.kind === 'cheep_slow' || en.kind === 'cheep_fast') return false;
  if (en.kind === 'blooper' && (state.baseWaterLevel || state.areaType === 'water' || state.player.inWater)) {
    return false;
  }
  if (state.activeCheats?.everyoneCanStomp) return true;
  return !(
    en.kind.startsWith('piranha') ||
    en.kind === 'spiny' ||
    en.kind === 'spiketop' ||
    en.kind === 'crab' ||
    en.kind === 'podoboo' ||
    en.kind === 'fire_enemy' ||
    en.kind === 'bowser' ||
    en.kind === 'bowser_fake' ||
    en.kind === 'icicle'
  );
}

export function getEnemyStompScore(en: EnemyEntity): number {
  if (en.winged || en.kind.startsWith('parakoopa')) return 400;
  switch (en.kind) {
    case 'blooper':
    case 'hammer_bro':
    case 'hammer_bro_chase':
      return 1000;
    case 'lakitu':
      return 800;
    case 'bullet_bill':
    case 'cheep_flying':
    case 'cheep_slow':
    case 'cheep_fast':
      return 200;
    case 'bowser':
    case 'bowser_fake':
      return 5000;
    default:
      return 100;
  }
}

const DROP_OFFSET: Record<ItemDropRateOption, number> = {
  very_low: -0.08,
  low: -0.04,
  normal: 0,
  high: 0.075,
  very_high: 0.15,
};

function getEnemySpeedFactor(state: GameState): number {
  return state.settingsSnapshot?.enemySpeed === 'fast' ? 90 / 65 : 1;
}

function maybeDropAmmoItem(state: GameState, enemy: EnemyEntity): void {
  if (state.mode === 'title') return;
  const p = state.player;
  if (p.type === 'sophia') {
    spawnSophiaAmmoDrop(state, enemy);
    return;
  }
  const usesAmmo =
    p.type === 'link' ||
    p.type === 'megaman' ||
    p.type === 'bass' ||
    p.type === 'samus' ||
    p.type === 'simon' ||
    p.type === 'ryu';
  if (!usesAmmo) return;

  const offset = DROP_OFFSET[state.settingsSnapshot?.itemDropRate ?? 'normal'] ?? 0;
  const chance = Math.max(0.05, Math.min(0.6, 0.25 + offset));
  if (Math.random() <= chance) {
    state.pickups.push({
      id: nextUid('drop'),
      kind: 'ammo',
      x: enemy.x,
      y: enemy.y - 4,
      vx: 0,
      vy: -160,
      width: 20,
      height: 20,
      emergeTimer: 0,
      emergeStartY: enemy.y,
      bounces: false,
      gravityScale: 0.9,
      age: 0,
      collected: false,
    });
  }
}

export function recordEnemyDefeatedStats(state: GameState, enemy: EnemyEntity): void {
  const sd = (state.statDeltas = state.statDeltas || {});
  sd.enemiesDefeated = (sd.enemiesDefeated ?? 0) + 1;
  if (
    enemy.kind === 'cheep_slow' ||
    enemy.kind === 'cheep_fast' ||
    enemy.kind === 'cheep_flying'
  ) {
    sd.cheepCheepsDefeated = (sd.cheepCheepsDefeated ?? 0) + 1;
  }
  if (enemy.kind === 'hammer_bro' || enemy.kind === 'hammer_bro_chase') {
    sd.hammerBrosDefeated = (sd.hammerBrosDefeated ?? 0) + 1;
  }
  if (enemy.armored) {
    sd.armoredEnemiesDefeated = (sd.armoredEnemiesDefeated ?? 0) + 1;
  }
}

export function damageEnemy(
  state: GameState,
  enemy: EnemyEntity,
  dmg: number,
  properties: StatusPropertyTag[],
  sourceX: number,
  source: 'sophia' | 'other' = 'other',
  suppressScore = false
): void {
  if (enemy.state === 'dead' || enemy.state === 'squished') return;

  if (properties.includes('freeze') && enemy.kind !== 'bowser' && enemy.kind !== 'podoboo' && enemy.kind !== 'fire_enemy') {
    const isIceMan = state.player.type === 'megaman' && state.player.skinNum === 14;
    enemy.frozenTimer = isIceMan ? 2.0 : 6.0;
    enemy.state = 'frozen';
    enemy.vx = 0;
    soundManager.playSound('freeze');
    return;
  }

  if (enemy.kind === 'fire_enemy' && !properties.includes('star') && dmg < 999999) {
    soundManager.playSound('bump');
    return;
  }

  if (properties.includes('fire') && enemy.fireImmune && !properties.includes('star') && dmg < 999999) {
    soundManager.playSound('bump');
    return;
  }

  if (
    enemy.armored &&
    !properties.includes('pierce_armor') &&
    !properties.includes('explosive') &&
    !properties.includes('star')
  ) {
    const pt = state.player.type;
    soundManager.playSound(
      pt === 'megaman' || pt === 'bass'
        ? 'megaManDeflect'
        : pt === 'samus'
          ? 'samusBulletProof'
          : pt === 'link'
            ? 'linkHitArmor'
            : pt === 'ryu'
              ? 'ryuAttackArmor'
              : 'bump'
    );
    return;
  }

  const getHitCue = () => {
    if (source === 'sophia') return 'sophiaHitEnemy' as const;
    switch (state.player?.type) {
      case 'link':
        return 'linkHitEnemy' as const;
      case 'samus':
        return 'samusHitEnemy' as const;
      case 'simon':
        return state.player?.skinNum === 6 ? ('simonHitEnemyC2' as const) : ('simonHitEnemy' as const);
      case 'ryu':
        return 'ryuDamageEnemy' as const;
      case 'bill':
        return 'billShotHit' as const;
      default:
        return 'enemyHit' as const;
    }
  };

  // Crab.as:48-61: MarioFireBall caps drop to 400 HP instead of 1-shotting so Crab turns angry
  if (enemy.kind === 'crab' && !enemy.angry && dmg < 999999 && !properties.includes('star')) {
    if (properties.includes('mario_fireball')) {
      enemy.hp = 400;
    } else {
      enemy.hp -= dmg;
    }
    enemy.hitFlashTimer = 0.14;
    if (enemy.hp > 0 && enemy.hp <= 400) {
      enemy.angry = true;
      enemy.hp = 400;
      const speed = 65 * 1.66 * getEnemySpeedFactor(state);
      enemy.facing = (state.player?.x ?? sourceX) < enemy.x ? -1 : 1;
      enemy.vx = enemy.facing * speed;
      soundManager.playSound(getHitCue());
      return;
    }
    if (enemy.hp > 0) {
      soundManager.playSound(getHitCue());
      return;
    }
  }

  enemy.hp -= dmg;
  enemy.hitFlashTimer = 0.14;
  // Simon.as:726-734: CV2 skin (skinNum === 6) plays SFX_SIMON_KILL_ENEMY_C2 instead of HIT_ENEMY_C2 on lethal hits;
  // other Simon skins play SFX_SIMON_HIT_ENEMY and let Enemy.die() play kick.
  const simonC2Lethal = state.player?.type === 'simon' && state.player?.skinNum === 6 && enemy.hp <= 0;
  if (!simonC2Lethal) {
    soundManager.playSound(getHitCue());
  }

  if (enemy.hp <= 0) {
    enemy.state = 'dead';
    enemy.stateTimer = 0.75;
    enemy.gravityAffected = true;
    enemy.vy = -240;
    enemy.vx = enemy.x >= sourceX ? 85 : -85;
    if (enemy.kind === 'bowser_fake') {
      enemy.fakeDisguiseKind = undefined;
    }
    recordEnemyDefeatedStats(state, enemy);
    const pendingSophiaDrop = state.mode === 'title' ? null : createSophiaAmmoPickup(state, enemy);
    if (source === 'sophia') {
      const idx = state.enemies.indexOf(enemy);
      if (idx >= 0) state.enemies.splice(idx, 1);
      if (!suppressScore) {
        spawnScoreEffect(state, enemy.x, enemy.y - enemy.height, enemy.scoreValue);
      }
      if (spawnSophiaExplosion(state, 'enemy', enemy.x, enemy.y - enemy.height / 2)) {
        const effect = state.effects[state.effects.length - 1];
        if (effect && pendingSophiaDrop) effect.pendingPickup = pendingSophiaDrop;
      } else if (pendingSophiaDrop) {
        state.pickups.push(pendingSophiaDrop);
        soundManager.playSound('powerupAppear');
      }
      return;
    }
    const killCue =
      enemy.kind === 'bowser' || enemy.kind === 'bowser_fake'
        ? ('bowserFall' as const)
        : state.player?.type === 'link'
          ? ('linkKillEnemy' as const)
          : state.player?.type === 'simon' && state.player?.skinNum === 6
            ? ('simonKillEnemyC2' as const)
            : state.player?.type === 'ryu'
              ? ('ryuKillEnemy' as const)
              : state.player?.type === 'bill'
                ? ('billEnemyExplode' as const)
                : ('kick' as const);
    soundManager.playSound(killCue);
    if (!suppressScore) {
      spawnScoreEffect(state, enemy.x, enemy.y - enemy.height, enemy.scoreValue);
    }
    if (state.player?.type === 'sophia') {
      if (pendingSophiaDrop && state.mode !== 'title') {
        state.pickups.push(pendingSophiaDrop);
        soundManager.playSound('powerupAppear');
      }
    } else {
      maybeDropAmmoItem(state, enemy);
    }
    if (enemy.kind === 'bowser' || enemy.kind === 'bowser_fake') {
      spawnExplosion(state, enemy.x, enemy.y - 28, '#FACC15');
    }
  }
}

export function updateEnemiesAndHazards(state: GameState, dt: number): void {
  const p = state.player;
  p.stompedEnemyThisCycle = false;
  const frozenAll = state.stopwatchTimer > 0;
  const speedMult = getEnemySpeedFactor(state);
  if (state.stopwatchTimer > 0) {
    state.stopwatchTimer = Math.max(0, state.stopwatchTimer - dt);
  }

  // HammerWeapon.as: 10s attached projectile alternating above/side every 75ms
  if (p.dead) {
    p.hammerWeaponTimer = 0;
    p.hammerTimer = 0;
  }
  const activeHammerTime = Math.max(p.hammerWeaponTimer ?? 0, p.hammerTimer ?? 0);
  if (activeHammerTime > 0) {
    const nextHammer = Math.max(0, activeHammerTime - dt);
    p.hammerWeaponTimer = nextHammer;
    p.hammerTimer = nextHammer;
    p.hammerWeaponFrameTimer = (p.hammerWeaponFrameTimer ?? 0.075) - dt;
    if (p.hammerWeaponFrameTimer <= 0) {
      const nextPose = p.hammerWeaponPose === 'above' ? 'side' : 'above';
      p.hammerWeaponPose = nextPose;
      p.hammerFrame = nextPose;
      p.hammerWeaponFrameTimer += 0.075;
    }
    if (nextHammer === 0) {
      p.hammerFrame = undefined;
    } else if (!p.dead && !p.pipeState && p.goalState?.phase !== 'sliding') {
      const pose = p.hammerWeaponPose ?? 'above';
      const hammerX = pose === 'above' ? p.x : p.x + (p.facing * p.width) / 2;
      const hammerY = pose === 'above' ? p.y - p.height : p.y - 16;
      const hammerLeft = hammerX - 16;
      const hammerTop = hammerY - 16;
      for (const enemy of [...state.enemies]) {
        if (enemy.state === 'dead' || enemy.state === 'squished') continue;
        const enemyLeft = enemy.x - enemy.width / 2;
        const enemyTop = enemy.y - enemy.height;
        if (
          hammerLeft < enemyLeft + enemy.width &&
          hammerLeft + 32 > enemyLeft &&
          hammerTop < enemyTop + enemy.height &&
          hammerTop + 32 > enemyTop
        ) {
          damageEnemy(state, enemy, 999999, ['pierce_always', 'pierce_armor'], p.x);
        }
      }
    }
  } else {
    p.hammerWeaponTimer = 0;
    p.hammerTimer = 0;
  }

  // Update FireBars (Fire Man skin per MegaManBase.as:1342 and Samus Varia Suit per Samus.as:1141)
  const isFireMan = p.type === 'megaman' && p.skinNum === 24;
  const hasVariaSuit = p.type === 'samus' && hasCharUpgrade(p, 'UPG_variaSuit');
  for (const fb of state.fireBars) {
    if (!frozenAll) {
      fb.angle += fb.speed * dt;
    }
    if (!isFireMan && !hasVariaSuit && !p.dead && !p.goalState && !p.pipeState && p.starTimer <= 0 && p.invulnTimer <= 0 && !state.activeCheats?.invincible) {
      const bounds = getHeroCollisionBounds(p);
      for (let idx = 1; idx < fb.length; idx++) {
        const dist = idx * 14;
        const bx = fb.x + Math.cos(fb.angle) * dist;
        const by = fb.y + Math.sin(fb.angle) * dist;
        if (
          aabbOverlap(
            bounds.left,
            bounds.top,
            bounds.right - bounds.left,
            bounds.bottom - bounds.top,
            bx - 6,
            by - 6,
            12,
            12
          )
        ) {
          damagePlayer(state, fb.x);
          break;
        }
      }
    }
  }

  // Spawner Zones (Canon.as BulletBill blasters & Lakitu/Cheep/BowserFire zones)
  if (!frozenAll) {
    const activeCanonSpawns = state.enemies.filter(
      (en) =>
        en.state !== 'dead' &&
        en.state !== 'squished' &&
        (en.kind === 'bullet_bill' || en.hammerBroFlying)
    ).length;
    let canonCount = activeCanonSpawns;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const tile = state.tiles[r][c];
        if (tile.token === 'groundBillBlasterTop') {
          const tx = c * TILE_SIZE + 16;
          const ty = r * TILE_SIZE + 28;
          if (tile.blasterCooldown === undefined) tile.blasterCooldown = 1.0 + Math.random() * 2.5;
          if (tx < state.cameraX - 64 || tx > state.cameraX + SCREEN_WIDTH + 64) continue;
          tile.blasterCooldown -= dt;
          if (tile.blasterCooldown <= 0) {
            tile.blasterCooldown = 1.0 + Math.random() * 2.5;
            if (canonCount < 2 && Math.abs(p.x - tx) > TILE_SIZE * 2) {
              const dir = (p.x >= tx ? 1 : -1) as -1 | 1;
              canonCount += 1;
              soundManager.playSound('bulletCannon');
              spawnCanonSmoke(
                state,
                dir > 0 ? c * TILE_SIZE + TILE_SIZE * 1.3 : c * TILE_SIZE - TILE_SIZE * 0.3,
                r * TILE_SIZE + TILE_SIZE * 0.5
              );
              if (state.activeCheats?.allHammerBros) {
                const hbDim = getEnemyDimensions('hammer_bro');
                const hbHp = getEnemyMaxHp('hammer_bro');
                state.enemies.push({
                  id: nextUid('hbcanon'),
                  kind: 'hammer_bro',
                  x: dir > 0 ? c * TILE_SIZE + TILE_SIZE + hbDim.width / 2 : c * TILE_SIZE - hbDim.width / 2,
                  y: r * TILE_SIZE + TILE_SIZE - 2,
                  vx: dir * 170 * speedMult,
                  vy: 0,
                  width: hbDim.width,
                  height: hbDim.height,
                  facing: dir,
                  hp: hbHp,
                  maxHp: hbHp,
                  state: 'active',
                  stateTimer: 0,
                  frozenTimer: 0,
                  hitFlashTimer: 0,
                  animTimer: 0,
                  baseX: tx,
                  baseY: ty,
                  winged: false,
                  gravityAffected: true,
                  gravity: 1250,
                  shellSpeed: 0,
                  shootTimer: 0.3 + Math.random() * 0.9,
                  jumpTimer: 1.0,
                  hammerBroFlying: true,
                  hammerBroWalkLeft: tx - TILE_SIZE * 0.5,
                  hammerBroWalkRight: tx + TILE_SIZE * 0.5,
                  hammerBroWindupTimer: 0,
                  armored: false,
                  fireImmune: false,
                  scoreValue: 1000,
                });
              } else {
                const bbDim = getEnemyDimensions('bullet_bill');
                const bbHp = getEnemyMaxHp('bullet_bill');
                state.enemies.push({
                  id: nextUid('bb'),
                  kind: 'bullet_bill',
                  x: tx + dir * 20,
                  y: ty,
                  vx: dir * 170 * speedMult,
                  vy: 0,
                  width: bbDim.width,
                  height: bbDim.height,
                  facing: dir,
                  hp: bbHp,
                  maxHp: bbHp,
                  state: 'active',
                  stateTimer: 0,
                  frozenTimer: 0,
                  hitFlashTimer: 0,
                  animTimer: 0,
                  baseX: tx,
                  baseY: ty,
                  winged: false,
                  gravityAffected: false,
                  shellSpeed: 0,
                  shootTimer: 0,
                  jumpTimer: 0,
                  armored: false,
                  fireImmune: true,
                  scoreValue: 200,
                });
              }
            }
          }
        }
      }
    }

    // Active XML Spawner Zones
    for (const sp of state.spawners) {
      if (sp.kind === 'lakituStart') {
        const endZone = state.spawners.find((e) => e.kind === 'lakituEnd' && e.x > sp.x);
        const endX = endZone ? endZone.x : state.worldWidth - TILE_SIZE * 16;
        if (p.x >= sp.x && p.x <= endX) {
          const hasLakitu = state.enemies.some((en) => en.kind === 'lakitu' && en.state === 'active');
          if (!hasLakitu) {
            sp.timer = (sp.timer ?? 1.2) - dt;
            if (sp.timer <= 0) {
              sp.timer = 5.0;
              const lakDim = getEnemyDimensions('lakitu');
              const lakHp = getEnemyMaxHp('lakitu');
              state.enemies.push({
                id: nextUid('lak'),
                kind: 'lakitu',
                x: Math.min(endX, state.cameraX + 490),
                y: state.cameraY + 84,
                vx: -90 * speedMult,
                vy: 0,
                width: lakDim.width,
                height: lakDim.height,
                facing: -1,
                hp: lakHp,
                maxHp: lakHp,
                state: 'active',
                stateTimer: 0,
                frozenTimer: 0,
                hitFlashTimer: 0,
                animTimer: 0,
                baseX: sp.x,
                baseY: endX,
                winged: false,
                gravityAffected: false,
                shellSpeed: 0,
                shootTimer: 2.4,
                jumpTimer: 0,
                armored: false,
                fireImmune: false,
                scoreValue: 800,
              });
            }
          }
        }
      } else if (sp.kind === 'flyingCheepStart') {
        const endZone = state.spawners.find((e) => e.kind === 'flyingCheepEnd' && e.x > sp.x);
        const endX = endZone ? endZone.x : state.worldWidth - TILE_SIZE * 12;
        if (p.x >= sp.x && p.x <= endX) {
          sp.timer = (sp.timer ?? 0.9) - dt;
          if (sp.timer <= 0) {
            sp.timer = 1.0 + Math.random() * 0.8;
            const spawnX = state.cameraX + 140 + Math.random() * 340;
            const fcDim = getEnemyDimensions('cheep_flying');
            const fcHp = getEnemyMaxHp('cheep_flying');
            state.enemies.push({
              id: nextUid('fc'),
              kind: 'cheep_flying',
              x: spawnX,
              y: state.worldHeight - 4,
              vx: -(95 + Math.random() * 75) * speedMult,
              vy: -(490 + Math.random() * 90),
              width: fcDim.width,
              height: fcDim.height,
              facing: -1,
              hp: fcHp,
              maxHp: fcHp,
              state: 'active',
              stateTimer: 0,
              frozenTimer: 0,
              hitFlashTimer: 0,
              animTimer: 0,
              baseX: spawnX,
              baseY: state.worldHeight,
              winged: false,
              gravityAffected: true,
              shellSpeed: 0,
              shootTimer: 0,
              jumpTimer: 0,
              armored: false,
              fireImmune: false,
              scoreValue: 200,
            });
          }
        }
      } else if (sp.kind === 'bulletStart') {
        const endZone = state.spawners.find((e) => e.kind === 'bulletEnd' && e.x > sp.x);
        const endX = endZone ? endZone.x : state.worldWidth - TILE_SIZE * 12;
        if (p.x >= sp.x && p.x <= endX) {
          sp.timer = (sp.timer ?? 1.8) - dt;
          if (sp.timer <= 0) {
            sp.timer = 2.4 + Math.random() * 1.4;
            const spawnY = Math.max(96, Math.min(state.worldHeight - 96, p.y - 24 + (Math.random() - 0.5) * 140));
            const bbDim = getEnemyDimensions('bullet_bill');
            const bbHp = getEnemyMaxHp('bullet_bill');
            soundManager.playSound('bulletCannon');
            state.enemies.push({
              id: nextUid('bb'),
              kind: 'bullet_bill',
              x: state.cameraX + SCREEN_WIDTH + 28,
              y: spawnY,
              vx: -170 * speedMult,
              vy: 0,
              width: bbDim.width,
              height: bbDim.height,
              facing: -1,
              hp: bbHp,
              maxHp: bbHp,
              state: 'active',
              stateTimer: 0,
              frozenTimer: 0,
              hitFlashTimer: 0,
              animTimer: 0,
              baseX: state.cameraX + SCREEN_WIDTH + 28,
              baseY: spawnY,
              winged: false,
              gravityAffected: false,
              shellSpeed: 0,
              shootTimer: 0,
              jumpTimer: 0,
              armored: false,
              fireImmune: true,
              scoreValue: 200,
            });
          }
        }
      } else if (sp.kind === 'bowserFireStart') {
        const hasBowserNearby = state.enemies.some(
          (en) => (en.kind === 'bowser' || en.kind === 'bowser_fake') && en.x < state.cameraX + 560
        );
        if (p.x >= sp.x && !hasBowserNearby) {
          sp.timer = (sp.timer ?? 2.2) - dt;
          if (sp.timer <= 0) {
            sp.timer = 2.8 + Math.random() * 1.6;
            soundManager.playSound('bowserFire');
            const fireY = state.cameraY + 120 + Math.random() * 200;
            state.projectiles.push({
              id: nextUid('bf'),
              owner: 'enemy',
              kind: 'bowser_fire',
              x: state.cameraX + 530,
              y: fireY,
              vx: -160,
              vy: 0,
              width: 32,
              height: 16,
              damage: 1,
              facing: -1,
              age: 0,
              maxAge: 3.4,
              bounces: 0,
              gravityScale: 0,
              properties: ['fire'],
            });
          }
        }
      }
    }
  }

  // Enemies Loop
  const cycleBounds = getHeroCollisionBounds(p);
  const cycleVy = p.vy;
  let cycleSnapTopY: number | undefined;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const en = state.enemies[i];
    if (en.hitFlashTimer > 0) en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);
    if ((en.noHitShellTimer ?? 0) > 0) {
      en.noHitShellTimer = Math.max(0, (en.noHitShellTimer ?? 0) - dt);
    }

    if (en.state === 'squished') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) state.enemies.splice(i, 1);
      continue;
    }

    if (en.state === 'dead') {
      en.stateTimer -= dt;
      en.vy += 1050 * dt;
      en.x += en.vx * dt;
      en.y += en.vy * dt;
      if (en.stateTimer <= 0 || en.y > state.worldHeight + 100) {
        state.enemies.splice(i, 1);
      }
      continue;
    }

    // Activation distance optimization (keep near camera)
    if (en.kind !== 'lakitu' && (en.x < state.cameraX - 180 || en.x > state.cameraX + 680)) {
      if (en.kind === 'bullet_bill' || en.kind === 'cheep_flying') {
        state.enemies.splice(i, 1);
      }
      continue;
    }

    if (en.frozenTimer > 0) {
      en.frozenTimer -= dt;
      if (en.frozenTimer <= 0) {
        en.state = 'active';
        en.vx = en.facing * 65 * speedMult;
      }
    }

    if (!frozenAll && en.frozenTimer <= 0) {
      en.animTimer += dt;
      updateEnemyAI(state, en, dt, speedMult);
    }

    // Shell vs other enemies (KoopaGreen.as:439-495 sequential 500..8000 + 1UP streak)
    if (en.state === 'sliding_shell') {
      for (const other of state.enemies) {
        if (other.id === en.id || other.state === 'dead' || other.state === 'squished') continue;
        if (
          aabbOverlap(
            en.x - en.width / 2,
            en.y - en.height,
            en.width,
            en.height,
            other.x - other.width / 2,
            other.y - other.height,
            other.width,
            other.height
          )
        ) {
          en.shellCombo = (en.shellCombo ?? 0) + 1;
          spawnStarBurst(state, other.x, other.y - other.height / 2);
          if (en.shellCombo <= SHELL_KICK_SEQ_SCORES.length) {
            const pts = SHELL_KICK_SEQ_SCORES[en.shellCombo - 1];
            spawnScoreEffect(state, en.x, en.y - en.height, pts);
          } else {
            state.lives += 1;
            soundManager.playSound('1up');
            spawnScoreEffect(state, en.x, en.y - en.height, 0, '1UP');
          }
          damageEnemy(state, other, 999999, ['pierce_armor', 'explosive'], en.x, 'other', true);
        }
      }
    } else if (
      en.state === 'active' &&
      en.gravityAffected &&
      en.vy === 0 &&
      en.vx !== 0 &&
      !en.winged &&
      !en.kind.startsWith('piranha') &&
      en.kind !== 'podoboo' &&
      en.kind !== 'icicle' &&
      en.kind !== 'cheep_flying'
    ) {
      // Enemy.as:524-535 active grounded walkers reverse horizontally on contact
      for (let j = i - 1; j >= 0; j--) {
        const other = state.enemies[j];
        if (
          other.state === 'dead' ||
          other.state === 'squished' ||
          other.state === 'sliding_shell' ||
          other.kind.startsWith('piranha') ||
          other.kind === 'podoboo' ||
          other.kind === 'icicle' ||
          other.kind === 'cheep_flying' ||
          other.kind === 'bullet_bill' ||
          other.kind === 'lakitu'
        ) {
          continue;
        }
        if (
          aabbOverlap(
            en.x - en.width / 2,
            en.y - en.height,
            en.width,
            en.height,
            other.x - other.width / 2,
            other.y - other.height,
            other.width,
            other.height
          )
        ) {
          const enLeftOfOther = en.x <= other.x;
          if ((enLeftOfOther && en.vx > 0) || (!enLeftOfOther && en.vx < 0)) {
            en.vx = -en.vx;
            en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
          }
          if (other.state === 'active' && other.vx !== 0) {
            if ((enLeftOfOther && other.vx < 0) || (!enLeftOfOther && other.vx > 0)) {
              other.vx = -other.vx;
              other.facing = (other.vx >= 0 ? 1 : -1) as -1 | 1;
            }
          }
        }
      }
    }

    // Player vs Enemy Collision (PiranhaGreen.as:123 & HammerBro.as:86 flying ignore player while hidden/emerging)
    if (
      !p.dead &&
      !p.goalState &&
      !p.pipeState &&
      !(en.kind.startsWith('piranha') && (en.piranhaState === 'below' || (en.piranhaOffset ?? 0) < 4)) &&
      !en.hammerBroFlying
    ) {
      const bounds = cycleBounds;
      if (
        aabbOverlap(
          bounds.left,
          bounds.top,
          bounds.right - bounds.left,
          bounds.bottom - bounds.top,
          en.x - en.width / 2,
          en.y - en.height,
          en.width,
          en.height
        )
      ) {
        if (p.starTimer > 0 || state.activeCheats?.invincible) {
          damageEnemy(state, en, 999999, ['star', 'pierce_armor', 'explosive'], p.x);
          spawnStarBurst(state, en.x, en.y - en.height / 2);
          continue;
        }

        // KoopaGreen.as:239, 426 NO_HIT_SHELL_TMR (0.25s) prevents kicked shell re-hit/damage
        if ((en.state === 'sliding_shell' || en.state === 'shell') && (en.noHitShellTimer ?? 0) > 0) {
          continue;
        }

        // Frozen enemies act safely as solid platforms
        const floorOriented = p.type !== 'sophia' || getSophiaGeometry(p).orientation === 'floor';
        if (en.state === 'frozen') {
          if (floorOriented && cycleVy >= 0 && bounds.bottom <= en.y - en.height + 16) {
            p.y = en.y - en.height;
            p.vy = 0;
            p.onGround = true;
          }
          continue;
        }

        // Stopped Koopa/Beetle shell kick (KoopaGreen.as:398-426, ScoreValue.as:69-72)
        if (en.state === 'shell') {
          const kickDir = p.x < en.x ? 1 : -1;
          const stage = en.shellStage ?? (en.stateTimer > 1.15 ? 1 : en.stateTimer > 0.25 ? 2 : 3);
          const kickPts = stage === 3 ? 1000 : stage === 2 || p.stompCombo > 0 ? 500 : 400;
          const kickSpeed = en.vy !== 0 ? 190 : en.shellSpeed || 360;
          en.state = 'sliding_shell';
          en.vx = kickDir * kickSpeed;
          en.facing = kickDir;
          en.noHitShellTimer = 0.25;
          en.shellStage = 1;
          en.shellCombo = 0;
          en.x += kickDir * 10;
          soundManager.playSound('kick');
          spawnStarBurst(state, en.x, en.y - en.height / 2);
          spawnScoreEffect(state, en.x, en.y - 24, kickPts);
          continue;
        }

        // Contact-attack & stomp check with AS3 STOMP_PADDING = 15
        const playerFalling = cycleVy >= 0 && floorOriented;
        const prevBottom = bounds.bottom - cycleVy * dt;
        const prevTop = bounds.top - cycleVy * dt;
        const enemyTop = en.y - en.height;
        const playerAbove = prevBottom <= enemyTop + Math.max(15, en.height * 0.45);
        const playerBelow = prevTop >= en.y - Math.max(15, en.height * 0.45);

        // Link.as:1085-1120 downward/upward thrust contact attack
        const linkDownThrust =
          p.type === 'link' &&
          playerAbove &&
          !p.onGround &&
          !p.climbingVine &&
          (p.linkThrust === 'down' || (p.attackTimer > 0 && p.aimY > 0));
        const linkUpThrust =
          p.type === 'link' &&
          playerBelow &&
          !p.onGround &&
          !p.climbingVine &&
          (p.linkThrust === 'up' || (p.attackTimer > 0 && p.aimY < 0));

        if (linkDownThrust || linkUpThrust) {
          const isZelda = p.skinNum === 7 || p.skinNum === 15 || p.skinNum === 17;
          const baseSwordDmg = hasCharUpgrade(p, 'UPG_magicSword')
            ? isZelda ? 350 : 400
            : p.powerTier >= 1
              ? isZelda ? 225 : 275
              : isZelda ? 150 : 200;
          damageEnemy(state, en, baseSwordDmg, ['pierce_armor'], p.x);
          if (linkDownThrust) {
            p.vy = -(CHAR_META.link.bouncePower ?? 325);
            cycleSnapTopY = cycleSnapTopY === undefined ? enemyTop : Math.min(cycleSnapTopY, enemyTop);
            p.onGround = false;
          } else if (p.vy < 0) {
            p.vy = 0;
          }
          continue;
        }

        // Samus.as:554 Screw Attack contact kill (excludes Bowser)
        if (
          p.type === 'samus' &&
          !p.morphBall &&
          !p.onGround &&
          hasCharUpgrade(p, 'UPG_screwAttack') &&
          p.jumpSpinTimer > 0 &&
          en.kind !== 'bowser' &&
          en.kind !== 'bowser_fake'
        ) {
          damageEnemy(state, en, 999999, ['pierce_armor', 'pierce_always'], p.x);
          continue;
        }

        // MegaManBase.as:1685 Charge Kick active attackSlide
        if ((p.type === 'megaman' || p.type === 'bass') && p.attackSlide && p.slideTimer > 0) {
          damageEnemy(state, en, 350, ['pierce_armor'], p.x);
          continue;
        }

        // Ryu.as:704 Jump Slash contact attack
        if (p.type === 'ryu' && p.jumpSlashActive && !p.onGround) {
          damageEnemy(state, en, 800, ['pierce_armor'], p.x);
          continue;
        }

        if (playerFalling && playerAbove) {
          if (!canHeroStomp(state) || !isEnemyStompable(state, en)) {
            damagePlayer(state, en.x);
          } else {
            p.vy = -(CHAR_META[p.type].bouncePower ?? 430);
            cycleSnapTopY = cycleSnapTopY === undefined ? enemyTop : Math.min(cycleSnapTopY, enemyTop);
            p.onGround = false;

            const isBulletBill = en.kind === 'bullet_bill';
            const doubleStomp = Boolean(
              p.stompedEnemyThisCycle && (en.kind === 'goomba' || en.kind === 'beetle')
            );
            if (!isBulletBill) {
              p.stompCombo += 1;
              p.stompedEnemyThisCycle = true;
            }
            if (state.mode !== 'title') {
              state.statDeltas = state.statDeltas || {};
              state.statDeltas.enemiesStomped = (state.statDeltas.enemiesStomped ?? 0) + 1;
            }

            soundManager.playSound('stomp');
            const seqIdx = p.stompCombo - 1;
            const isMaxOneUp = !isBulletBill && p.stompCombo >= STOMP_SEQ_SCORES.length + 1;
            if (isMaxOneUp) {
              state.lives += 1;
              soundManager.playSound('1up');
              spawnScoreEffect(state, en.x, en.y - en.height, 0, '1UP');
            } else {
              const seqPts =
                p.stompCombo > 0 && seqIdx < STOMP_SEQ_SCORES.length
                  ? STOMP_SEQ_SCORES[seqIdx]
                  : -1;
              let stompPts = Math.max(seqPts, getEnemyStompScore(en));
              if (doubleStomp && 400 > stompPts) {
                stompPts = 400;
              }
              spawnScoreEffect(state, en.x, en.y - en.height, stompPts);
            }

            if (en.winged) {
              en.winged = false;
              en.kind = en.kind === 'parakoopa_red' ? 'koopa_red' : 'koopa_green';
              const dim = getEnemyDimensions(en.kind);
              en.width = dim.width;
              en.height = dim.height;
              en.gravityAffected = true;
              en.vx = en.facing * 65 * speedMult;
            } else if (en.kind === 'goomba' || en.kind === 'fly' || en.kind === 'barrel') {
              en.state = 'squished';
              en.stateTimer = 0.35;
              en.vx = 0;
              recordEnemyDefeatedStats(state, en);
            } else if (
              en.kind === 'koopa_green' ||
              en.kind === 'koopa_red' ||
              en.kind === 'beetle'
            ) {
              const dim = getEnemyDimensions(en.kind);
              en.state = 'shell';
              en.vx = 0;
              en.height = dim.shellHeight ?? 26;
              en.stateTimer = 4.95; // 3.8s + 0.9s + 0.25s AS3 SHELL_TMR_1..3
              en.shellStage = 1;
              en.noHitShellTimer = 0;
              en.shellCombo = 0;
            } else if (en.kind === 'crab' && en.hp > 400) {
              damageEnemy(state, en, 200, ['pierce_armor'], p.x, 'other', true);
            } else if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
              damageEnemy(state, en, 1000, ['pierce_armor'], p.x, 'other', true);
            } else {
              damageEnemy(state, en, en.hp, ['pierce_armor'], p.x, 'other', true);
            }
          }
        } else {
          damagePlayer(state, en.x);
        }
      }
    }
  }
  if (cycleSnapTopY !== undefined && p.y > cycleSnapTopY) {
    p.y = cycleSnapTopY;
  }
}

function updateEnemyAI(state: GameState, en: EnemyEntity, dt: number, speedMult: number): void {
  const p = state.player;

  if (en.kind.startsWith('piranha')) {
    const isRed = en.kind === 'piranha_red' || en.kind === 'piranha_red_down';
    const upsideDown = Boolean(en.upsideDown);
    const PIR_HEIGHT = 46;
    const Y_SPEED = 75;
    let offset = en.piranhaOffset ?? 0;
    let pState = en.piranhaState ?? 'below';

    if (pState === 'below') {
      en.shootTimer = Math.max(0, en.shootTimer - dt);
      if (en.shootTimer <= 0) {
        const stopRiseDist = isRed ? TILE_SIZE * 1.4 : TILE_SIZE * 2;
        const stopRiseY = upsideDown ? en.baseY + TILE_SIZE * 10 : en.baseY - TILE_SIZE * 12;
        const nearHoriz = Math.abs(p.x - en.x) < stopRiseDist;
        const inVertBand = upsideDown ? p.y < stopRiseY : p.y > stopRiseY;
        const onTopOfPipe =
          !upsideDown &&
          p.x + p.width / 2 > en.x - TILE_SIZE &&
          p.x - p.width / 2 < en.x + TILE_SIZE &&
          p.y <= en.baseY;
        if (!(nearHoriz && inVertBand) && !onTopOfPipe) {
          pState = 'rise';
          en.facing = (p.x >= en.x ? 1 : -1) as -1 | 1;
        }
      }
    } else if (pState === 'rise') {
      offset += Y_SPEED * dt;
      if (offset >= PIR_HEIGHT) {
        offset = PIR_HEIGHT;
        pState = 'above';
        en.shootTimer = 1.0;
      }
    } else if (pState === 'above') {
      en.shootTimer -= dt;
      if (en.shootTimer <= 0) {
        pState = 'lower';
      }
    } else if (pState === 'lower') {
      offset -= Y_SPEED * dt;
      if (offset <= 0) {
        offset = 0;
        pState = 'below';
        en.shootTimer = 1.0;
      }
    }

    en.piranhaState = pState;
    en.piranhaOffset = offset;
    en.y = upsideDown ? en.baseY - (PIR_HEIGHT - offset) : en.baseY + (PIR_HEIGHT - offset);
    return;
  }

  if (en.kind === 'icicle') {
    if (!en.gravityAffected) {
      const col = Math.floor(en.x / TILE_SIZE);
      const aboveRow = Math.floor((en.y - en.height - 8) / TILE_SIZE);
      const ceilingBroken = aboveRow >= 0 && !isSolidAt(state, col, aboveRow);
      if (p.x > en.x - TILE_SIZE * 3 || ceilingBroken) {
        en.gravityAffected = true;
        en.vy = 20;
      }
      return;
    }
    en.vy = Math.min(480, en.vy + 400 * dt); // Icicle.as GRAVITY = 400
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (isSolidAt(state, col, footRow)) {
      spawnExplosion(state, en.x, en.y - 8, '#BAE6FD');
      en.state = 'dead';
      en.stateTimer = 0;
    } else if (en.y > state.worldHeight + 60) {
      en.state = 'dead';
      en.stateTimer = 0;
    }
    return;
  }

  if (en.kind === 'fly') {
    const onFloor =
      en.vy === 0 &&
      isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y + 2) / TILE_SIZE));
    if (onFloor) {
      en.vx = 0;
      en.jumpTimer -= dt;
      if (en.jumpTimer <= 0) {
        en.jumpTimer = 0.15;
        en.facing = (p.x >= en.x ? 1 : -1) as -1 | 1;
        en.vx = en.facing * 65 * 1.25 * speedMult; // Fly.as WALK_SPEED_MULTIPLIER = 1.25
        en.vy = -240; // Fly.as VERTICAL_JUMP_POWER = 240
        en.baseY = en.y;
      }
    } else {
      if (en.y > en.baseY) {
        en.vx *= Math.pow(0.1, dt); // Fly.as FRICTION_X = 0.1
      }
      en.x += en.vx * dt;
      en.vy = Math.min(500, en.vy + 560 * dt); // Fly.as GRAVITY = 560
      en.y += en.vy * dt;
      const footRow = Math.floor(en.y / TILE_SIZE);
      const col = Math.floor(en.x / TILE_SIZE);
      if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
        en.y = footRow * TILE_SIZE;
        en.vy = 0;
        en.vx = 0;
        en.jumpTimer = 0.15;
      }
    }
    return;
  }

  if (en.kind === 'fire_enemy') {
    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 0.25; // FireEnemy.as changeDirectionTimer = 250ms
      const r = Math.random();
      if (r < 0.33) {
        en.vx = -65 * speedMult;
        en.facing = -1;
      } else if (r < 0.66) {
        en.vx = 65 * speedMult;
        en.facing = 1;
      } else {
        en.vx = 0;
      }
    }
    en.x += en.vx * dt;
    if (en.vx !== 0) {
      const dirSign = Math.sign(en.vx);
      const wallCol = Math.floor((en.x + dirSign * (en.width / 2 + 2)) / TILE_SIZE);
      const midRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
      if (isSolidAt(state, wallCol, midRow)) {
        en.vx = -en.vx;
        en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
      }
    }
    en.vy = Math.min(620, en.vy + (en.gravity ?? 1180) * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, Math.floor(en.x / TILE_SIZE), footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
      en.gravity = undefined;
    }
    return;
  }

  if (en.kind === 'crab') {
    const isAngry = Boolean(en.angry || en.hp <= 400);
    if (isAngry && !en.angry) {
      en.angry = true;
    }
    const angryMult = isAngry ? 1.66 : 1; // Crab.as ANGRY_SPEED_MULTIPLIER = 1.66
    const targetSpeed = 65 * angryMult * speedMult;
    if (en.vx === 0) en.vx = en.facing * targetSpeed;
    en.vx = Math.sign(en.vx) * targetSpeed;
  }

  if (en.kind === 'podoboo') {
    const t = en.animTimer % 2.4;
    if (t < 1.4) {
      const norm = (t - 0.7) / 0.7;
      en.y = en.baseY - 190 * (1 - norm * norm);
      en.vy = norm > 0 ? 1 : -1;
    } else {
      en.y = en.baseY + 48;
    }
    return;
  }

  if (en.kind === 'blooper') {
    const MAX_BOTTOM_Y = 480 - TILE_SIZE * 3.5; // 368px per Bloopa.as:28
    const MIN_TOP_Y = state.cameraY + TILE_SIZE * 4; // 128px per Bloopa.as:112
    en.shootTimer -= dt;
    if (en.shootTimer <= 0 && (p.y < en.y || en.y > MAX_BOTTOM_Y)) {
      en.shootTimer = 0.85;
      en.vy = -175;
      en.facing = p.x < en.x ? -1 : 1;
      en.vx = en.facing * 95 * speedMult;
    } else if (en.vy >= 0) {
      en.vy = Math.min(80, en.vy + 220 * dt);
    } else {
      en.vy = Math.min(80, en.vy + 260 * dt);
    }
    en.x += en.vx * dt;
    en.y = Math.max(MIN_TOP_Y, Math.min(MAX_BOTTOM_Y + 24, en.y + en.vy * dt));
    en.vx *= Math.pow(0.15, dt);
    return;
  }

  if (en.kind === 'cheep_slow' || en.kind === 'cheep_fast') {
    en.x += en.vx * speedMult * dt;
    en.y = en.baseY + Math.sin(en.animTimer * 3.5) * 14;
    return;
  }

  if (en.kind === 'cheep_flying') {
    en.x += en.vx * dt;
    en.vy += 640 * dt;
    en.y += en.vy * dt;
    if (en.y > state.worldHeight + 48) {
      en.state = 'dead';
      en.stateTimer = 0;
    }
    return;
  }

  if (en.kind === 'lakitu') {
    const targetX = p.x + p.facing * 44;
    const dx = targetX - en.x;
    en.vx += Math.sign(dx) * 320 * dt;
    const maxSpd = 200 * speedMult;
    en.vx = Math.max(-maxSpd, Math.min(maxSpd, en.vx));
    en.x += en.vx * dt;
    en.y = state.cameraY + 84 + Math.sin(en.animTimer * 2.5) * 6;
    en.facing = p.x < en.x ? -1 : 1;

    if (p.x > en.baseY) {
      en.vx = -180;
      if (en.x < state.cameraX - 60) {
        en.state = 'dead';
        en.stateTimer = 0;
      }
      return;
    }

    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 3.2;
      const spinyCount = state.enemies.filter((e) => e.kind === 'spiny' && e.state === 'active').length;
      const spinyDim = getEnemyDimensions('spiny');
      const spinyHp = getEnemyMaxHp('spiny');
      if (spinyCount < 4) {
        state.enemies.push({
          id: nextUid('spn'),
          kind: 'spiny',
          x: en.x,
          y: en.y,
          vx: (p.x < en.x ? -1 : 1) * 45 * speedMult,
          vy: -160,
          width: spinyDim.width,
          height: spinyDim.height,
          facing: p.x < en.x ? -1 : 1,
          hp: spinyHp,
          maxHp: spinyHp,
          state: 'active',
          stateTimer: 1.0,
          frozenTimer: 0,
          hitFlashTimer: 0,
          animTimer: 0,
          baseX: en.x,
          baseY: en.y,
          winged: false,
          gravityAffected: true,
          shellSpeed: 0,
          shootTimer: 0,
          jumpTimer: 0,
          armored: true,
          fireImmune: false,
          scoreValue: 200,
        });
      }
    }
    return;
  }

  if (en.kind === 'parakoopa_red') {
    en.y = en.baseY + Math.sin(en.animTimer * 2.1) * 68;
    return;
  }

  if (en.kind === 'parakoopa_green_horiz') {
    en.x = en.baseX + Math.sin(en.animTimer * 1.8) * 76;
    en.facing = Math.cos(en.animTimer * 1.8) >= 0 ? 1 : -1;
    return;
  }

  if (en.kind === 'bullet_bill') {
    en.x += en.vx * dt;
    return;
  }

  if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
    if (state.axe?.triggered) {
      en.vx = 0;
      en.vy = 0;
      en.bowserFallingBridge = true;
      return;
    }
    if (
      en.kind === 'bowser' &&
      en.state !== 'dead' &&
      state.mode === 'playing' &&
      !p.dead &&
      !p.goalState &&
      en.x + en.width / 2 >= state.cameraX &&
      en.x - en.width / 2 <= state.cameraX + SCREEN_WIDTH
    ) {
      const isFinalWorld = state.levelId.startsWith('8-') || state.levelId.startsWith('13-');
      const bossTrack: 'BOSS' | 'FINAL_BOSS' = isFinalWorld ? 'FINAL_BOSS' : 'BOSS';
      state.bossBgmTrack = bossTrack;
      if (
        p.starTimer <= 0 &&
        soundManager.getBgmTrack() !== bossTrack &&
        soundManager.getBgmTrack() !== 'TIME_UP_WARNING'
      ) {
        soundManager.setBgm(bossTrack, state.hurryUp);
      }
    }

    const poorFactor = en.poorBowserFighter ? 0.65 : 1;
    const onFloor =
      en.vy === 0 &&
      isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y + 2) / TILE_SIZE));
    const isChasing = onFloor && p.x > en.x;

    if ((en.bowserAfterFireTimer ?? 0) > 0) {
      en.bowserAfterFireTimer = Math.max(0, (en.bowserAfterFireTimer ?? 0) - dt);
    }

    if (isChasing) {
      en.facing = 1;
      en.vx = 62 * poorFactor; // Bowser.as RUN_SPEED = 62
      en.bowserPrepareTimer = 0;
    } else {
      en.facing = -1;
      if (en.bowserPrepareTimer && en.bowserPrepareTimer > 0) {
        en.vx = 0;
      } else {
        if (en.vx === 0) en.vx = -30 * poorFactor;
        const maxWalk = 30 * poorFactor;
        en.vx = Math.max(-maxWalk, Math.min(maxWalk, en.vx));
      }
    }

    // Bowser.as fireball loop (FB_TMR 1.5..3.5s, FB_DEL_TMR 450ms windup, MAX_FIREBALLS_ON_SCREEN = 2)
    const shootsFire = en.bowserType !== 'Hammer';
    if (!isChasing && shootsFire) {
      if ((en.bowserPrepareTimer ?? 0) > 0) {
        en.bowserPrepareTimer = (en.bowserPrepareTimer ?? 0) - dt;
        if (en.bowserPrepareTimer <= 0) {
          en.bowserPrepareTimer = 0;
          const activeFires = state.projectiles.filter(
            (pr) => pr.owner === 'enemy' && pr.kind === 'bowser_fire'
          ).length;
          if (activeFires < 2) {
            soundManager.playSound('bowserFire');
            const fireX = en.x + en.facing * (en.width * 0.5 + 16);
            const fireY = en.y - en.height;
            const lanes = [en.y - TILE_SIZE * 0.5, en.y - TILE_SIZE * 1.5, en.y - TILE_SIZE * 2.5];
            const targetY = lanes[Math.floor(Math.random() * lanes.length)];
            spawnBowserFireSpark(state, fireX, fireY, en.kind === 'bowser_fake');
            state.projectiles.push({
              id: nextUid('bf'),
              owner: 'enemy',
              kind: 'bowser_fire',
              x: fireX,
              y: fireY,
              baseY: targetY,
              vx: en.facing * 160,
              vy: 0,
              width: 32,
              height: 16,
              damage: 1,
              facing: en.facing,
              age: 0,
              maxAge: 3.4,
              bounces: 0,
              gravityScale: 0,
              properties: ['fire'],
            });
          }
          en.bowserAfterFireTimer = 0.3;
          en.vx = (Math.random() < 0.4 ? -30 : 30) * poorFactor;
        }
      } else {
        const activeFires = state.projectiles.filter(
          (pr) => pr.owner === 'enemy' && pr.kind === 'bowser_fire'
        ).length;
        if (activeFires < 2) {
          en.shootTimer -= dt;
          if (en.shootTimer <= 0 || en.bowserFirstFire) {
            en.bowserFirstFire = false;
            en.shootTimer = (1.5 + Math.random() * 2.0) * (en.poorBowserFighter ? 1.4 : 1);
            en.bowserPrepareTimer = 0.45;
            en.vx = 0;
          }
        }
      }
    }

    // Bowser.as hammer loop (0.04..0.20s, MAX_HAMMERS_ON_SCREEN = 6)
    const throwsHammers = en.bowserType === 'Hammer' || en.bowserType === 'FireballHammer';
    if (!isChasing && throwsHammers) {
      en.bowserHammerTimer = (en.bowserHammerTimer ?? 0.12) - dt;
      if (en.bowserHammerTimer <= 0) {
        en.bowserHammerTimer = (0.04 + Math.random() * 0.16) * (en.poorBowserFighter ? 1.4 : 1);
        const activeHammers = state.projectiles.filter(
          (pr) => pr.owner === 'enemy' && String(pr.id ?? '').startsWith('bh')
        ).length;
        if (activeHammers < 6) {
          soundManager.playSound('axe');
          state.projectiles.push({
            id: nextUid('bh'),
            owner: 'enemy',
            kind: 'enemy_hammer',
            x: en.x + en.facing * en.width * 0.75,
            y: en.y - en.height * 1.2,
            vx: en.facing * 120,
            vy: -200,
            width: 18,
            height: 18,
            damage: 1,
            facing: en.facing,
            age: 0,
            maxAge: 2.5,
            bounces: 0,
            gravityScale: 500 / 1200,
            properties: ['deflectable'],
          });
        }
      }
    }

    // Bowser.as jumpPwr = 280, JUMP_TMR 0.4..3.0s
    if (onFloor) {
      en.jumpTimer -= dt;
      if (en.jumpTimer <= 0) {
        en.jumpTimer = (0.4 + Math.random() * 2.6) * (en.poorBowserFighter ? 1.3 : 1);
        if (!isChasing) {
          en.vy = -280;
        }
      }
    }

    en.x += en.vx * dt;
    const xMin = en.bowserXMin ?? en.baseX - TILE_SIZE * 7;
    const xMax = en.bowserXMax ?? en.baseX + TILE_SIZE;
    if (en.x - en.width / 2 <= xMin) {
      en.x = xMin + en.width / 2;
      if (en.vx < 0) en.vx = -en.vx;
    } else if (en.x + en.width / 2 >= xMax) {
      en.x = xMax - en.width / 2;
      if (en.vx > 0) en.vx = isChasing ? 0 : -en.vx;
    }

    en.vy += 900 * dt;
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy > 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
    }
    return;
  }

  if (en.kind === 'hammer_bro' || en.kind === 'hammer_bro_chase') {
    const isEvil = Boolean(state.activeCheats?.evilHammerBros);
    const chaseSpd = 65 * speedMult;
    const WALK_SPEED = 30 * speedMult;
    if (en.animTimer >= 27) en.hammerBroChase = true;
    const isChaseMode = Boolean(en.hammerBroChase || en.kind === 'hammer_bro_chase');
    const inUndergroundOrCastle =
      state.areaType === 'underGround' || state.areaType === 'pipeBonus' || state.areaType === 'castle';

    const onFloor =
      en.vy === 0 &&
      !en.hammerBroPassThrough &&
      isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y + 2) / TILE_SIZE));

    if (en.hammerBroFlying) {
      en.x += en.vx * dt;
      en.vy = Math.min(500, en.vy + 1250 * dt);
      en.y += en.vy * dt;
      const footRow = Math.floor(en.y / TILE_SIZE);
      const col = Math.floor(en.x / TILE_SIZE);
      if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
        en.y = footRow * TILE_SIZE;
        en.vy = 0;
        en.hammerBroFlying = false;
        en.hammerBroWalkLeft = en.x - TILE_SIZE * 0.5;
        en.hammerBroWalkRight = en.x + TILE_SIZE * 0.5;
      }
      return;
    }

    en.facing = (p.x < en.x ? -1 : 1) as -1 | 1;

    // Horizontal motion: HammerBro.as WALK_SPEED=30 oscillation ±0.5*TILE_SIZE vs chaseSpeed
    const pRightEdge = p.x + p.width / 2;
    const pLeftEdge = p.x - p.width / 2;
    let activelyChasing = false;
    if (pRightEdge < en.x) {
      if (isChaseMode || isEvil) {
        en.vx = -chaseSpd * (isEvil ? 1.15 : 1);
        activelyChasing = true;
      }
    } else if (pLeftEdge > en.x) {
      if (isEvil) {
        en.vx = chaseSpd * 1.15;
        activelyChasing = true;
      } else if (isChaseMode) {
        en.hammerBroWalkLeft = en.x - TILE_SIZE * 0.5;
        en.hammerBroWalkRight = en.x + TILE_SIZE * 0.5;
      }
    } else if (isEvil) {
      en.vx = 0;
      activelyChasing = true;
    }

    if (!activelyChasing) {
      const wLeft = en.hammerBroWalkLeft ?? en.baseX - TILE_SIZE * 0.5;
      const wRight = en.hammerBroWalkRight ?? en.baseX + TILE_SIZE * 0.5;
      if (en.vx === 0) en.vx = WALK_SPEED;
      en.vx = Math.max(-WALK_SPEED, Math.min(WALK_SPEED, en.vx));
      en.x += en.vx * dt;
      if (en.x < wLeft) {
        en.x = wLeft;
        en.vx = Math.abs(WALK_SPEED);
      } else if (en.x > wRight) {
        en.x = wRight;
        en.vx = -Math.abs(WALK_SPEED);
      }
    } else {
      en.x += en.vx * dt;
    }

    // Wall horizontal clamp
    if (en.vx !== 0) {
      const dirSign = Math.sign(en.vx);
      const wallCol = Math.floor((en.x + dirSign * (en.width / 2 + 1)) / TILE_SIZE);
      const midRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
      if (isSolidAt(state, wallCol, midRow)) {
        en.x = dirSign > 0 ? wallCol * TILE_SIZE - en.width / 2 - 0.5 : (wallCol + 1) * TILE_SIZE + en.width / 2 + 0.5;
        en.vx = -en.vx;
      }
    }

    // Jumping (jumpPwr = 625, smallJumpPwr = 200, gravity = 1250, jumpTimer 0.6..2.0s)
    if (onFloor) {
      en.hammerBroJumped = false;
      en.hammerBroPassThrough = false;
      en.jumpTimer -= dt;
      if (en.jumpTimer <= 0) {
        en.jumpTimer = isEvil ? 0.5 + Math.random() * 0.8 : 0.6 + Math.random() * 1.4;
        const footRowBelow = Math.floor((en.y + 2) / TILE_SIZE);
        const groundBelow = state.tiles[footRowBelow]?.[Math.floor(en.x / TILE_SIZE)];
        const impassableBelow = Boolean(groundBelow && groundBelow.kind !== 'brick');
        const atBottomBand = en.y >= state.worldHeight - TILE_SIZE * 2;
        const atTopBand = en.y <= TILE_SIZE * 5;
        const doHigh =
          atBottomBand || inUndergroundOrCastle || impassableBelow
            ? true
            : atTopBand
              ? false
              : Math.random() >= 0.5;
        en.vy = doHigh ? -625 : -200;
        en.hammerBroHighJump = doHigh;
        en.hammerBroJumped = true;
        en.hammerBroJumpStartY = en.y;
      }
    }

    if (en.hammerBroHighJump && en.vy < 0) {
      en.hammerBroPassThrough = true;
    } else if (!en.hammerBroHighJump && en.hammerBroJumped && en.vy > 0) {
      en.hammerBroPassThrough = true;
    } else {
      en.hammerBroPassThrough = false;
    }
    if (
      (en.hammerBroJumpStartY !== undefined && en.y - en.hammerBroJumpStartY > TILE_SIZE * 2) ||
      en.y > state.worldHeight - TILE_SIZE * 2.9 ||
      inUndergroundOrCastle
    ) {
      en.hammerBroPassThrough = false;
    }

    en.vy = Math.min(500, en.vy + 1250 * dt);
    en.y += en.vy * dt;
    if (!en.hammerBroPassThrough && en.vy >= 0) {
      const footRow = Math.floor(en.y / TILE_SIZE);
      const col = Math.floor(en.x / TILE_SIZE);
      if (isSolidAt(state, col, footRow)) {
        en.y = footRow * TILE_SIZE;
        en.vy = 0;
      }
    }
    if (en.y > state.worldHeight + 80) {
      en.state = 'dead';
      en.stateTimer = 0;
    }

    // Throwing: HAMMER_TMR (0.3..1.2s) -> 250ms throw windup -> Hammer(120, -200, g=500)
    if ((en.hammerBroWindupTimer ?? 0) > 0) {
      en.hammerBroWindupTimer = (en.hammerBroWindupTimer ?? 0) - dt;
      if (en.hammerBroWindupTimer <= 0) {
        en.hammerBroWindupTimer = 0;
        soundManager.playSound('axe');
        state.projectiles.push({
          id: nextUid('eh'),
          owner: 'enemy',
          kind: 'enemy_hammer',
          x: en.x + en.facing * en.width * 0.75,
          y: en.y - en.height * 1.2,
          vx: en.facing * (isEvil ? 185 : 120),
          vy: -200,
          width: 18,
          height: 18,
          damage: 1,
          facing: en.facing,
          age: 0,
          maxAge: 2.5,
          bounces: 0,
          gravityScale: 500 / 1200,
          properties: ['deflectable'],
        });
      }
    } else {
      en.shootTimer -= dt;
      if (en.shootTimer <= 0) {
        en.shootTimer = isEvil ? 0.25 + Math.random() * 0.45 : 0.3 + Math.random() * 0.9;
        en.hammerBroWindupTimer = 0.25;
      }
    }
    return;
  }

  // Standard grounded walkers, SpikeTop, Crab, Barrel & Shells
  if (en.kind === 'spiny' && en.stateTimer > 0) {
    en.stateTimer = Math.max(0, en.stateTimer - dt);
  }

  if (en.state === 'shell') {
    en.stateTimer -= dt;
    en.shellStage = en.stateTimer > 1.15 ? 1 : en.stateTimer > 0.25 ? 2 : 3;
    if (en.stateTimer <= 0) {
      const dim = getEnemyDimensions(en.kind);
      en.state = 'active';
      en.shellStage = undefined;
      en.height = dim.height;
      en.vx = en.facing * 65 * speedMult;
    }
  } else {
    if (en.state === 'sliding_shell' && en.vx !== 0) {
      const dirSign = en.vx >= 0 ? 1 : -1;
      const onFloor = en.vy === 0 && isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y + 2) / TILE_SIZE));
      en.vx = dirSign * (onFloor ? en.shellSpeed || 360 : 190);
    }
    en.x += en.vx * (en.state === 'sliding_shell' ? 1 : speedMult) * dt;
    if (en.vx !== 0) {
      const dirSign = Math.sign(en.vx);
      const edgeX = en.x + dirSign * (en.width / 2 + 1);
      const wallCol = Math.floor(edgeX / TILE_SIZE);
      const topRow = Math.floor((en.y - en.height + 2) / TILE_SIZE);
      const botRow = Math.floor((en.y - 2) / TILE_SIZE);

      let hitWallRow = -1;
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, wallCol, r)) {
          hitWallRow = r;
          break;
        }
      }

      if (hitWallRow >= 0) {
        en.x =
          dirSign > 0
            ? wallCol * TILE_SIZE - en.width / 2 - 0.5
            : (wallCol + 1) * TILE_SIZE + en.width / 2 + 0.5;
        const struckTile = state.tiles[hitWallRow]?.[wallCol];
        if (en.state === 'sliding_shell' && (struckTile?.kind === 'brick' || struckTile?.kind === 'qblock')) {
          hitBlockFromBelow(state, wallCol, hitWallRow, true);
        }
        en.vx = -en.vx;
        en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
        if (en.state === 'sliding_shell') {
          spawnStarBurst(state, en.x + dirSign * (en.width / 2), en.y - en.height / 2);
          soundManager.playSound('bump');
        }
      } else if (en.kind === 'koopa_red' && en.state === 'active' && en.vy === 0) {
        const footRow = Math.floor((en.y + 4) / TILE_SIZE);
        const centerCol = Math.floor(en.x / TILE_SIZE);
        if (isSolidAt(state, centerCol, footRow) && !isSolidAt(state, wallCol, footRow)) {
          en.vx = -en.vx;
          en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
        }
      }
    }
  }

  if (en.gravityAffected) {
    const wasFalling = en.prevOnGround === false;
    en.vy = Math.min(620, en.vy + (en.gravity ?? 1180) * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    const groundedNow = en.vy >= 0 && isSolidAt(state, col, footRow);
    if (groundedNow) {
      en.y = footRow * TILE_SIZE;
      en.gravity = undefined;
      if (en.kind === 'spiny' && en.stateTimer > 0) {
        en.stateTimer = 0;
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65 * speedMult;
      } else if (en.kind === 'spiketop' && wasFalling && !en.bounced) {
        // SpikeTop.as:46-57 turn toward player when landing after falling (unless bounced)
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65 * speedMult;
      } else if (en.kind === 'crab' && wasFalling && !en.bounced && (en.angry || en.hp <= 400)) {
        // Crab.as:89-95 angry crab turns toward player when landing from a fall
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65 * 1.66 * speedMult;
      }
      en.bounced = false;
      en.prevOnGround = true;
      en.vy = en.kind === 'parakoopa_green' ? -360 : en.kind === 'barrel' ? -150 : 0;
    } else {
      en.prevOnGround = false;
    }
    if (en.y > state.worldHeight + 80) {
      en.state = 'dead';
      en.stateTimer = 0;
    }
  }
}
