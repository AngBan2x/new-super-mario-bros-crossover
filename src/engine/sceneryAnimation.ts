/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameState, SceneryAnimationClock } from '../types';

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
): { slowestTick: boolean; superSlowestTick: boolean } {
  if (!clock) return { slowestTick: false, superSlowestTick: false };
  const step = Math.max(0, dt);
  let slowestTick = false;
  let superSlowestTick = false;

  clock.slowestRemaining -= step;
  if (clock.slowestRemaining <= 1e-9) {
    slowestTick = true;
    clock.slowestTicks += 1;
    clock.slowestRemaining += SCENERY_SLOWEST_INTERVAL;
  }

  clock.superSlowestRemaining -= step;
  if (clock.superSlowestRemaining <= 1e-9) {
    superSlowestTick = true;
    clock.superSlowestTicks += 1;
    clock.superSlowestRemaining += SCENERY_SUPER_SLOWEST_INTERVAL;
  }
  return { slowestTick, superSlowestTick };
}

/** Advances only the active area's Scenery instances; cached inactive areas stay frozen. */
export function advanceSceneryAnimationState(
  state: Pick<GameState, 'sceneryAnimation' | 'scenery' | 'tiles'>,
  dt: number
): void {
  const ticks = advanceSceneryAnimationClock(state.sceneryAnimation, dt);
  if (ticks.superSlowestTick) {
    for (const item of state.scenery) {
      if (item.token.startsWith('bushGreen')) {
        item.animationFrame = ((item.animationFrame ?? 0) + 1) % 4;
      }
    }
  }
  if (ticks.slowestTick) {
    for (const item of state.scenery) {
      if (
        item.token === 'flag' ||
        item.token.startsWith('wavesDay') ||
        item.token === 'wavesNight' ||
        item.token === 'wavesLava'
      ) {
        item.animationFrame = ((item.animationFrame ?? 0) + 1) % 8;
      }
    }
    for (const row of state.tiles) {
      for (const tile of row) {
        if (tile.kind === 'lava') {
          tile.animationFrame = ((tile.animationFrame ?? 0) + 1) % 8;
        }
      }
    }
  }
}


