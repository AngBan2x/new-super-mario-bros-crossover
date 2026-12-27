/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameState } from '../types';
import { soundManager } from '../utils/audio';
import { collectPickups, handlePlayerCombat, updateProjectiles } from './combat';
import { updateEffects } from './effects';
import { updateEnemiesAndHazards } from './enemies';
import { updateLavaFireBalls } from './lavafireball';
import { InputSnapshot } from './input';
import { updateCamera } from './camera';
import { advanceSceneryAnimationState } from './sceneryAnimation';
import { damagePlayer, PhysicsCallbacks, updatePlayerPhysics } from './physics';
import { updateMegaManEnergyRefill } from './megaManEnergy';

export interface SimulationCallbacks extends PhysicsCallbacks {}

/** Advances visual-only victory presentation after gameplay input is locked. */
export function updateLevelClearPresentation(state: GameState, dt: number): void {
  if (state.mode !== 'level_clear') return;
  const stepDt = Math.min(dt, 0.05);
  advanceSceneryAnimationState(state, stepDt);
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
  // The source calls Level.freezeGame(false) during weapon-energy refills.
  // Its Timer continues while the gameplay loop, scenery and other timers stop.
  if (updateMegaManEnergyRefill(state.player, stepDt)) return;

  state.elapsedTime += stepDt;
  // Level's shared AnimationTimers continue dispatching Scenery during hit-freeze.
  // Normal pause never calls updateGameState, preserving each timer's remaining delay.
  advanceSceneryAnimationState(state, stepDt);

  if (state.eventBannerTimer > 0) {
    state.eventBannerTimer = Math.max(0, state.eventBannerTimer - stepDt);
    if (state.eventBannerTimer === 0) state.activeEventBanner = null;
  }

  if (state.hitFreezeTimer > 0) {
    state.hitFreezeTimer = Math.max(0, state.hitFreezeTimer - stepDt);
    return;
  }

  // Level Countdown Timer (runs unless dead, reached goal, or infiniteTime cheat active)
  if (!state.player.dead && !state.player.goalState && !state.player.pipeState && !state.activeCheats?.infiniteTime) {
    state.timeLeft -= stepDt * 2.2; // ~2.2 game-seconds per real second matching NES SMB
    if (state.timeLeft <= 100 && !state.hurryUp) {
      state.hurryUp = true;
      state.timeWarningIntro = true;
      soundManager.setBgm(state.player.starTimer > 0 ? 'star' : state.areaType, true, state);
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
  updateProjectiles(state, stepDt, input);
  collectPickups(state, stepDt);
  updateLavaFireBalls(state, stepDt);
  updateEnemiesAndHazards(state, stepDt);
  updateEffects(state, stepDt);
  // Level.scrollScreen() runs after the frame's gameplay updates.
  updateCamera(state, stepDt);
}
