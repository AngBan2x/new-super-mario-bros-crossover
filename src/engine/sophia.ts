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

/** Records a Sophia surface snap; detach paths replace any prior offset. */
export function recordSophiaSurfaceReposition(
  player: HeroEntity,
  nxStart: number,
  nx: number,
  accumulate = true
): number {
  const scrollDist = nxStart - nx;
  player.screenScrollDist = scrollDist;
  if (!accumulate || player.screenScrollPosOffset === undefined) {
    player.screenScrollPosOffset = scrollDist;
  } else {
    player.screenScrollPosOffset += scrollDist;
  }
  return scrollDist;
}

/** Starts the camera-offset part of Sophia's original 8/9-frame wall transfer. */
export function beginSophiaWallTransitionOffset(
  player: HeroEntity,
  nxStart: number,
  nx: number,
  wallTransEndNx: number,
  inverted: boolean
): { frameCount: number; scrollIncrement: number } {
  const frameCount = inverted ? 9 : 8;
  const defaultOffset = nxStart - nx;
  if (player.screenScrollPosOffset === undefined) {
    player.screenScrollPosOffset = defaultOffset;
  } else {
    player.screenScrollPosOffset += defaultOffset;
  }
  player.sophiaWallTransitionActive = true;

  return {
    frameCount,
    scrollIncrement:
      (wallTransEndNx - nxStart - (player.screenScrollPosOffset - defaultOffset)) /
      (frameCount - 1),
  };
}

/** Applies one BASE_VERT_TMR tick during a Sophia wall transition. */
export function advanceSophiaWallTransitionOffset(player: HeroEntity, scrollIncrement: number): void {
  if (player.sophiaWallTransitionActive && player.screenScrollPosOffset !== undefined) {
    player.screenScrollPosOffset += scrollIncrement;
  }
}

/** Mirrors attachToWall(): the transition ends and the dummy camera offset is discarded. */
export function finishSophiaWallTransitionOffset(player: HeroEntity): void {
  player.screenScrollPosOffset = undefined;
  player.sophiaWallTransitionActive = false;
}
