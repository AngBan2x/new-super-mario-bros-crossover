/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EffectEntity, GameState } from '../types';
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
    vy: -260,
    age: 0,
    maxAge: 0.45,
  });
}

export function spawnBrickDebris(state: GameState, x: number, y: number, color = '#C84C0C'): void {
  const dirs = [
    { vx: -95, vy: -310 },
    { vx: 95, vy: -310 },
    { vx: -70, vy: -190 },
    { vx: 70, vy: -190 },
  ];
  for (const d of dirs) {
    state.effects.push({
      id: nextUid('ef'),
      kind: 'brick',
      x,
      y,
      vx: d.vx,
      vy: d.vy,
      age: 0,
      maxAge: 0.9,
      color,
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

export function spawnFireballPop(state: GameState, x: number, y: number): void {
  state.effects.push({
    id: nextUid('ef'),
    kind: 'fireball_pop',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 0.22,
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
  state.effects.push({
    id: nextUid('ef'),
    kind: 'star_burst',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 0.35,
    color,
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
    if (ef.age >= ef.maxAge) {
      if (ef.kind === 'coin_pop') {
        spawnScoreEffect(state, ef.x, ef.y, 200);
      }
      state.effects.splice(i, 1);
      continue;
    }

    ef.x += ef.vx * dt;
    ef.y += ef.vy * dt;

    if (ef.kind === 'brick' || ef.kind === 'coin_pop') {
      ef.vy += 980 * dt;
    } else if (ef.kind === 'spark') {
      ef.vx *= 0.92;
      ef.vy *= 0.92;
    }
  }
}
