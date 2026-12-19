/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EffectEntity, GameState } from '../types';
import { assets } from './assets';
import { nextUid } from './levels';
import { soundManager } from '../utils/audio';

export function spawnScoreEffect(
  state: GameState,
  x: number,
  y: number,
  points: number,
  customText?: string
): void {
  if (points > 0) {
    state.score += points;
  }
  const ef: EffectEntity = {
    id: nextUid('ef'),
    kind: 'text',
    x,
    y,
    vx: 0,
    vy: -42,
    age: 0,
    maxAge: 0.75,
    text: customText ?? String(points),
    color: customText === '1UP' ? '#4ADE80' : '#FFFFFF',
  };
  state.effects.push(ef);
}

export function spawnCoinPop(state: GameState, x: number, y: number): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'coin_pop',
    x,
    y,
    vx: 0,
    vy: -620,
    age: 0,
    maxAge: 0.63,
    scoreY: y - 62,
  });
}

export function spawnBrickDebris(state: GameState, x: number, y: number, color = '#C84C0C'): void {
  const dirs = [
    { x: -8, y: -8, vx: -100, vy: -600 },
    { x: 8, y: -8, vx: 100, vy: -600 },
    { x: -8, y: 8, vx: -100, vy: -300 },
    { x: 8, y: 8, vx: 100, vy: -300 },
  ];
  for (const d of dirs) {
    state.effects.push({
      id: nextUid('ef'),
      kind: 'brick',
      x: x + d.x,
      y: y + d.y,
      vx: d.vx,
      vy: d.vy,
      age: 0,
      maxAge: 6,
      color,
      destroyOffScreen: true,
    });
  }
}

export function spawnExplosion(state: GameState, x: number, y: number, color = '#F97316'): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'explosion',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 0.32,
    color,
    scale: 1,
  });
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    state.effects.push({
      id: nextUid('ef'),
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * 140,
      vy: Math.sin(a) * 140,
      age: 0,
      maxAge: 0.28,
      color,
    });
  }
}

export type SophiaExplosionType = 'bullet' | 'enemy' | 'player';

const SOPHIA_EXPLOSION_LABELS: Record<SophiaExplosionType, [string, string]> = {
  bullet: ['bulletExplodeStart', 'bulletExplodeEnd'],
  enemy: ['enemyDieStart', 'enemyDieEnd'],
  player: ['playerDieStart', 'playerDieEnd'],
};

/** Replays the original SophiaExplosion timeline at AnimationTimers.ANIM_FAST_TMR (30 fps). */
export function spawnSophiaExplosion(
  state: GameState,
  type: SophiaExplosionType,
  x: number,
  y: number
): boolean {
  const sound = type === 'bullet'
    ? 'sophiaBulletExplode'
    : type === 'enemy'
      ? 'sophiaKillEnemy'
      : 'sophiaDie';
  soundManager.playSound(sound);

  const clip = assets.getClip('SophiaExplosion');
  const labels = SOPHIA_EXPLOSION_LABELS[type];
  const start = clip?.labels[labels[0]];
  const end = clip?.labels[labels[1]];
  if (!start || !end || end < start || !clip?.frames.length) {
    spawnExplosion(state, x, y);
    return false;
  }

  const frameStart = start - 1;
  const frameEnd = end - 1;
  state.effects.push({
    id: nextUid('ef'),
    kind: 'sophia_explosion',
    sophiaExplosionType: type,
    frameStart,
    frameEnd,
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    // Keep the terminal frame visible for one 30 fps tick after timeline advance.
    maxAge: (frameEnd - frameStart + 1) / 30,
  });
  return true;
}

export function spawnFireballPop(state: GameState, x: number, y: number): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'fireball_pop',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 6 / 30,
    clipName: 'StarBurst',
    clipFps: 30,
  });
}

export function spawnCanonSmoke(state: GameState, x: number, y: number): void {
  // CanonSmoke.as: 5 frames at DEL_SLOWEST (130ms -> ~7.69 fps)
  state.effects.push({
    id: nextUid('ef'),
    kind: 'canon_smoke',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 5 * 0.13,
    clipName: 'CanonSmoke',
    clipFps: 1 / 0.13,
  });
}

export function spawnBowserFireSpark(state: GameState, x: number, y: number, isFake = false): void {
  // BowserFireBallSpark.as: 4 frames at ANIM_SLOWEST_TMR (130ms), FALL_SPEED = 60 px/s
  state.effects.push({
    id: nextUid('ef'),
    kind: 'bowser_fire_spark',
    x,
    y,
    vx: 0,
    vy: 60,
    age: 0,
    maxAge: 4 * 0.13,
    clipName: isFake ? 'BowserFakeFireBallSpark' : 'BowserFireBallSpark',
    clipFps: 1 / 0.13,
  });
}

export function spawnSlashArc(state: GameState, x: number, y: number, facing: 1 | -1, color = '#F8FAFC'): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'slash_arc',
    x,
    y,
    vx: facing * 30,
    vy: 0,
    age: 0,
    maxAge: 0.16,
    color,
    scale: facing,
  });
}

export function spawnStarBurst(state: GameState, x: number, y: number, color = '#FDE047'): void {
  // StarBurst.as: 6 frames at DEL_FAST (33ms -> 30 fps)
  state.effects.push({
    id: nextUid('ef'),
    kind: 'star_burst',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 6 / 30,
    color,
    clipName: 'StarBurst',
    clipFps: 30,
  });
}

export function spawnFirework(state: GameState, x: number, y: number): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'firework',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 0.4,
    color: '#FDE047',
  });
  soundManager.playSound('bulletCannon'); // Original Firework uses SFX_GAME_CANON.
}

export function updateEffects(state: GameState, dt: number): void {
  for (let i = state.effects.length - 1; i >= 0; i--) {
    const ef = state.effects[i];
    ef.age += dt;
    if (ef.kind === 'coin_pop' && ef.explodedAt === undefined && ef.age >= 0.33) {
      // FlyingCoin explodes 120px above its start point, then awards 200 points
      // after the original 300ms score-pop delay.
      ef.explodedAt = ef.age;
      ef.explosionX = ef.x;
      ef.explosionY = ef.y;
      ef.vx = 0;
      ef.vy = 0;
    }
    if (ef.age >= ef.maxAge) {
      if (ef.kind === 'coin_pop') {
        spawnScoreEffect(state, ef.x, ef.scoreY ?? ef.y, 200);
      }
      if (ef.pendingPickup) {
        state.pickups.push(ef.pendingPickup);
        soundManager.playSound('powerupAppear');
      }
      state.effects.splice(i, 1);
      continue;
    }

    ef.x += ef.vx * dt;
    ef.y += ef.vy * dt;

    if (ef.kind === 'brick' || (ef.kind === 'coin_pop' && ef.explodedAt === undefined)) {
      ef.vy += (ef.kind === 'coin_pop' ? 1550 : 1600) * dt;
    } else if (ef.kind === 'spark') {
      ef.vx *= 0.92;
      ef.vy *= 0.92;
    }

    if (ef.destroyOffScreen && ef.y > state.worldHeight + 100) {
      state.effects.splice(i, 1);
    }
  }
}
