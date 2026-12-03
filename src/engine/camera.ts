/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { GameState } from '../types';

const DEFAULT_SCROLL_POS = SCREEN_WIDTH / 2;
const NO_LEFT_SCROLL_POS = 240;
const BOWSER_LEFT_SCROLL_POS = SCREEN_WIDTH * 0.1;
const BOWSER_RIGHT_SCROLL_POS = SCREEN_WIDTH - 8;
const BOWSER_SCROLL_SPEED = 150;
const BOWSER_SCROLL_OFFSET = 8;

/**
 * Port of Level.scrollScreen(). The persistent edge positions matter: the
 * original eases the left edge back after Bowser and shifts the right edge
 * during the final exit sequence.
 */
export function updateCamera(state: GameState, dt: number): void {
  const p = state.player;
  if (state.cameraDisabled) return;
  if (p.dead && p.y > state.worldHeight) return;

  let scrollsLeft = state.cameraScrollsLeft ?? true;
  let rightScrollPos = state.cameraRightScrollPosition ??
    state.cameraRightScrollOverride ?? DEFAULT_SCROLL_POS;
  let leftScrollPos = state.cameraLeftScrollPosition ??
    state.cameraLeftScrollOverride ?? DEFAULT_SCROLL_POS;

  if (state.cameraForceShiftToPlayer) {
    if (scrollsLeft) {
      state.cameraForceShiftToPlayer = false;
    } else {
      state.cameraScrollsLeft = true;
      scrollsLeft = true;
    }
  }

  // Original getAxe()/axeEnd() switch camera modes after the bridge has collapsed.
  if (state.axe?.triggered && !state.bridgeCollapse && !state.cameraKeepPlayerOnRight) {
    state.cameraForceScrollLeft = true;
    state.cameraKeepPlayerOnRight = true;
    state.cameraRightScrollPosition = SCREEN_WIDTH - p.width / 2 - BOWSER_SCROLL_OFFSET;
  }

  const playerScreenX = (): number => p.x - state.cameraX + (p.screenScrollPosOffset ?? 0);
  const bossOnScreen = state.mode === 'playing' && state.enemies.some((enemy) => {
    if (enemy.kind !== 'bowser') return false;
    const halfWidth = enemy.width / 2;
    return enemy.x + halfWidth >= state.cameraX &&
      enemy.x - halfWidth <= state.cameraX + SCREEN_WIDTH;
  });

  if (!state.cameraKeepPlayerOnRight) {
    state.cameraRightScrollPosition = undefined;
    if (!bossOnScreen) {
      if (!state.cameraPlayerUncentered) {
        rightScrollPos = state.cameraRightScrollOverride ?? DEFAULT_SCROLL_POS;
        leftScrollPos = state.cameraLeftScrollOverride ?? DEFAULT_SCROLL_POS;
        state.cameraLeftScrollPosition = leftScrollPos;
      } else if (playerScreenX() < DEFAULT_SCROLL_POS) {
        leftScrollPos = (state.cameraLeftScrollPosition ?? BOWSER_LEFT_SCROLL_POS) + BOWSER_SCROLL_SPEED * dt;
        state.cameraLeftScrollPosition = leftScrollPos;
      } else {
        leftScrollPos = DEFAULT_SCROLL_POS;
        rightScrollPos = DEFAULT_SCROLL_POS;
        state.cameraLeftScrollPosition = DEFAULT_SCROLL_POS;
        state.cameraPlayerUncentered = false;
      }
    } else if (scrollsLeft) {
      rightScrollPos = BOWSER_RIGHT_SCROLL_POS;
      leftScrollPos = BOWSER_LEFT_SCROLL_POS;
      state.cameraLeftScrollPosition = leftScrollPos;
      if (playerScreenX() > leftScrollPos) {
        state.cameraX += BOWSER_SCROLL_SPEED * dt;
        state.cameraPlayerUncentered = true;
      }
    }
  } else {
    leftScrollPos = DEFAULT_SCROLL_POS;
    state.cameraLeftScrollPosition = leftScrollPos;
    if (p.goalState?.phase === 'entering' && p.vx === 0) {
      rightScrollPos = (state.cameraRightScrollPosition ??
        (SCREEN_WIDTH - p.width / 2 - BOWSER_SCROLL_OFFSET)) - BOWSER_SCROLL_SPEED * dt;
      state.cameraRightScrollPosition = rightScrollPos;
      if (rightScrollPos < leftScrollPos) {
        rightScrollPos = NO_LEFT_SCROLL_POS;
        state.cameraKeepPlayerOnRight = false;
        state.cameraRightScrollPosition = undefined;
      }
    } else {
      rightScrollPos = SCREEN_WIDTH - p.width / 2 - BOWSER_SCROLL_OFFSET;
      state.cameraRightScrollPosition = rightScrollPos;
    }
  }

  if (!scrollsLeft && !state.cameraForceScrollLeft) rightScrollPos = NO_LEFT_SCROLL_POS;
  if (playerScreenX() > rightScrollPos) {
    state.cameraX += playerScreenX() - rightScrollPos;
  } else if (playerScreenX() < leftScrollPos && (scrollsLeft || state.cameraForceScrollLeft)) {
    state.cameraX += playerScreenX() - leftScrollPos;
  }

  if (state.cameraAutoScroll) {
    const amount = (state.cameraAutoScrollSpeed ?? 100) * dt;
    state.cameraX = Math.floor(state.cameraX + amount);
    p.x = Math.ceil(p.x + amount);
  }

  const axeStillConstrainsCamera = state.axe && (!state.axe.triggered || state.bridgeCollapse);
  const maxCameraX = axeStillConstrainsCamera
    ? state.axe.x + TILE_SIZE / 2 + BOWSER_SCROLL_OFFSET - SCREEN_WIDTH
    : state.worldWidth - SCREEN_WIDTH;
  const maxScroll = Math.max(0, maxCameraX);
  state.cameraX = Math.max(0, Math.min(maxScroll, state.cameraX));
  if (state.cameraAutoScroll && state.cameraX >= maxScroll) {
    state.cameraAutoScroll = false;
    state.cameraDisabled = true;
  }

  // Level.scrollScreen() performs one final recursive pass when a forced
  // shift is requested while left-scrolling is disabled.
  if (state.cameraForceShiftToPlayer) {
    state.cameraForceShiftToPlayer = false;
    state.cameraScrollsLeft = false;
    updateCamera(state, dt);
    return;
  }

  state.cameraY = 0;
}
