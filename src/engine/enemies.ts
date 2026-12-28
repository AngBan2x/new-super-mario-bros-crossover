/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TILE_SIZE } from '../data/catalog';
import { AttackId, EnemyEntity, GameState, StatusPropertyTag } from '../types';
import { soundManager } from '../utils/audio';
import { spawnExplosion, spawnScoreEffect, spawnSophiaExplosion, spawnSourceEnemyDeathClip, spawnStarBurst, type SourceEnemyDeathClip } from './effects';
import { getEnemyDimensions, nextUid } from './levels';
import { aabbOverlap, getHeroCollisionBounds, damagePlayer, hitBlockFromBelow, isSolidAt } from './physics';
import { getSophiaGeometry } from './sophia';
import { normalizeSourceDamage, resolveSourceAttackDamage } from './combatdamage';
import { resolveRuntimeEnemyVitals } from './enemyhealth';

import { createEnemyAmmoPickup } from './enemyDrops';
export { spawnSophiaAmmoDrop } from './sophiaDrops';



function getSpawnVitals(kind: EnemyEntity['kind'], playerType: GameState['player']['type']): { hp: number; maxHp: number } {
  const vitals = resolveRuntimeEnemyVitals(kind, { playerType });
  return vitals.policy === 'finite'
    ? { hp: vitals.hp, maxHp: vitals.maxHp }
    : { hp: vitals.sourceHealth / 100, maxHp: vitals.sourceHealth / 100 };
}

export function damageEnemy(
  state: GameState,
  enemy: EnemyEntity,
  dmg: number,
  properties: StatusPropertyTag[],
  _sourceX: number,
  source: 'sophia' | 'other' = 'other',
  pierceStrength?: number,
  attackId?: AttackId,
  freezeDuration = 4.5,
): void {
  if (enemy.state === 'dead' || enemy.state === 'squished') return;
  // Bowser.breakBridgeStart() sets stopHit=true through breakBridgeEnd().
  if (enemy.kind === 'bowser' && enemy.bowserBridgePhase) return;

  if (properties.includes('freeze') && enemy.kind !== 'bowser') {
    enemy.frozenTimer = freezeDuration;
    enemy.state = 'frozen';
    enemy.vx = 0;
    soundManager.playSound('freeze');
  }

  if (properties.includes('fire') && enemy.fireImmune) {
    soundManager.playSound('bump');
    return;
  }

  const effectivePierceStrength = pierceStrength ?? (properties.includes('pierce_armor') ? 6 : 0);
  const armorBlocksAttack = (enemy.pierceResistance ?? (enemy.armored ? 5 : 0)) > effectivePierceStrength;
  if (armorBlocksAttack) {
    soundManager.playSound('bump');
    return;
  }

  const attack = attackId ? resolveSourceAttackDamage(attackId, state.player) : undefined;
  if (attack?.policy === 'controlOnly') return;
  const damage = attack?.policy === 'instantDefeat'
    ? enemy.hp
    : normalizeSourceDamage(attack?.sourceDamage ?? dmg * 100, state.settingsSnapshot?.attackStrength ?? 'normal');
  const firstMarioFireballHit = enemy.kind === 'crab' && attackId === 'mario_fireball' && !enemy.angry;
  if (firstMarioFireballHit) {
    // Crab.takeDamage() replaces health with 400 source units on its first
    // MarioFireBall hit, regardless of the projectile's nominal damage.
    enemy.hp = 4;
    if (enemy.frozenTimer <= 0) {
      enemy.angry = true;
      enemy.vx = Math.abs(enemy.vx) * 1.66;
      if (state.player.x < enemy.x) enemy.vx = -Math.abs(enemy.vx);
      enemy.facing = enemy.vx >= 0 ? 1 : -1;
    }
  } else {
    enemy.hp -= damage;
  }

  if (enemy.kind === 'crab' && enemy.hp <= 4 && !enemy.angry) {
    enemy.hp = 4;
    if (enemy.frozenTimer <= 0) {
      enemy.angry = true;
      enemy.vx = Math.abs(enemy.vx) * 1.66;
      if (state.player.x < enemy.x) enemy.vx = -Math.abs(enemy.vx);
      enemy.facing = enemy.vx >= 0 ? 1 : -1;
    }
  }

  const isKoopa = enemy.kind === 'koopa_green' || enemy.kind === 'koopa_red' || enemy.kind.startsWith('parakoopa');
  if (isKoopa && enemy.hp <= 2 && enemy.state !== 'shell') {
    if (enemy.winged) {
      enemy.kind = enemy.kind === 'parakoopa_red' ? 'koopa_red' : 'koopa_green';
      enemy.winged = false;
      const dim = getEnemyDimensions(enemy.kind);
      enemy.width = dim.width;
      enemy.height = dim.height;
      enemy.gravityAffected = true;
    }
    const dim = getEnemyDimensions(enemy.kind);
    enemy.state = 'shell';
    enemy.vx = 0;
    enemy.height = dim.shellHeight ?? 26;
    enemy.stateTimer = 4.95;
  } else if (isKoopa && enemy.hp <= 6 && enemy.winged) {
    enemy.kind = enemy.kind === 'parakoopa_red' ? 'koopa_red' : 'koopa_green';
    enemy.winged = false;
    const dim = getEnemyDimensions(enemy.kind);
    enemy.width = dim.width;
    enemy.height = dim.height;
    enemy.gravityAffected = true;
    enemy.vx = enemy.facing * 65;
  }

  enemy.hitFlashTimer = 0.14;
  soundManager.playSound(source === 'sophia' ? 'sophiaHitEnemy' : 'enemyHit');

  if (enemy.hp <= 0) {
    if (source === 'sophia') {
      const pendingEnemyDrop = createEnemyAmmoPickup(state, enemy);
      applyEnemyDeathMotion(state, enemy);
      const hasTimeline = spawnSophiaExplosion(state, 'enemy', enemy.x, enemy.y - enemy.height / 2);
      if (hasTimeline) {
        enemy.deathVisualHandled = true;
        const enemyIndex = state.enemies.indexOf(enemy);
        if (enemyIndex >= 0) state.enemies.splice(enemyIndex, 1);
      }
      if (pendingEnemyDrop && hasTimeline) {
        const deathEffect = state.effects[state.effects.length - 1];
        if (deathEffect?.kind === 'sophia_explosion') deathEffect.pendingPickup = pendingEnemyDrop;
        else state.pickups.push(pendingEnemyDrop);
      } else if (pendingEnemyDrop) {
        state.pickups.push(pendingEnemyDrop);
        soundManager.playSound('powerupAppear');
      }
      soundManager.playSound('kick');
    } else {
      defeatEnemyDirectly(state, enemy, attackId, _sourceX);
    }
    spawnScoreEffect(state, enemy.x, enemy.y - enemy.height, enemy.scoreValue);
  }

}

