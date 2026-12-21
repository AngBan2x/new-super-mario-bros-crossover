/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CharacterId } from '../types';

/**
 * Exact AS3 `AnimationTimers.as` frame delays in milliseconds.
 */
export const ANIM_DEL_SLOWEST_MS = 130;
export const ANIM_DEL_SUPER_SLOWEST_MS = 280;
export const ANIM_DEL_VERY_SLOW_MS = 115;
export const ANIM_DEL_SLOW_MS = 1000 / 10; // 100ms
export const ANIM_DEL_MODERATE_MS = 75;
export const ANIM_DEL_MIN_FAST_MS = 1000 / 20; // 50ms
export const ANIM_DEL_FAST_MS = 1000 / 30; // 33.33ms
export const ANIM_DEL_RYU_ATTACK_MS = 45; // Ryu.as:204 CustomTimer(45)

/**
 * Convert an elapsed time in seconds + timer delay (ms) + frame count
 * into an AS3-parity frame index.
 */
export function animFrameIndex(elapsedSec: number, delayMs: number, frameCount: number): number {
  if (frameCount <= 1 || delayMs <= 0) return 0;
  return Math.floor((Math.max(0, elapsedSec) * 1000 + 1e-6) / delayMs) % frameCount;
}

/**
 * AS3 `CustomMovieClip.animStartFrameDelay`: rests on frame 0 for `startDelay + 1` steps
 * before cycling through frames `1..(activeCount - 1)` at `delayMs`.
 */
export function getDelayedLoopFrameIndex(
  elapsedSec: number,
  activeCount: number,
  startDelay: number,
  delayMs = ANIM_DEL_SLOWEST_MS
): number {
  const count = Math.max(1, activeCount);
  if (count <= 1 || delayMs <= 0) return 0;
  const delay = Math.max(0, startDelay);
  const totalSteps = delay + count;
  const step = Math.floor((Math.max(0, elapsedSec) * 1000 + 1e-6) / delayMs) % totalSteps;
  return step <= delay ? 0 : step - delay;
}

/**
 * ItemBlock / Brick / Coin / Waves / Scenery / Pickups synced with `AnimationTimers.as`.
 */
export function getItemBlockAnimIndex(elapsedSec: number, frameCount = 4, startDelay = 0): number {
  return getDelayedLoopFrameIndex(elapsedSec, frameCount, startDelay, ANIM_DEL_SLOWEST_MS);
}

export function getBrickAnimIndex(elapsedSec: number, frameCount = 4, startDelay = 0): number {
  return getDelayedLoopFrameIndex(elapsedSec, frameCount, startDelay, ANIM_DEL_SLOWEST_MS);
}

export function getBushAnimIndex(elapsedSec: number): number {
  return animFrameIndex(elapsedSec, ANIM_DEL_SUPER_SLOWEST_MS, 4);
}

export function getWaveAnimIndex(elapsedSec: number, frameCount = 8): number {
  return animFrameIndex(elapsedSec, ANIM_DEL_SLOWEST_MS, Math.max(1, frameCount));
}

export function getCoinAnimIndex(elapsedSec: number, frameCount = 4, startDelay = 0): number {
  // Coin.as:39 ANIM_SLOWEST_TMR (130ms) + palette animStartFrameDelay
  return getDelayedLoopFrameIndex(elapsedSec, frameCount, startDelay, ANIM_DEL_SLOWEST_MS);
}

export function getStarAnimIndex(elapsedSec: number): number {
  // Star.as:18 ANIM_FAST_TMR (33.33ms)
  return animFrameIndex(elapsedSec, ANIM_DEL_FAST_MS, 4);
}

export function getFireFlowerAnimIndex(elapsedSec: number, themeNum: number): number {
  // FireFlower.as:53-58 ANIM_MIN_FAST_TMR (50ms) in SMW themeNum===10, else ANIM_FAST_TMR (33.33ms)
  const delayMs = themeNum === 10 ? ANIM_DEL_MIN_FAST_MS : ANIM_DEL_FAST_MS;
  return animFrameIndex(elapsedSec, delayMs, 4);
}

export function getKoopaShellFeetLabel(
  kind: string,
  stateTimer: number,
  animTimer: number
): 'shell' | 'shellFeet' {
  // KoopaGreen.as:58, 530-536 toggles shell <-> shellFeet at 115ms during stages 2 & 3 (<= 1.15s).
  // Beetle.as:34-39 overrides shellTmr1Handler without activating SHOW_LEGS_ANIM_TMR.
  if (kind === 'beetle' || stateTimer > 1.15) return 'shell';
  return animFrameIndex(animTimer, ANIM_DEL_VERY_SLOW_MS, 2) === 1 ? 'shellFeet' : 'shell';
}

export function getRyuAttackStepSuffix(attackTimerRemaining: number, swordExtension: boolean): string {
  const totalDur = 0.2;
  const elapsed = Math.max(0, totalDur - attackTimerRemaining);
  const step = Math.floor((elapsed * 1000 + 1e-6) / ANIM_DEL_RYU_ATTACK_MS);
  if (step <= 0) return 'Start';
  if (step === 1) return '-2';
  if (step === 2 || !swordExtension) return '-3';
  if (step === 3) return '-4';
  return '-5';
}

export function getCharacterWalkDelayMs(
  type: CharacterId,
  skinNum: number,
  absVx: number,
  onGround: boolean,
  inWater: boolean
): number {
  if (type === 'mario' || type === 'luigi') {
    if (!onGround) {
      if (inWater) return ANIM_DEL_MODERATE_MS; // SWIM_ANIM_TMR = 75ms
      if (type === 'mario' && skinNum === 5) return ANIM_DEL_VERY_SLOW_MS; // 115ms
      return ANIM_DEL_FAST_MS; // ANIM_TMR_FOR_JUMP = 33.33ms
    }
    const slowSkin = skinNum === 4 || skinNum === 5;
    if (absVx <= 50) return ANIM_DEL_VERY_SLOW_MS; // walkAnimTmr1: 115ms
    if (absVx <= 100) return ANIM_DEL_SLOW_MS; // walkAnimTmr2: 100ms
    if (absVx <= 140) return slowSkin ? ANIM_DEL_SLOW_MS : ANIM_DEL_MODERATE_MS; // walkAnimTmr3
    if (absVx <= 220) return slowSkin ? ANIM_DEL_MODERATE_MS : ANIM_DEL_MIN_FAST_MS; // runAnimTmr1
    return slowSkin ? ANIM_DEL_MIN_FAST_MS : ANIM_DEL_FAST_MS; // runAnimTmr2
  }
  if (type === 'simon') return ANIM_DEL_VERY_SLOW_MS; // 115ms
  if (type === 'bill') return onGround ? ANIM_DEL_VERY_SLOW_MS : ANIM_DEL_MODERATE_MS; // 115ms / 75ms
  if (type === 'ryu') {
    if (!onGround) return ANIM_DEL_FAST_MS; // 33.33ms flip
    return absVx > 15 ? ANIM_DEL_MODERATE_MS : ANIM_DEL_SLOWEST_MS; // 75ms walk / 130ms stand
  }
  if (type === 'samus') return ANIM_DEL_MIN_FAST_MS; // 50ms
  return ANIM_DEL_SLOW_MS; // link, megaman, bass: 100ms
}

