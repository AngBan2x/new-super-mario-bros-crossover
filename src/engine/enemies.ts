/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { EnemyEntity, GameState, ItemDropRateOption, StatusPropertyTag } from '../types';
import { soundManager } from '../utils/audio';
import { spawnExplosion, spawnScoreEffect, spawnSophiaExplosion, spawnStarBurst } from './effects';
import { getEnemyDimensions, getEnemyMaxHp, nextUid } from './levels';
import { aabbOverlap, damagePlayer, getHeroCollisionBounds, hitBlockFromBelow, isSolidAt } from './physics';
import { getSophiaGeometry } from './sophia';
import { createSophiaAmmoPickup, spawnSophiaAmmoDrop } from './sophiaDrops';
import { hasCharUpgrade } from './upgrades';

export { createSophiaAmmoPickup, spawnSophiaAmmoDrop };

const SHELL_KICK_SEQ_SCORES = [500, 800, 1000, 2000, 4000, 5000, 8000] as const;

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
    soundManager.playSound('bump');
    return;
  }

  if (enemy.kind === 'crab' && enemy.hp > 400 && dmg < 999999 && !properties.includes('star')) {
    enemy.hp = Math.min(400, Math.max(1, enemy.hp - dmg));
    enemy.hitFlashTimer = 0.14;
    const speed = 65 * 1.66 * getEnemySpeedFactor(state);
    enemy.facing = state.player.x < enemy.x ? -1 : 1;
    enemy.vx = enemy.facing * speed;
    soundManager.playSound(source === 'sophia' ? 'sophiaHitEnemy' : 'enemyHit');
    return;
  }

  enemy.hp -= dmg;
  enemy.hitFlashTimer = 0.14;
  soundManager.playSound(source === 'sophia' ? 'sophiaHitEnemy' : 'enemyHit');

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
    soundManager.playSound(enemy.kind === 'bowser' || enemy.kind === 'bowser_fake' ? 'bowserFall' : 'kick');
    if (!suppressScore) {
      spawnScoreEffect(state, enemy.x, enemy.y - enemy.height, enemy.scoreValue);
    }
    if (state.player.type === 'sophia') {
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

  // Spawner Zones (Bullet Bill blasters & Lakitu/Cheep/BowserFire zones)
  if (!frozenAll) {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const tile = state.tiles[r][c];
        if (tile.token === 'groundBillBlasterTop') {
          const tx = c * TILE_SIZE + 16;
          const ty = r * TILE_SIZE + 28;
          if (Math.abs(tx - p.x) > 48 && Math.abs(tx - p.x) < 360) {
            if (tile.blasterCooldown === undefined) tile.blasterCooldown = 2.6 + Math.random();
            tile.blasterCooldown -= dt;
            if (tile.blasterCooldown <= 0) {
              tile.blasterCooldown = 3.2;
              const dir = p.x < tx ? -1 : 1;
              const bbDim = getEnemyDimensions('bullet_bill');
              const bbHp = getEnemyMaxHp('bullet_bill');
              soundManager.playSound('bulletCannon');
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
              vx: -210,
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

    // Player vs Enemy Collision
    if (!p.dead && !p.goalState && !p.pipeState) {
      const bounds = getHeroCollisionBounds(p);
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
          if (floorOriented && p.vy >= 0 && bounds.bottom <= en.y - en.height + 16) {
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

        // Stomp check with AS3 STOMP_PADDING = 15
        const playerFalling = p.vy >= 0 && floorOriented;
        const prevBottom = bounds.bottom - p.vy * dt;
        const enemyTop = en.y - en.height;
        const playerAbove = prevBottom <= enemyTop + Math.max(15, en.height * 0.45);
        const stompImmune =
          !state.activeCheats?.everyoneCanStomp &&
          (en.kind.startsWith('piranha') ||
            en.kind === 'spiny' ||
            en.kind === 'spiketop' ||
            en.kind === 'crab' ||
            en.kind === 'podoboo' ||
            en.kind === 'fire_enemy' ||
            en.kind === 'bowser' ||
            en.kind === 'bowser_fake' ||
            en.kind === 'icicle');

        if (playerFalling && playerAbove) {
          if (stompImmune) {
            if (p.type === 'link' && p.attackTimer > 0) {
              p.vy = -(CHAR_META[p.type].bouncePower ?? 325);
            } else {
              damagePlayer(state, en.x);
            }
          } else {
            p.vy = -430;
            p.onGround = false;
            p.stompCombo += 1;
            state.statDeltas = state.statDeltas || {};
            state.statDeltas.enemiesStomped = (state.statDeltas.enemiesStomped ?? 0) + 1;
            const comboPts = Math.min(8000, 100 * Math.pow(2, p.stompCombo - 1));
            soundManager.playSound('stomp');

            if (en.winged) {
              en.winged = false;
              en.kind = en.kind === 'parakoopa_red' ? 'koopa_red' : 'koopa_green';
              const dim = getEnemyDimensions(en.kind);
              en.width = dim.width;
              en.height = dim.height;
              en.gravityAffected = true;
              en.vx = en.facing * 65 * speedMult;
              spawnScoreEffect(state, en.x, en.y - en.height, comboPts);
            } else if (en.kind === 'goomba' || en.kind === 'fly' || en.kind === 'barrel') {
              en.state = 'squished';
              en.stateTimer = 0.35;
              en.vx = 0;
              recordEnemyDefeatedStats(state, en);
              spawnScoreEffect(state, en.x, en.y - en.height, comboPts);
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
              spawnScoreEffect(state, en.x, en.y - en.height, comboPts);
            } else if (en.kind === 'crab' && en.hp > 400) {
              // everyoneCanStomp hitting Crab's shell turns it angry first
              damageEnemy(state, en, 200, ['pierce_armor'], p.x);
            } else {
              damageEnemy(state, en, en.hp, ['pierce_armor'], p.x);
            }
          }
        } else {
          damagePlayer(state, en.x);
        }
      }
    }
  }
}

function updateSpikeTopCrawl(state: GameState, en: EnemyEntity, dt: number, speedMult: number): void {
  const speed = 55 * speedMult;
  const dir = en.crawlDir ?? 0;

  if (en.gravityAffected && en.vy !== 0) {
    en.vy = Math.min(620, en.vy + 1180 * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
      en.crawlDir = 0;
      en.gravityAffected = false;
    }
    return;
  }

  // Floor (0), RightWall (1), Ceiling (2), LeftWall (3)
  if (dir === 0) {
    en.x += en.facing * speed * dt;
    const aheadCol = Math.floor((en.x + en.facing * (en.width / 2 + 2)) / TILE_SIZE);
    const bodyRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
    const floorRow = Math.floor((en.y + 3) / TILE_SIZE);
    const centerCol = Math.floor(en.x / TILE_SIZE);
    if (isSolidAt(state, aheadCol, bodyRow)) {
      en.x = en.facing > 0 ? aheadCol * TILE_SIZE - en.width / 2 : (aheadCol + 1) * TILE_SIZE + en.width / 2;
      en.crawlDir = en.facing > 0 ? 1 : 3;
    } else if (!isSolidAt(state, centerCol, floorRow) && !isSolidAt(state, aheadCol, floorRow)) {
      // Check if completely unsupported (airborne drop) vs ledge wrap
      const backCol = Math.floor((en.x - en.facing * (en.width / 2)) / TILE_SIZE);
      if (isSolidAt(state, backCol, floorRow)) {
        en.crawlDir = en.facing > 0 ? 3 : 1;
        en.y += 4;
      } else {
        en.gravityAffected = true;
        en.vy = 40;
      }
    }
  } else if (dir === 1) {
    // Climbing up/down wall to the right
    en.y -= en.facing * speed * dt;
    const rightCol = Math.floor((en.x + en.width / 2 + 4) / TILE_SIZE);
    const midRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
    if (!isSolidAt(state, rightCol, midRow)) {
      en.crawlDir = en.facing > 0 ? 2 : 0;
      en.x += 4;
    } else if (isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y - en.height) / TILE_SIZE))) {
      en.crawlDir = 2;
    }
  } else if (dir === 2) {
    // Crawling along ceiling
    en.x -= en.facing * speed * dt;
    const ceilRow = Math.floor((en.y - en.height - 4) / TILE_SIZE);
    const centerCol = Math.floor(en.x / TILE_SIZE);
    if (!isSolidAt(state, centerCol, ceilRow)) {
      en.crawlDir = en.facing > 0 ? 3 : 1;
      en.y += 4;
    }
  } else if (dir === 3) {
    // Climbing up/down wall to the left
    en.y += en.facing * speed * dt;
    const leftCol = Math.floor((en.x - en.width / 2 - 4) / TILE_SIZE);
    const midRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
    if (!isSolidAt(state, leftCol, midRow)) {
      en.crawlDir = 0;
      en.x -= 4;
    }
  }
}

