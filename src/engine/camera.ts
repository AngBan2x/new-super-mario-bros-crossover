/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { GameState } from '../types';

/**
 * Port of Level.scrollScreen(). Kept as a pure simulation step so it runs
 * exactly once per physics frame, after player and level-object updates.
 */
export function updateCamera(state: GameState, dt: number): void {
  const p = state.player;
  // After an axe bridge breaks, the exit sequence keeps Mario on the right.
  if (state.axe?.triggered && p.goalState?.phase === 'walking' && !state.cameraKeepPlayerOnRight) {
    state.cameraKeepPlayerOnRight = true;
    state.cameraRightScrollOverride = state.worldWidth - p.width / 2 - 8;
  }

  if (!state.cameraDisabled) {
    const scrollsLeft = state.cameraScrollsLeft ?? true;
    const forceScrollLeft = state.cameraForceScrollLeft ?? false;
    let rightScrollPos = state.cameraRightScrollOverride ?? SCREEN_WIDTH / 2;
    let leftScrollPos = state.cameraLeftScrollOverride ?? SCREEN_WIDTH / 2;
    const bossOnScreen = state.mode === 'playing' && state.enemies.some((enemy) => {
      if (enemy.kind !== 'bowser') return false;
      const halfWidth = enemy.width / 2;
      return enemy.x + halfWidth >= state.cameraX &&
        enemy.x - halfWidth <= state.cameraX + SCREEN_WIDTH;
    });

    if (state.cameraKeepPlayerOnRight) {
      leftScrollPos = SCREEN_WIDTH / 2;
      if (p.goalState?.phase === 'entering' && p.vx === 0) {
        rightScrollPos = (state.cameraRightScrollOverride ?? state.worldWidth - p.width / 2 - 8) - 150 * dt;
        state.cameraRightScrollOverride = rightScrollPos;
        if (rightScrollPos < leftScrollPos) {
          rightScrollPos = SCREEN_WIDTH / 2;
          state.cameraKeepPlayerOnRight = false;
          state.cameraRightScrollOverride = undefined;
        }
      } else {
        rightScrollPos = state.worldWidth - p.width / 2 - 8;
        state.cameraRightScrollOverride = rightScrollPos;
      }
    } else if (bossOnScreen && scrollsLeft) {
      rightScrollPos = SCREEN_WIDTH - 8;
      leftScrollPos = SCREEN_WIDTH * 0.1;
      const screenX = p.x - state.cameraX;
      if (screenX > leftScrollPos) {
        state.cameraX += 150 * dt;
        state.cameraPlayerUncentered = true;
      }
    } else if (state.cameraPlayerUncentered) {
      rightScrollPos = SCREEN_WIDTH - 8;
      leftScrollPos = SCREEN_WIDTH * 0.1;
      const screenX = p.x - state.cameraX;
      if (screenX < SCREEN_WIDTH / 2) {
        leftScrollPos += 150 * dt;
      } else {
        leftScrollPos = SCREEN_WIDTH / 2;
        rightScrollPos = SCREEN_WIDTH / 2;
        state.cameraPlayerUncentered = false;
      }
    }

    if (!scrollsLeft && !forceScrollLeft) rightScrollPos = 240;
    const playerScreenX = p.x - state.cameraX;
    if (playerScreenX > rightScrollPos) {
      state.cameraX += playerScreenX - rightScrollPos;
    } else if (playerScreenX < leftScrollPos && (scrollsLeft || forceScrollLeft)) {
      state.cameraX += playerScreenX - leftScrollPos;
    }

    if (state.cameraAutoScroll) {
      const amount = (state.cameraAutoScrollSpeed ?? 100) * dt;
      state.cameraX = Math.floor(state.cameraX + amount);
      p.x = Math.ceil(p.x + amount);
    }

    const maxCameraX = state.axe
      ? state.axe.x + TILE_SIZE / 2 + 8 - SCREEN_WIDTH
      : state.worldWidth - SCREEN_WIDTH;
    state.cameraX = Math.max(0, Math.min(Math.max(0, maxCameraX), state.cameraX));
    if (state.cameraAutoScroll && state.cameraX >= Math.max(0, maxCameraX)) {
      state.cameraAutoScroll = false;
      state.cameraDisabled = true;
    }
  }

  // The original level scrolls horizontally; vertical positioning comes
  // from the level layout, not a smoothed follow camera.
  state.cameraY = 0;
}
