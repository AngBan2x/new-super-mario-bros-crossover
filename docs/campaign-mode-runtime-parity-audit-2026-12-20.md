# Campaign Mode Runtime Parity Audit — 2026-12-20

## Finding

The web menu exposes four campaign modes (`standard`, `single_char`, `random_char`, `survival`), but the selected mode is not wired through the gameplay lifecycle. A repository search finds runtime `gameMode` handling only in the new-game menu's `random_char` start-button branch; `GameCanvas` death/reload and `buildGameStateFromParsedLevel` do not branch on the mode.

## Original ActionScript contract

- `ScreenManager.createLevel()` branches on `GameSettings.campaignMode` whenever a new level is created:
  - Modes other than `SINGLE_CHARACTER` and `SINGLE_CHARACTER_RANDOM` enter `CharacterSelect`.
  - `SINGLE_CHARACTER_RANDOM` calls `StatManager.setRandomCharNum()` and proceeds with that selected character.
  - `SINGLE_CHARACTER` continues with the already selected character.
- `ScreenManager.loadNewLevel()` sets `statMngr.newLev = true` and calls `createLevel()`, so the campaign-mode selection policy is applied again at level reload/transition, not only at the initial new-game menu.
- `StatManager.playerDie()` outside Survival normalizes the current character's player state and consumes a life. In Survival it marks the current character `PS_FALLEN` and records that state in `pStateVec` instead.
- `EventManager.checkGameOver()` reloads the level in Survival while `checkPStateVecForAllZeroes()` reports at least one character not fallen; it enters game over only when the roster is exhausted.
- `CharacterSelect.setSelection()` checks the selected character's `pState` and marks fallen characters visually, preserving the roster-level death state.

## Web-port discrepancy

- `GameModeOption` and the new-game menu expose all four modes.
- `random_char` currently changes the initial start selection only; no gameplay-level random selection is performed on subsequent level creation.
- `standard` and `single_char` have no distinct runtime behavior after character selection.
- `survival` has no fallen-character roster. `GameCanvas.onPlayerDeath` always decrements lives (unless Infinite Lives is enabled) and respawns the same `st.player.type`; it never marks a character fallen or routes to character selection.

## Required implementation boundary

This is a campaign-lifecycle feature, not a safe one-line conditional. Correct implementation needs a campaign-scoped per-character state model (fallen state, upgrades/resources and selected-character persistence), a character-selection transition on standard/survival level boundaries, random-character reselection on random-mode boundaries, and Survival game-over evaluation across the eligible roster. These concerns must be implemented and tested together; changing only the death callback would still lose or misapply character state during selection and level reconstruction.

## Priority and verification

- Treat campaign-mode runtime parity as a Phase 2/3 blocker before claiming full-game acceptance.
- The current death-reconstruction correction covers ordinary non-Survival progression only; it does not claim Survival parity.
- No code change is made in this audit because the required campaign-scoped state/selection lifecycle has not yet been designed as a cohesive unit.
- Full Flash comparison remains pending. No release or deployment is authorized.
