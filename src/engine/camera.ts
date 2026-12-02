/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SCREEN_WIDTH } from '../data/catalog';
import { GameState } from '../types';

const DEFAULT_SCROLL_EDGE = SCREEN_WIDTH / 2;
const RIGHT_EDGE_WITHOUT_LEFT_SCROLL = 240;
const BOWSER_SCROLL_SPEED = 150;
const BOWSER_AXE_SCROLL_OFFSET = 8;
const AUTO_SCROLL_SPEED = 100;

/** Reproduces Level.scrollScreen() using world-space coordinates. */
export function updateCamera(state: GameState, dt: number): void {
  if (state.cameraDisabled || state.mode === 'paused' || state.mode === 'title') return;

  const player = state.player;
  const maxCameraX = Math.max(0, state.worldWidth - SCREEN_WIDTH);
  let cameraX = state.cameraX;
  let leftEdge = state.cameraLeftScrollOverride ?? state.cameraLeftScrollPosition ?? DEFAULT_SCROLL_EDGE;
  let rightEdge = state.cameraRightScrollOverride ?? DEFAULT_SCROLL_EDGE;
  const scrollsLeft = state.cameraScrollsLeft ?? true;

  if (state.cameraAutoScroll) {
    const shift = (state.cameraAutoScrollSpeed ?? AUTO_SCROLL_SPEED) * dt;
    const appliedShift = Math.max(0, Math.min(shift, maxCameraX - cameraX));
    cameraX += appliedShift;
    player.x += appliedShift;
    state.cameraX = cameraX;
    if (cameraX >= maxCameraX) state.cameraAutoScroll = false;
    return;
  }

  const bowser = state.enemies.find(
    (enemy) =>
      (enemy.kind === 'bowser' || enemy.kind === 'bowser_fake') &&
      enemy.state !== 'dead' &&
      enemy.x >= cameraX &&
      enemy.x <= cameraX + SCREEN_WIDTH
  );

  if (state.cameraKeepPlayerOnRight) {
    rightEdge = SCREEN_WIDTH - player.width / 2 - BOWSER_AXE_SCROLL_OFFSET;
    leftEdge = DEFAULT_SCROLL_EDGE;
  } else if (bowser && state.mode === 'playing') {
    rightEdge = SCREEN_WIDTH - BOWSER_AXE_SCROLL_OFFSET;
    leftEdge = SCREEN_WIDTH * 0.1;
    state.cameraLeftScrollPosition = leftEdge;
    if (player.x - cameraX > leftEdge) {
      cameraX = Math.min(maxCameraX, cameraX + BOWSER_SCROLL_SPEED * dt);
      state.cameraPlayerUncentered = true;
    }
  } else if (state.cameraPlayerUncentered) {
    if (player.x - cameraX < DEFAULT_SCROLL_EDGE) {
      leftEdge = Math.min(DEFAULT_SCROLL_EDGE, leftEdge + BOWSER_SCROLL_SPEED * dt);
      state.cameraLeftScrollPosition = leftEdge;
    } else {
      leftEdge = DEFAULT_SCROLL_EDGE;
      rightEdge = DEFAULT_SCROLL_EDGE;
      state.cameraLeftScrollPosition = DEFAULT_SCROLL_EDGE;
      state.cameraPlayerUncentered = false;
    }
  }

  if (!scrollsLeft && !state.cameraForceScrollLeft && !state.cameraKeepPlayerOnRight && !bowser) {
    rightEdge = RIGHT_EDGE_WITHOUT_LEFT_SCROLL;
  }

  const screenPlayerX = player.x - cameraX;
  if (screenPlayerX > rightEdge) {
    cameraX += screenPlayerX - rightEdge;
  } else if (screenPlayerX < leftEdge && (scrollsLeft || state.cameraForceScrollLeft)) {
    cameraX -= leftEdge - screenPlayerX;
  }

  state.cameraX = Math.max(0, Math.min(maxCameraX, cameraX));
  if (state.cameraForceScrollLeft) state.cameraForceScrollLeft = false;
}