const STAR_SCORE_BY_KIND: Partial<Record<EnemyEntity['kind'], number>> = {
  goomba: 100,
  fly: 100,
  icicle: 100,
  hammer_bro: 1000,
  hammer_bro_chase: 1000,
  bowser: 5000,
  bowser_fake: 5000,
};

const SHELL_ENEMY_COMBO_SCORES = [500, 800, 1000, 2000, 4000, 5000, 8000];

/** Source Enemy.die() selects these clips from the concrete damage-source class. */
export function resolveSourceEnemyDeathVisual(
  playerType: GameState['player']['type'],
  enemy: EnemyEntity,
  attackId: AttackId | undefined,
  sourceX: number,
): SourceEnemyDeathClip | null {
  // Bowser.as sets forceDefaultDeath=true, bypassing all character-specific clips.
  if (!attackId || enemy.kind === 'bowser' || enemy.kind === 'bowser_fake') return null;
  const centerY = enemy.y - enemy.height / 2;
  if (attackId === 'mario_fireball') {
    return {
      clipName: 'StarBurst',
      startLabel: 'start',
      endLabel: 'end',
      frameInterval: 1 / 30,
      x: enemy.x + (sourceX < enemy.x ? 12 : -12),
      y: enemy.y,
    };
  }
  if (attackId.startsWith('link_') && attackId !== 'link_boomerang') {
    return { clipName: 'LinkSimpleGraphics', startLabel: 'enemyExplosionStart', endLabel: 'enemyExplosionEnd', frameInterval: 0.085, sound: 'linkKillEnemy', x: enemy.x, y: centerY };
  }
  if (attackId.startsWith('simon_')) {
    return { clipName: 'SimonSimpleGraphics', startLabel: 'destroyFlameStart', endLabel: 'destroyFlameEnd', frameInterval: 0.1, x: enemy.x, y: centerY };
  }
  if (attackId.startsWith('samus_')) {
    return { clipName: 'SamusSimpleGraphics', startLabel: 'enemyExplosionStart', endLabel: 'enemyExplosionEnd', frameInterval: 0.055, samusGuts: attackId !== 'samus_beam' && attackId !== 'samus_wave_beam', x: enemy.x, y: centerY };
  }
  if (attackId.startsWith('bill_')) {
    return { clipName: 'BillSimpleGraphics', startLabel: 'enemyExplosionStart', endLabel: 'enemyExplosionEnd', frameInterval: 0.13, sound: 'billEnemyExplode', x: enemy.x, y: centerY };
  }
  if (attackId.startsWith('ryu_')) {
    return { clipName: 'RyuSimpleGraphics', startLabel: 'enemyExplosionStart', endLabel: 'enemyExplosionEnd', frameInterval: 1 / 30, sound: 'ryuKillEnemy', x: enemy.x, y: centerY };
  }
  if (attackId.startsWith('megaman_') || attackId === 'bass_buster') {
    return {
      clipName: playerType === 'bass' ? 'BassSimpleGraphics' : 'MegaManSimpleGraphics',
      startLabel: 'enemyExplosionStart',
      endLabel: 'enemyExplosionEnd',
      frameInterval: 0.032,
      x: enemy.x,
      y: centerY,
    };
  }
  return null;
}


