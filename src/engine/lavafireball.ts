/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Source-backed LavaFireBall (Podoboo) projectile lifecycle.
 */
import { SCREEN_HEIGHT } from '../data/catalog';
import { GameState, LavaFireBallEntity } from '../types';
import { aabbOverlap, damagePlayer, getHeroCollisionBounds } from './physics';

export const LAVA_FIRE_BALL_INITIAL_WAIT = 0.75;
export const LAVA_FIRE_BALL_MIN_WAIT = 0.75;
export const LAVA_FIRE_BALL_MAX_WAIT = 2;
export const LAVA_FIRE_BALL_LAUNCH_SPEED = 700;
export const LAVA_FIRE_BALL_GRAVITY = 800;
export const LAVA_FIRE_BALL_MAX_FALL_SPEED = 400;

/** Restores LavaFireBall.rearm(): below-screen pose, zero velocity and a randomized wait. */
export function rearmLavaFireBall(
  hazard: LavaFireBallEntity,
  viewportBottom: number,
  random: () => number = Math.random
): void {
  hazard.y = viewportBottom + hazard.height / 2;
  hazard.vy = 0;
  hazard.rising = false;
  hazard.waitTimer = LAVA_FIRE_BALL_MIN_WAIT +
    random() * (LAVA_FIRE_BALL_MAX_WAIT - LAVA_FIRE_BALL_MIN_WAIT);
}

/** Advances the original one-shot wait / ballistic rise / fall / reset cycle. */
export function updateLavaFireBalls(
  state: GameState,
  dt: number,
  random: () => number = Math.random
): void {
  const viewportBottom = state.cameraY + SCREEN_HEIGHT;
  const player = state.player;

  for (const hazard of state.lavaFireBalls ?? []) {
    hazard.animTimer += dt;

    if (hazard.waitTimer > 0) {
      const remainingWait = hazard.waitTimer - dt;
      if (remainingWait <= 1e-9) {
        hazard.waitTimer = 0;
        hazard.rising = true;
        hazard.vy = -LAVA_FIRE_BALL_LAUNCH_SPEED;
      } else {
        hazard.waitTimer = remainingWait;
      }
    } else {
      hazard.vy = Math.min(
        LAVA_FIRE_BALL_MAX_FALL_SPEED,
        hazard.vy + LAVA_FIRE_BALL_GRAVITY * dt
      );
      hazard.y += hazard.vy * dt;
      if (hazard.vy > 0) hazard.rising = false;

      // LavaFireBall resets only after its top edge has passed the stage bottom.
      if (!hazard.rising && hazard.y - hazard.height / 2 > viewportBottom) {
        rearmLavaFireBall(hazard, viewportBottom, random);
      }
    }

    if (player.dead || player.goalState || player.pipeState) continue;
    const bounds = getHeroCollisionBounds(player);
    if (
      aabbOverlap(
        hazard.x - hazard.width / 2,
        hazard.y - hazard.height / 2,
        hazard.width,
        hazard.height,
        bounds.left,
        bounds.top,
        bounds.right - bounds.left,
        bounds.bottom - bounds.top
      )
    ) {
      // Projectile(SOURCE_TYPE_ENEMY) inherits PR_DAMAGES_PLAYER_AGG.
      // It remains a hazard after contact; Character invulnerability handles repeats.
      damagePlayer(state, hazard.x);
    }
  }
}
