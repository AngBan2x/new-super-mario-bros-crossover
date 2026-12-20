# Campaign Mode Runtime Parity Audit — 2026-12-20

## Finding

The web menu exposes four campaign modes (`standard`, `single_char`, `random_char`, `survival`). Standard's normal stage-clear transition and in-session per-character carry are now implemented. Random Character already reselects on normal next-level transitions. Remaining campaign lifecycle gaps are Random Character death/reload reselection and Survival's fallen-character roster.

## Original ActionScript contract

- `ScreenManager.createLevel()` branches on `GameSettings.campaignMode` whenever a new level is created:
  - Modes other than `SINGLE_CHARACTER` and `SINGLE_CHARACTER_RANDOM` enter `CharacterSelect`.
  - `SINGLE_CHARACTER_RANDOM` calls `StatManager.setRandomCharNum()` and proceeds with that selected character.
  - `SINGLE_CHARACTER` continues with the already selected character.
- `ScreenManager.loadNewLevel()` sets `statMngr.newLev = true` and calls `createLevel()`, so the campaign-mode selection policy is applied again at level reload/transition, not only at the initial new-game menu.
- `StatManager.playerDie()` outside Survival normalizes the current character's player state and consumes a life. In Survival it marks the current character `PS_FALLEN` and records that state in `pStateVec` instead.
- `EventManager.checkGameOver()` reloads the level in Survival while `checkPStateVecForAllZeroes()` reports at least one character not fallen; it enters game over only when the roster is exhausted.
- `CharacterSelect.setSelection()` checks the selected character's `pState` and marks fallen characters visually, preserving the roster-level death state.

## Web-port implementation and comparison

- Standard now routes to `char_select` after a cleared level when a next level exists, matching the original level-boundary selection policy. The selected next level and score/coins/lives are retained while the player chooses the next hero.
- `GameCanvas` emits a reconstruction carry snapshot on stage clear. `App` stores it in an in-memory `CharacterId`-keyed campaign map and supplies a character's previous snapshot when that hero is selected again. The projection preserves progression/resources and control preferences while excluding movement/combat transients.
- The per-character snapshots are currently in-memory only; they are not serialized into `SavedRunData`. Starting a fresh run or loading a save clears this map.
- Random Character already calls `pickRandomCharacter(selectedChar)` on normal next-level transitions. If the new character has a prior snapshot in the current run, it can now restore it.
- The death callback in `GameCanvas.tsx` still reconstructs the same `st.player.type`; Random Character does not yet reapply random selection on death/reload.
- Single Character continues with the selected character on normal stage transitions.
- Survival still has no fallen-character roster. `GameCanvas.onPlayerDeath` consumes lives and respawns the same character; it does not mark a character fallen or route through roster selection.

## Required implementation boundary

Survival remains a campaign-lifecycle feature, not a safe one-line conditional. Correct implementation needs campaign-scoped per-character state (fallen state, upgrades/resources and selected-character persistence), roster-aware character selection, and Survival game-over evaluation across the eligible roster. Random Character's death/reload reselection is a smaller follow-up, but must be coordinated with character-specific progression snapshots and the existing death reconstruction path.

## Priority and verification

- Standard's normal stage-clear character selection is implemented; a dedicated E2E stage-clear/character-switch journey and manual Flash comparison remain pending.
- Treat Survival campaign-mode runtime parity as a Phase 2/3 blocker before claiming full-game acceptance.
- Track Random Character's death/reload reselection as a separate gap; normal stage-transition reselection already exists.
- The death-reconstruction correction covers ordinary non-Survival progression only; it does not claim Survival parity.
- Full Flash comparison remains pending. No release or deployment is authorized.
