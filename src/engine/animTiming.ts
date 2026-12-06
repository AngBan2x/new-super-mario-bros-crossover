/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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

/**
 * Convert an elapsed time in seconds + timer delay (ms) + frame count
 * into an AS3-parity frame index.
 */
export function animFrameIndex(elapsedSec: number, delayMs: number, frameCount: number): number {
  if (frameCount <= 1 || delayMs <= 0) return 0;
  return Math.floor((elapsedSec * 1000) / delayMs) % frameCount;
}

/**
 * ItemBlock / Brick / Coin / Waves / Scenery animation helpers synced with `AnimationTimers.as`.
 */
export function getItemBlockAnimIndex(elapsedSec: number): number {
  // ItemBlock ping-pong or 4-frame slow flash (start,2,3,4)
  return animFrameIndex(elapsedSec, ANIM_DEL_SLOWEST_MS, 3);
}

export function getBushAnimIndex(elapsedSec: number): number {
  return animFrameIndex(elapsedSec, ANIM_DEL_SUPER_SLOWEST_MS, 4);
}

export function getWaveAnimIndex(elapsedSec: number): number {
  return animFrameIndex(elapsedSec, ANIM_DEL_SLOWEST_MS, 4);
}
