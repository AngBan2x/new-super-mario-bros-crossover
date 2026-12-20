# Campaign Mode Runtime Parity Audit — 2026-12-20

## Finding

The web menu exposes four campaign modes (`standard`, `single_char`, `random_char`, `survival`). Random Character already reselects a character during the ordinary next-level transition in `App.tsx`; the remaining modes do not yet reproduce the complete original campaign lifecycle. In particular, Standard does not return to character selection at each level boundary, and Survival has no fallen-character roster.

## Original ActionScript contract

- `ScreenManager.createLevel()` branches on `GameSettings.campaignMode` whenever a new level is created:
  - Modes other than `SINGLE_CHARACTER` and `SINGLE_CHARACTER_RANDOM` enter `CharacterSelect`.
  - `SINGLE_CHARACTER_RANDOM` calls `StatManager.setRandomCharNum()` and proceeds with that selected character.
  - `SINGLE_CHARACTER` continues with the already selected character.
- `ScreenManager.loadNewLevel()` sets `statMngr.newLev = true` and calls `createLevel()`, so the campaign-mode selection policy is applied again at level reload/transition, not only at the initial new-game menu.
- `StatManager.playerDie()` outside Survival normalizes the current character's player state and consumes a life. In Survival it marks the current character `PS_FALLEN` and records that state in `pStateVec` instead.
- `EventManager.checkGameOver()` reloads the level in Survival while `checkPStateVecForAllZeroes()` reports at least one character not fallen; it enters game over only when the roster is exhausted.
- `CharacterSelect.setSelection()` checks the selected character's `pState` and marks fallen characters visually, preserving the roster-level death state.

## Web-port comparison

- `App.tsx` already calls `pickRandomCharacter(selectedChar)` for `random_char` on the normal next-level transition. This is implemented for stage progression.
- The death callback in `GameCanvas.tsx` reconstructs the same `st.player.type` directly. Unlike the original `loadNewLevel()` path, it does not reapply Random Character selection on a death/reload.
- `standard` and `single_char` currently share the same next-level flow: both retain `selectedChar` and proceed to `pre_level`. The original Standard mode returns to `CharacterSelect` for each new level; Single Character continues with the selected character.
- `survival` has no fallen-character roster. `GameCanvas.onPlayerDeath` always decrements lives (unless Infinite Lives is enabled) and respawns the same character; it never marks a character fallen or routes to roster selection.

## Required implementation boundary

Survival is a campaign-lifecycle feature, not a safe one-line conditional. Correct implementation needs campaign-scoped per-character state (fallen state, upgrades/resources and selected-character persistence), roster-aware character selection, and Survival game-over evaluation across the eligible roster. Standard-mode selection and Random Character death-reload selection are smaller independent follow-ups, but should be tested against the same level-boundary/reload contract.

## Priority and verification

- Treat Standard and Survival campaign-mode runtime parity as Phase 2/3 blockers before claiming full-game acceptance.
- Track Random Character's death/reload reselection as a separate gap; normal stage-transition reselection already exists.
- The death-reconstruction correction covers ordinary non-Survival progression only; it does not claim Survival parity.
- No gameplay code change is made in this audit because the Survival roster requires a cohesive campaign-state design.
- Full Flash comparison remains pending. No release or deployment is authorized.
