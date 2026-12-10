/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SceneryAnimationClock } from '../types';

export const SCENERY_SLOWEST_INTERVAL = 0.13;
export const SCENERY_SUPER_SLOWEST_INTERVAL = 0.28;

/** New Level timer state: Flash Timer starts with its full initial delay. */
export function createSceneryAnimationClock(): SceneryAnimationClock {
  return {
    slowestTicks: 0,
    superSlowestTicks: 0,
    slowestRemaining: SCENERY_SLOWEST_INTERVAL,
    superSlowestRemaining: SCENERY_SUPER_SLOWEST_INTERVAL,
  };
}

/**
 * Advances the two Level-shared Scenery timer streams.
 * The caller controls lifecycle: don't call while normally paused; do call
 * during hit-freeze, because original ALWAYS_ANIM_DCT scenery keeps ticking.
 */
export function advanceSceneryAnimationClock(
  clock: SceneryAnimationClock | undefined,
  dt: number
): void {
  if (!clock) return;
  const step = Math.max(0, dt);
  clock.slowestRemaining -= step;
  if (clock.slowestRemaining <= 1e-9) {
    clock.slowestTicks += 1;
    clock.slowestRemaining += SCENERY_SLOWEST_INTERVAL;
  }

  clock.superSlowestRemaining -= step;
  if (clock.superSlowestRemaining <= 1e-9) {
    clock.superSlowestTicks += 1;
    clock.superSlowestRemaining += SCENERY_SUPER_SLOWEST_INTERVAL;
  }
}