function isWaterLevel(state: GameState): boolean {
  return state.areaType === 'water' || state.activeCheats?.waterMode === true;
}

/**
 * Clears every runtime property/status clock represented on EnemyEntity.
 * The terminal state then removes the entity from the simulation's hit-test
 * passes; source-specific death clips may remove it from state.enemies sooner.
 */
export function clearEnemyDeathRuntimeState(enemy: EnemyEntity): void {
  enemy.frozenTimer = 0;
  enemy.stoppedTimer = 0;
  enemy.hitFlashTimer = 0;
  enemy.ryuHitDelayTimer = 0;
  enemy.shootTimer = 0;
  enemy.jumpTimer = 0;
  enemy.armored = false;
  enemy.pierceResistance = 0;
  enemy.fireImmune = false;
}

/** Shared base Enemy.die() state, motion and offscreen cleanup. */
function applyEnemyDeathMotion(state: GameState, enemy: EnemyEntity): void {
  if (enemy.state === 'dead' || enemy.state === 'squished') return;
  const acceptsPiercePas = enemy.pierceResistance !== undefined
    ? enemy.pierceResistance > 0
    : enemy.armored;
  if (acceptsPiercePas) {
    state.numArmoredEnemiesDefeated = (state.numArmoredEnemiesDefeated ?? 0) + 1;
  }
  if (state.mode !== 'title') {
    state.numEnemiesDefeated = (state.numEnemiesDefeated ?? 0) + 1;
  }
  enemy.hp = 0;
  enemy.state = 'dead';
  enemy.stateTimer = 0.75;
  enemy.deathOffscreen = true;
  clearEnemyDeathRuntimeState(enemy);
  enemy.gravityAffected = true;
  enemy.vy = -200;
  const isBowser = enemy.kind === 'bowser' || enemy.kind === 'bowser_fake';
  if (isBowser) {
    const worldNum = Number.parseInt((state.levelId ?? '1-4').split(/[-_]/)[0] ?? '1', 10) || 1;
    enemy.bowserDeathLabel = `die_${worldNum}`;
    enemy.vx = 0;
  } else {
    enemy.vx = isWaterLevel(state) ? 0 : enemy.x >= state.player.x ? 100 : -100;
  }
}

/** Mirrors Enemy.die() when the original caller does not pass a damage source. */
function defeatEnemyDirectly(state: GameState, enemy: EnemyEntity, attackId?: AttackId, sourceX = state.player.x): boolean {
  if (enemy.state === 'dead' || enemy.state === 'squished') return false;

  const pendingEnemyDrop = createEnemyAmmoPickup(state, enemy);
  const deathVisual = resolveSourceEnemyDeathVisual(state.player.type, enemy, attackId, sourceX);
  const hasDeathClip = deathVisual ? spawnSourceEnemyDeathClip(state, deathVisual) : false;
  if (hasDeathClip && attackId !== 'mario_fireball') {
    enemy.deathVisualHandled = true;
    const enemyIndex = state.enemies.indexOf(enemy);
    if (enemyIndex >= 0) state.enemies.splice(enemyIndex, 1);
  }
  applyEnemyDeathMotion(state, enemy);
  if (enemy.kind === 'bowser' || enemy.kind === 'bowser_fake') {
    soundManager.playSound('bowserFall');
  } else if (!attackId?.startsWith('ryu_')) {
    // Enemy.die() plays the generic kick after constructing most character clips.
    soundManager.playSound('kick');
  }
  if (pendingEnemyDrop) {
    state.pickups.push(pendingEnemyDrop);
    soundManager.playSound('powerupAppear');
  }
  return true;
}