function updateEnemyAI(state: GameState, en: EnemyEntity, dt: number, speedMult: number): void {
  const p = state.player;

  if (en.kind.startsWith('piranha')) {
    const isRed = en.kind === 'piranha_red' || en.kind === 'piranha_red_down';
    const cycleDur = isRed ? 2.7 : 3.2;
    const cycle = en.animTimer % cycleDur;
    const safeDist = isRed ? TILE_SIZE * 1.4 : TILE_SIZE * 1.8;
    const nearPipe = Math.abs(p.x - en.x) < safeDist;
    const riseEnd = isRed ? 1.0 : 1.2;
    const holdEnd = isRed ? 1.9 : 2.2;
    const hideEnd = isRed ? 2.55 : 3.0;
    const offset =
      cycle < riseEnd
        ? (cycle / riseEnd) * 32
        : cycle < holdEnd
        ? 32
        : cycle < hideEnd
        ? ((hideEnd - cycle) / (hideEnd - holdEnd)) * 32
        : 0;
    if (nearPipe && offset < 4) {
      en.animTimer -= dt;
    }
    en.y = en.upsideDown ? en.baseY + offset : en.baseY - offset;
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

  if (en.kind === 'spiketop') {
    updateSpikeTopCrawl(state, en, dt, speedMult);
    return;
  }

  if (en.kind === 'fly') {
    en.jumpTimer -= dt;
    const onFloor = en.vy === 0 && isSolidAt(state, Math.floor(en.x / TILE_SIZE), Math.floor((en.y + 2) / TILE_SIZE));
    if (onFloor) {
      en.vx *= Math.pow(0.1, dt); // Fly.as FRICTION_X = 0.1
      if (en.jumpTimer <= 0) {
        en.jumpTimer = 0.65 + Math.random() * 0.4;
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65 * 1.25 * speedMult; // WALK_SPEED_MULTIPLIER = 1.25
        en.vy = -240; // VERTICAL_JUMP_POWER = 240
      }
    }
    en.x += en.vx * dt;
    en.vy = Math.min(500, en.vy + 560 * dt); // Fly.as GRAVITY = 560
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
    }
    return;
  }

  if (en.kind === 'fire_enemy') {
    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 2.4 + Math.random() * 1.4;
      en.facing = p.x < en.x ? -1 : 1;
      en.vx = en.facing * 65 * speedMult;
    }
    en.x += en.vx * dt;
    const dirSign = Math.sign(en.vx) || en.facing;
    const wallCol = Math.floor((en.x + dirSign * (en.width / 2 + 2)) / TILE_SIZE);
    const midRow = Math.floor((en.y - en.height / 2) / TILE_SIZE);
    if (isSolidAt(state, wallCol, midRow)) {
      en.vx = -en.vx;
      en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
    }
    en.vy = Math.min(600, en.vy + 1100 * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, Math.floor(en.x / TILE_SIZE), footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
    }
    return;
  }

  if (en.kind === 'crab') {
    const angryMult = en.hp <= 400 ? 1.66 : 1; // Crab.as ANGRY_SPEED_MULTIPLIER = 1.66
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
    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 1.1;
      en.vy = -170;
      en.vx = p.x < en.x ? -95 * speedMult : 95 * speedMult;
    }
    en.vy = Math.min(110, en.vy + 220 * dt);
    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.vx *= 0.96;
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
    en.facing = p.x < en.x ? -1 : 1;
    const isFake = en.kind === 'bowser_fake';
    const patrolRange = isFake ? TILE_SIZE * 5 : 96;
    const poorFactor = en.poorBowserFighter ? 0.65 : 1;
    en.x += Math.sin(en.animTimer * 1.3 * poorFactor) * 48 * poorFactor * dt;
    en.x = Math.max(en.baseX - patrolRange, Math.min(en.baseX + patrolRange * 0.7, en.x));

    en.jumpTimer -= dt;
    if (en.jumpTimer <= 0) {
      en.jumpTimer = (en.poorBowserFighter ? 3.2 : 2.2) + Math.random();
      if (en.vy === 0) en.vy = -340;
    }
    en.vy += 900 * dt;
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy > 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      en.vy = 0;
    }

    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      const baseShoot = en.bowserType === 'FireballHammer' ? 1.5 : 2.3;
      en.shootTimer = en.poorBowserFighter ? baseShoot * 1.4 : baseShoot;
      if (en.bowserType === 'Hammer' || en.bowserType === 'FireballHammer') {
        soundManager.playSound('axe');
        state.projectiles.push({
          id: nextUid('bh'),
          owner: 'enemy',
          kind: 'enemy_hammer',
          x: en.x + en.facing * 12,
          y: en.y - 44,
          vx: en.facing * (140 + Math.random() * 80),
          vy: -430,
          width: 18,
          height: 18,
          damage: 1,
          facing: en.facing,
          age: 0,
          maxAge: 2.5,
          bounces: 0,
          gravityScale: 0.9,
          properties: ['deflectable'],
        });
      }
      if (en.bowserType !== 'Hammer') {
        soundManager.playSound('bowserFire');
        state.projectiles.push({
          id: nextUid('bf'),
          owner: 'enemy',
          kind: 'bowser_fire',
          x: en.x + en.facing * 24,
          y: en.y - 36,
          vx: en.facing * 210,
          vy: 0,
          width: 32,
          height: 16,
          damage: 1,
          facing: en.facing,
          age: 0,
          maxAge: 3.2,
          bounces: 0,
          gravityScale: 0,
          properties: ['fire'],
        });
      }
    }
    return;
  }

  if (en.kind === 'hammer_bro' || en.kind === 'hammer_bro_chase') {
    const isEvil = Boolean(state.activeCheats?.evilHammerBros);
    en.facing = p.x < en.x ? -1 : 1;
    const chaseSpd = 65 * speedMult;
    en.x +=
      (en.kind === 'hammer_bro_chase' || isEvil
        ? en.facing * chaseSpd * (isEvil ? 1.15 : 0.85)
        : Math.sin(en.animTimer * 2.5) * 35) * dt;

    en.jumpTimer -= dt;
    if (en.jumpTimer <= 0 && en.vy === 0) {
      en.jumpTimer = isEvil ? 1.0 + Math.random() * 0.7 : 1.5 + Math.random() * 0.8;
      en.vy = isEvil ? -460 : -380;
    }

    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = isEvil ? 0.55 + Math.random() * 0.35 : 1.55;
      soundManager.playSound('axe');
      state.projectiles.push({
        id: nextUid('eh'),
        owner: 'enemy',
        kind: 'enemy_hammer',
        x: en.x + en.facing * 8,
        y: en.y - 34,
        vx: en.facing * (isEvil ? 185 : 150),
        vy: -430,
        width: 18,
        height: 18,
        damage: 1,
        facing: en.facing,
        age: 0,
        maxAge: 2.4,
        bounces: 0,
        gravityScale: 0.95,
        properties: ['deflectable'],
      });
    }
  }

  // Standard grounded walkers, barrel & shells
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
    en.vy = Math.min(620, en.vy + (en.gravity ?? 1180) * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      en.gravity = undefined;
      if (en.kind === 'spiny' && en.stateTimer > 0) {
        en.stateTimer = 0;
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65 * speedMult;
      }
      en.vy = en.kind === 'parakoopa_green' ? -360 : en.kind === 'barrel' ? -150 : 0;
    }
    if (en.y > state.worldHeight + 80) {
      en.state = 'dead';
      en.stateTimer = 0;
    }
  }
}
