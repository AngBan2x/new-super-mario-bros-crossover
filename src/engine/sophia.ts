/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HeroEntity } from '../types';

/** Port of Sophia.checkState()'s screen-scroll offset easing. */
export function updateSophiaCameraOffset(player: HeroEntity, dt: number): void {
  if (
    player.type !== 'sophia' ||
    player.screenScrollPosOffset === undefined ||
    player.sophiaWallTransitionActive
  ) {
    return;
  }

  player.screenScrollPosOffset -= (player.screenScrollDist ?? 0) * 5 * dt;
  player.screenScrollPosOffset *= Math.pow(0.01, dt);
  player.screenScrollDist = player.screenScrollPosOffset;

  if (Math.abs(player.screenScrollPosOffset) < 0.5) {
    player.screenScrollPosOffset = undefined;
  }
}