function spawnShellComboScore(state: GameState, shell: EnemyEntity): void {
  const hits = (shell.shellEnemyHits ?? 0) + 1;
  shell.shellEnemyHits = hits;
  const points = SHELL_ENEMY_COMBO_SCORES[hits - 1];
  const scoreY = shell.y - shell.height - 50;
  if (points === undefined) {
    state.lives += 1;
    spawnScoreEffect(state, shell.x, scoreY, 0, '1UP');
  } else {
    spawnScoreEffect(state, shell.x, scoreY, points);
  }
}

const STOMP_SEQUENCE_SCORES = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000, 0];
const STOMP_BASE_SCORE: Partial<Record<EnemyEntity['kind'], number>> = {
  blooper: 1000,
  bowser: 5000,
  bowser_fake: 5000,
  bullet_bill: 200,
  cheep_slow: 200,
  cheep_fast: 200,
  cheep_flying: 200,
  hammer_bro: 1000,
  hammer_bro_chase: 1000,
  lakitu: 800,
  parakoopa_green: 400,
  parakoopa_green_horiz: 400,
  parakoopa_red: 400,
};

function awardStompScore(state: GameState, enemy: EnemyEntity): number {
  const player = state.player;
  const doubleStomp = player.stompedEnemyThisFrame === true &&
    (enemy.kind === 'goomba' || enemy.kind === 'beetle');
  if (enemy.kind !== 'bullet_bill') {
    player.stompCombo += 1;
    player.stompedEnemyThisFrame = true;
  }

  const sequenceScore = player.stompCombo === 0
    ? -1
    : STOMP_SEQUENCE_SCORES[Math.min(player.stompCombo - 1, STOMP_SEQUENCE_SCORES.length - 1)];
  const baseScore = enemy.winged ? 400 : STOMP_BASE_SCORE[enemy.kind] ?? 100;
  let points = sequenceScore > baseScore || sequenceScore === 0 ? sequenceScore : baseScore;
  if (doubleStomp && points !== 0) points = Math.max(points, 400);

  const scoreY = enemy.y - enemy.height - 50;
  if (points === 0) {
    state.lives += 1;
    spawnScoreEffect(state, enemy.x, scoreY, 0, '1UP');
  } else {
    spawnScoreEffect(state, enemy.x, scoreY, points);
  }
  return points;
}

