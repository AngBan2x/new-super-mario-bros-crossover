/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameState } from '../types';
import { soundManager } from '../utils/audio';
import { updateCamera } from './camera';
import { collectPickups, handlePlayerCombat, updateProjectiles } from './combat';
import { spawnFirework, updateEffects } from './effects';
import { updateEnemiesAndHazards } from './enemies';
import { InputSnapshot } from './input';
import { damagePlayer, PhysicsCallbacks, resolveActivePlayingBgmTrack, updatePlayerPhysics } from './physics';

export interface SimulationCallbacks extends PhysicsCallbacks {}

/** Advances visual-only victory presentation after gameplay input is locked. */
export function updateLevelClearPresentation(state: GameState, dt: number): void {
  if (state.mode !== 'level_clear') return;
  const stepDt = Math.min(dt, 0.05);
  updateEffects(state, stepDt);
  if (state.castleFlag && state.castleFlag.y > state.castleFlag.endY) {
    state.castleFlag.y = Math.max(state.castleFlag.endY, state.castleFlag.y - 90 * stepDt);
  }
}

export function updateGameState(
  state: GameState,
  input: InputSnapshot,
  prevInput: InputSnapshot,
  dt: number,
  callbacks: SimulationCallbacks
): void {
  if (state.mode !== 'playing') return;

  const stepDt = Math.min(dt, 0.05);
  state.elapsedTime += stepDt;

  if (state.eventBannerTimer > 0) {
    state.eventBannerTimer = Math.max(0, state.eventBannerTimer - stepDt);
    if (state.eventBannerTimer === 0) state.activeEventBanner = null;
  }

  // Process staged goal fireworks queue
  if (state.fireworkQueue && state.fireworkQueue.length > 0) {
    for (let i = state.fireworkQueue.length - 1; i >= 0; i--) {
      state.fireworkQueue[i].timer -= stepDt;
      if (state.fireworkQueue[i].timer <= 0) {
        const fw = state.fireworkQueue.splice(i, 1)[0];
        spawnFirework(state, fw.x, fw.y);
      }
    }
  }

  if (state.hitFreezeTimer > 0) {
    state.hitFreezeTimer = Math.max(0, state.hitFreezeTimer - stepDt);
    if ((state.player.transitionTimer ?? 0) > 0) {
      state.player.transitionTimer = Math.max(0, (state.player.transitionTimer ?? 0) - stepDt);
      if (state.player.transitionTimer <= 0) {
        state.player.transitionKind = undefined;
        state.player.liftingPickupKind = undefined;
      }
    }
    return;
  }
  if ((state.player.transitionTimer ?? 0) > 0) {
    state.player.transitionTimer = Math.max(0, (state.player.transitionTimer ?? 0) - stepDt);
    if (state.player.transitionTimer <= 0) {
      state.player.transitionKind = undefined;
      state.player.liftingPickupKind = undefined;
    }
  }

  // Level Countdown Timer (StatManager.as: TIME_LEFT_INT = 397ms, SECONDS_LEFT_START_TIME = 99)
  if (!state.player.dead && !state.player.goalState && !state.player.pipeState && !state.activeCheats?.infiniteTime) {
    state.timeLeft -= stepDt / 0.397;
    if (Math.floor(state.timeLeft) <= 99 && !state.hurryUp) {
      state.hurryUp = true;
      soundManager.playSecondsLeftIntro(() => {
        if (!state.player.dead && !state.player.goalState && state.mode === 'playing') {
          soundManager.setBgm(resolveActivePlayingBgmTrack(state), true);
        }
      });
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      damagePlayer(state, state.player.x, true);
    }
  }

  updatePlayerPhysics(state, input, prevInput, stepDt, callbacks);
  if (
    state.player.goalState?.phase === 'time_bonus' ||
    state.player.goalState?.phase === 'celebrating' ||
    (state.player.goalState?.phase === 'done' && state.player.goalState.waitForWinMusic === true)
  ) {
    updateEffects(state, stepDt);
    return;
  }
  if (state.mode !== 'playing') return;

  handlePlayerCombat(state, input, prevInput, stepDt);
  updateProjectiles(state, stepDt);
  collectPickups(state, stepDt);
  updateEnemiesAndHazards(state, stepDt);
  updateEffects(state, stepDt);
  updateCamera(state, stepDt);
}
