/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EffectEntity, GameState } from '../types';
import { assets } from './assets';
import { nextUid } from './levels';
import { soundManager, type SoundCue } from '../utils/audio';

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


export interface SourceEnemyDeathClip {
  clipName: string;
  startLabel: string;
  endLabel: string;
  frameInterval: number;
  sound?: SoundCue;
  samusGuts?: boolean;
  x: number;
  y: number;
}

/** Spawns the source MovieClip used by Enemy.die() for a character attack. */
export function spawnSourceEnemyDeathClip(state: GameState, visual: SourceEnemyDeathClip): boolean {
  const clip = assets.getClip(visual.clipName);
  const start = clip?.labels[visual.startLabel];
  const end = clip?.labels[visual.endLabel];
  if (!clip?.frames.length || start === undefined || end === undefined || end < start) return false;

  const frameStart = start - 1;
  const frameEnd = end - 1;
  if (visual.sound) soundManager.playSound(visual.sound);
  state.effects.push({
    id: nextUid('ef'),
    kind: 'enemy_death_clip',
    x: visual.x,
    y: visual.y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: (frameEnd - frameStart + 1) * visual.frameInterval,
    deathClipName: visual.clipName,
    deathClipFrameStart: frameStart,
    deathClipFrameEnd: frameEnd,
    deathClipFrameInterval: visual.frameInterval,
  });

  if (visual.samusGuts) {
    const guts = assets.getClip('SamusGuts');
    if (guts?.frames.length) {
      const pieces = [
        { type: 1, x: visual.x + 10, y: visual.y - 12, vx: 300, gravity: 500 },
        { type: 2, x: visual.x + 10, y: visual.y + 12, vx: 300, gravity: 350 },
        { type: 4, x: visual.x - 10, y: visual.y - 12, vx: -300, gravity: 500 },
        { type: 5, x: visual.x - 10, y: visual.y + 12, vx: -300, gravity: 350 },
      ];
      for (const piece of pieces) {
        const pieceStart = guts.labels[`startEnemy_${piece.type}`];
        const pieceEnd = guts.labels[`endEnemy_${piece.type}`];
        if (pieceStart === undefined || pieceEnd === undefined || pieceEnd < pieceStart) continue;
        const endX = piece.x + Math.sign(piece.vx) * 100;
        state.effects.push({
          id: nextUid('ef'),
          kind: 'enemy_death_clip',
          x: piece.x,
          y: piece.y,
          vx: piece.vx,
          vy: -200,
          age: 0,
          maxAge: 0.5,
          deathClipName: 'SamusGuts',
          deathClipFrameStart: pieceStart - 1,
          deathClipFrameEnd: pieceEnd - 1,
          deathClipFrameInterval: 1 / 30,
          deathClipGravity: piece.gravity,
          deathClipEndX: endX,
        });
      }
    }
  }
  return true;
}


/** Replays BowserBridge.startBreak(): a 50ms Ground clip replacing one bridge tile. */
export function spawnBowserBridgeBreak(state: GameState, x: number, y: number): boolean {
  const clip = assets.getClip('BowserBridge');
  const start = clip?.labels.breakStart;
  if (!clip?.frames.length || start === undefined || start > clip.frames.length) return false;
  const frameStart = start - 1;
  const frameEnd = clip.frames.length - 1;
  state.effects.push({
    id: nextUid('ef'),
    kind: 'bridge_break_clip',
    x,
    y,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: (frameEnd - frameStart + 1) * 0.05,
    bridgeClipFrameStart: frameStart,
    bridgeClipFrameEnd: frameEnd,
    bridgeClipFrameInterval: 0.05,
  });
  return true;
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
    } else if (ef.kind === 'enemy_death_clip' && ef.deathClipGravity !== undefined) {
      ef.vy += ef.deathClipGravity * dt;
      if (
        ef.deathClipEndX !== undefined &&
        (ef.vx > 0 ? ef.x >= ef.deathClipEndX : ef.x <= ef.deathClipEndX)
      ) {
        state.effects.splice(i, 1);
        continue;
      }
    } else if (ef.kind === 'spark') {
      ef.vx *= 0.92;
      ef.vy *= 0.92;
    }

    if (ef.destroyOffScreen && ef.y > state.worldHeight + 100) {
      state.effects.splice(i, 1);
    }
  }
}