export function updateEnemiesAndHazards(state: GameState, dt: number): void {
  const p = state.player;
  const previousChargeKickHitIds = new Set(p.chargeKickHitIds ?? []);
  const currentChargeKickHitIds: string[] = [];
  p.stompedEnemyThisFrame = false;
  const frozenAll = state.stopwatchTimer > 0;
  if (state.stopwatchTimer > 0) {
    state.stopwatchTimer = Math.max(0, state.stopwatchTimer - dt);
  }

  // HammerWeapon.as is a 10-second attached projectile. It alternates
  // above/side poses every 75ms and kills any enemy touching its hitbox.
  if (p.dead) p.hammerWeaponTimer = 0;
  if ((p.hammerWeaponTimer ?? 0) > 0) {
    p.hammerWeaponTimer = Math.max(0, (p.hammerWeaponTimer ?? 0) - dt);
    p.hammerWeaponFrameTimer = (p.hammerWeaponFrameTimer ?? 0.075) - dt;
    if (p.hammerWeaponFrameTimer <= 0) {
      p.hammerWeaponPose = p.hammerWeaponPose === 'above' ? 'side' : 'above';
      p.hammerWeaponFrameTimer += 0.075;
    }
    if (!p.dead && !p.pipeState && p.goalState?.phase !== 'sliding') {
      const hammerX = p.hammerWeaponPose === 'above'
        ? p.x
        : p.x + p.facing * p.width / 2;
      const hammerY = p.hammerWeaponPose === 'above'
        ? p.y - p.height
        : p.y - 16;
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
          damageEnemy(state, enemy, 999999, ['pierce_always'], p.x, 'other', 11, 'mario_hammer');
        }
      }
    }
  } else {
    p.hammerWeaponTimer = 0;
  }

  // Update FireBars (active even during stopwatch? AS3 stops enemies only)
  for (const fb of state.fireBars) {
    if (!frozenAll) {
      fb.angle += fb.speed * dt;
    }
    if (!p.dead && !p.goalState && !p.pipeState && p.starTimer <= 0 && p.invulnTimer <= 0) {
      for (let idx = 1; idx < fb.length; idx++) {
        const dist = idx * 14;
        const bx = fb.x + Math.cos(fb.angle) * dist;
        const by = fb.y + Math.sin(fb.angle) * dist;
        const bounds = getHeroCollisionBounds(p);
        if (aabbOverlap(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top, bx - 6, by - 6, 12, 12)) {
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
              const spawnVitals = getSpawnVitals('bullet_bill', p.type);
              soundManager.playSound('bulletCannon');
              state.enemies.push({
                id: nextUid('bb'),
                kind: 'bullet_bill',
                x: tx + dir * 20,
                y: ty,
                vx: dir * 195,
                vy: 0,
                width: bbDim.width,
                height: bbDim.height,
                facing: dir,
                hp: spawnVitals.hp,
                maxHp: spawnVitals.maxHp,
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
              const spawnVitals = getSpawnVitals('lakitu', p.type);
              state.enemies.push({
                id: nextUid('lak'),
                kind: 'lakitu',
                x: Math.min(endX, state.cameraX + 490),
                y: state.cameraY + 84,
                vx: -90,
                vy: 0,
                width: lakDim.width,
                height: lakDim.height,
                facing: -1,
                hp: spawnVitals.hp,
                maxHp: spawnVitals.maxHp,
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
            const spawnVitals = getSpawnVitals('cheep_flying', p.type);
            state.enemies.push({
              id: nextUid('fc'),
              kind: 'cheep_flying',
              x: spawnX,
              y: state.worldHeight - 4,
              vx: -(95 + Math.random() * 75),
              vy: -(490 + Math.random() * 90),
              width: fcDim.width,
              height: fcDim.height,
              facing: -1,
              hp: spawnVitals.hp,
              maxHp: spawnVitals.maxHp,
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
            const spawnVitals = getSpawnVitals('bullet_bill', p.type);
            soundManager.playSound('bulletCannon');
            state.enemies.push({
              id: nextUid('bb'),
              kind: 'bullet_bill',
              x: state.cameraX + 540,
              y: spawnY,
              vx: -205,
              vy: 0,
              width: bbDim.width,
              height: bbDim.height,
              facing: -1,
              hp: spawnVitals.hp,
              maxHp: spawnVitals.maxHp,
              state: 'active',
              stateTimer: 0,
              frozenTimer: 0,
              hitFlashTimer: 0,
              animTimer: 0,
              baseX: state.cameraX + 540,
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
    // Simon's StatFxStop sets NAME_STOP_TIMERS on every active enemy.
    // Keep enemy-owned status/combat clocks paused with the global Stopwatch.
    if (!frozenAll) {
      if (en.hitFlashTimer > 0) en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);
      if ((en.ryuHitDelayTimer ?? 0) > 0) {
        en.ryuHitDelayTimer = Math.max(0, (en.ryuHitDelayTimer ?? 0) - dt);
      }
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
      const outsideViewport =
        en.x < state.cameraX - 180 ||
        en.x > state.cameraX + 680 ||
        en.y > state.worldHeight + 100;
      if (en.deathOffscreen ? outsideViewport : en.stateTimer <= 0 || en.y > state.worldHeight + 100) {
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

    if (!frozenAll) {
      if (en.frozenTimer > 0) {
        en.frozenTimer -= dt;
        if (en.frozenTimer <= 0) {
          en.state = 'active';
          en.vx = en.facing * 65;
        }
      }

      if (en.stoppedTimer !== undefined && en.stoppedTimer > 0) {
        en.stoppedTimer = Math.max(0, en.stoppedTimer - dt);
      }

      en.animTimer += dt;
    }
    // StatFxStop sets NAME_STOP_UPDATE but leaves animation running when
    // stopAnimation=false (the exact LinkBoomerang configuration).
    if (!frozenAll && en.frozenTimer <= 0 && (en.stoppedTimer ?? 0) <= 0) {
      updateEnemyAI(state, en, dt);
    }

    // Shell vs other enemies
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
          if (defeatEnemyDirectly(state, other)) {
            spawnStarBurst(state, en.x, en.y - en.height / 2);
            spawnShellComboScore(state, en);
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
        if (p.starTimer > 0) {
          const starScore = STAR_SCORE_BY_KIND[en.kind] ?? 200;
          spawnScoreEffect(state, en.x, en.y - en.height - 50, starScore);
          spawnStarBurst(state, en.x, en.y - en.height / 2);
          defeatEnemyDirectly(state, en);
          continue;
        }

        // The original invincibility cheat prevents player damage; unlike star
        // power, it does not defeat enemies on contact or skip stomp/shell logic.
        const invincible = state.activeCheats?.invincible === true;

        // Frozen enemies act safely
        const floorOriented = p.type !== 'sophia' || getSophiaGeometry(p).orientation === 'floor';
        if (en.state === 'frozen') {
          if (floorOriented && p.vy >= 0 && bounds.bottom <= en.y - en.height + 14) {
            p.y = en.y - en.height;
            p.vy = 0;
            p.onGround = true;
          }
          continue;
        }

        // Mega Man/Bass Charge Kick: MegaManBase.hitEnemy() routes active attack slides
        // through landAttack(), bypassing ordinary player-contact damage.
        if (p.chargeKickActive && p.slideTimer > 0 && !p.starTimer) {
          currentChargeKickHitIds.push(en.id);
          if (!previousChargeKickHitIds.has(en.id)) {
            damageEnemy(state, en, 3.5, [], p.x, 'other', undefined, 'megaman_charge_kick');
          }
          continue;
        }

        // Stopped Koopa/Beetle shell kick
        if (en.state === 'shell') {
          const kickDir = p.x < en.x ? 1 : -1;
          en.state = 'sliding_shell';
          en.shellEnemyHits = 0;
          en.vx = kickDir * en.shellSpeed;
          en.x += kickDir * 10;
          soundManager.playSound('kick');
          spawnScoreEffect(state, en.x, en.y - 24, 400);
          continue;
        }

        // Stomp check with AS3 STOMP_PADDING = 15
        const playerFalling = p.vy >= 0 && floorOriented;
        const prevBottom = bounds.bottom - p.vy * dt;
        const enemyTop = en.y - en.height;
        const playerAbove = prevBottom <= enemyTop + Math.max(15, en.height * 0.45);
        // Enemy.stompable is independent from Character.canStomp / the
        // everyoneCanStomp cheat. These original classes explicitly disable
        // stomping (or are non-flying Cheeps); Bloopa is stompable only on land.
        // Enemy.stompable defaults to false in the original Enemy class.
        // Only these source classes opt in (with Bloopa/Cheep conditional on
        // the level state); the cheat never overrides the enemy-side flag.
        const sourceStompableEnemy =
          en.kind === 'goomba' ||
          en.kind === 'beetle' ||
          en.kind.startsWith('koopa') ||
          en.kind.startsWith('parakoopa') ||
          en.kind === 'bullet_bill' ||
          en.kind === 'hammer_bro' ||
          en.kind === 'hammer_bro_chase' ||
          en.kind === 'lakitu' ||
          en.kind === 'cheep_flying' ||
          (en.kind === 'blooper' && !isWaterLevel(state));
        // Character.canStomp defaults to false; Mario/Luigi set it true.
        // everyoneCanStomp overrides that character flag, but not the
        // enemy-side flag or the underwater restriction.
        const characterCanStomp =
          p.type === 'mario' ||
          p.type === 'luigi' ||
          state.activeCheats?.everyoneCanStomp === true;
        const cannotStompUnderwater =
          (p.type === 'mario' || p.type === 'luigi' || p.type === 'sophia') &&
          isWaterLevel(state);
        const stompImmune = !sourceStompableEnemy || !characterCanStomp || cannotStompUnderwater;

        if (playerFalling && playerAbove) {
          if (stompImmune) {
            // Link Down-Thrust or Samus Screw Attack can still bounce safely!
            if (p.type === 'link' && p.attackTimer > 0) {
              p.vy = -420;
            } else if (!invincible) {
              damagePlayer(state, en.x);
            }
          } else {
            p.vy = -430;
            p.onGround = false;
            awardStompScore(state, en);
            soundManager.playSound('stomp');

            if (en.winged) {
              en.winged = false;
              en.kind = en.kind === 'parakoopa_red' ? 'koopa_red' : 'koopa_green';
              const dim = getEnemyDimensions(en.kind);
              en.width = dim.width;
              en.height = dim.height;
              en.gravityAffected = true;
              en.vx = en.facing * 65;
            } else if (en.kind === 'goomba') {
              en.state = 'squished';
              en.stateTimer = 0.75;
              en.vx = 0;
            } else if (
              en.kind === 'koopa_green' ||
              en.kind === 'koopa_red' ||
              en.kind === 'beetle'
            ) {
              const dim = getEnemyDimensions(en.kind);
              en.state = 'shell';
              en.vx = 0;
              en.height = dim.shellHeight ?? 26;
              en.stateTimer = 4.95; // 3800 + 900 + 250ms original Koopa shell timers.
            } else if (
              en.kind === 'bullet_bill' ||
              en.kind === 'hammer_bro' ||
              en.kind === 'hammer_bro_chase' ||
              en.kind === 'blooper' ||
              en.kind === 'lakitu' ||
              en.kind === 'cheep_flying'
            ) {
              defeatEnemyDirectly(state, en);
              en.vx = 0;
              en.vy = 0;
            } else {
              // All source-stompable classes above have an explicit path.
              // Keep an unknown opt-in safe rather than inventing pierce damage.
              defeatEnemyDirectly(state, en);
              en.vx = 0;
              en.vy = 0;
            }
          }
        } else if (!invincible) {
          damagePlayer(state, en.x);
        }
      }
    }
  }
  p.chargeKickHitIds = currentChargeKickHitIds;
}

/** Mirrors Fly.as updateStats()/jumpTimerHandler()/jump() movement decisions. */
export function updateFlyBehavior(en: EnemyEntity, playerX: number, dt: number): void {
  if (en.kind !== 'fly' || en.state !== 'active') return;
  if (en.flyOnGround) {
    en.vx = 0;
    en.jumpTimer = Math.max(0, en.jumpTimer - dt);
    if (en.jumpTimer <= 0) {
      en.facing = playerX >= en.x ? 1 : -1;
      en.vx = 65 * 1.25 * en.facing;
      en.vy = -240;
      en.flyJumpStartY = en.y;
      en.flyOnGround = false;
    }
    return;
  }

  if (en.y > (en.flyJumpStartY ?? en.y)) {
    en.vx *= Math.pow(0.1, dt);
  }
}

function updateEnemyAI(state: GameState, en: EnemyEntity, dt: number): void {
  const p = state.player;

  if (en.kind === 'fly') {
    // Keep flowing into the shared movement/collision path below.
    updateFlyBehavior(en, p.x, dt);
  }

  if (en.kind.startsWith('piranha')) {
    const cycle = en.animTimer % 3.2;
    const nearPipe = Math.abs(p.x - en.x) < 38;
    const offset = cycle < 1.2 ? (cycle / 1.2) * 32 : cycle < 2.2 ? 32 : cycle < 3.0 ? ((3.0 - cycle) / 0.8) * 32 : 0;
    if (nearPipe && offset < 4) {
      en.animTimer -= dt; // wait hidden until player backs off
    }
    en.y = en.upsideDown ? en.baseY + offset : en.baseY - offset;
    return;
  }

  if (en.kind === 'blooper') {
    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 1.1;
      en.vy = -170;
      en.vx = p.x < en.x ? -95 : 95;
    }
    en.vy = Math.min(110, en.vy + 220 * dt);
    en.x += en.vx * dt;
    en.y += en.vy * dt;
    en.vx *= 0.96;
    return;
  }

  if (en.kind === 'cheep_slow' || en.kind === 'cheep_fast') {
    en.x += en.vx * dt;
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
    en.vx = Math.max(-175, Math.min(175, en.vx));
    en.x += en.vx * dt;
    en.y = state.cameraY + 84 + Math.sin(en.animTimer * 2.5) * 6;
    en.facing = p.x < en.x ? -1 : 1;

    // Retire off left side once past lakituEnd zone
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
      const spawnVitals = getSpawnVitals('spiny', p.type);
      if (spinyCount < 4) {
        state.enemies.push({
          id: nextUid('spn'),
          kind: 'spiny',
          x: en.x,
          y: en.y,
          vx: (p.x < en.x ? -1 : 1) * 45,
          vy: -160,
          width: spinyDim.width,
          height: spinyDim.height,
          facing: p.x < en.x ? -1 : 1,
          hp: spawnVitals.hp,
          maxHp: spawnVitals.maxHp,
          state: 'active',
          stateTimer: 1.0, // >0 while hatching egg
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

  if (en.kind === 'bowser' && en.bowserBridgePhase) {
    en.vx = 0;
    if (en.bowserBridgePhase === 'falling') {
      en.vy = Math.min(620, en.vy + 900 * dt);
      en.y += en.vy * dt;
      const footRow = Math.floor(en.y / TILE_SIZE);
      const col = Math.floor(en.x / TILE_SIZE);
      if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
        en.y = footRow * TILE_SIZE;
        en.vy = 0;
      }
    }
    return;
  }
  if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
    en.facing = p.x < en.x ? -1 : 1;
    en.x += Math.sin(en.animTimer * 1.3) * 48 * dt;
    en.x = Math.max(en.baseX - 96, Math.min(en.baseX + 64, en.x));

    en.jumpTimer -= dt;
    if (en.jumpTimer <= 0) {
      en.jumpTimer = 2.4 + Math.random();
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
      en.shootTimer = en.bowserType === 'FireballHammer' ? 1.5 : 2.3;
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
    en.facing = p.x < en.x ? -1 : 1;
    en.x += (en.kind === 'hammer_bro_chase' ? en.facing * 52 : Math.sin(en.animTimer * 2.5) * 42) * dt;
    en.shootTimer -= dt;
    if (en.shootTimer <= 0) {
      en.shootTimer = 1.65;
      soundManager.playSound('axe');
      state.projectiles.push({
        id: nextUid('eh'),
        owner: 'enemy',
        kind: 'enemy_hammer',
        x: en.x + en.facing * 8,
        y: en.y - 34,
        vx: en.facing * 150,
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

  // Standard grounded walkers & shells
  if (en.kind === 'spiny' && en.stateTimer > 0) {
    en.stateTimer = Math.max(0, en.stateTimer - dt);
  }

  if (en.state === 'shell') {
    en.x += en.vx * dt;
    en.stateTimer -= dt;
    if (en.stateTimer <= 0) {
      const dim = getEnemyDimensions(en.kind);
      en.state = 'active';
      en.height = dim.height;
      en.vx = en.facing * 65;
    }
  } else {
    en.x += en.vx * dt;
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
        // Snap enemy outside struck wall tile before reversing
        en.x =
          dirSign > 0
            ? wallCol * TILE_SIZE - en.width / 2 - 0.5
            : (wallCol + 1) * TILE_SIZE + en.width / 2 + 0.5;
        if (en.state === 'sliding_shell' && (state.tiles[hitWallRow]?.[wallCol]?.kind === 'brick' || state.tiles[hitWallRow]?.[wallCol]?.kind === 'qblock')) {
          hitBlockFromBelow(state, wallCol, hitWallRow, true);
        }
        en.vx = -en.vx;
        en.facing = (en.vx >= 0 ? 1 : -1) as -1 | 1;
        if (en.state === 'sliding_shell') {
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
    const previousY = en.y;
    en.vy = Math.min(620, en.vy + (en.gravity ?? 1180) * dt);
    en.y += en.vy * dt;
    const footRow = Math.floor(en.y / TILE_SIZE);
    const col = Math.floor(en.x / TILE_SIZE);
    if (en.vy >= 0 && isSolidAt(state, col, footRow)) {
      en.y = footRow * TILE_SIZE;
      if (en.flyOnGround !== undefined) {
        en.vy = 0;
        if (!en.flyOnGround) {
          en.flyOnGround = true;
          en.vx = 0;
          en.jumpTimer = 0.15;
        }
      }
      if (en.kind === 'spiny' && en.stateTimer > 0) {
        en.stateTimer = 0;
        en.facing = p.x < en.x ? -1 : 1;
        en.vx = en.facing * 65;
      }
      if (en.flyOnGround === undefined) en.vy = en.kind === 'parakoopa_green' ? -360 : 0;
    } else if (en.vy >= 0) {
      const spring = state.springs.find((candidate) => {
        const surfaceY = candidate.y - candidate.height;
        return Math.abs(en.x - candidate.x) < (en.width + candidate.width) / 2 &&
          previousY <= surfaceY && en.y >= surfaceY;
      });
      if (spring) {
        en.y = spring.y - spring.height;
        en.vy = 0;
        if (en.flyOnGround !== undefined && !en.flyOnGround) {
          en.flyOnGround = true;
          en.vx = 0;
          en.jumpTimer = 0.15;
        }
      }
    }
    if (en.y > state.worldHeight + 80) {
      en.state = 'dead';
      en.stateTimer = 0;
    }
  }
}
