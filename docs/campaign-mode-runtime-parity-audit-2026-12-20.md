# Campaign Mode Runtime Parity Audit — 2026-12-20

## Finding

The web menu exposes four campaign modes (`standard`, `single_char`, `random_char`, `survival`). Standard's normal stage-clear transition and in-session per-character carry are implemented. Random Character now reselects on both normal next-level transitions and ordinary death/reload. Survival's fallen-character roster remains the major open campaign lifecycle gap.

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
- Random Character selects a different character after ordinary death/reload. The dying character's death carry is saved in the campaign map; the newly selected character resumes its own prior snapshot when available, otherwise starts from its constructor baseline.
- Random Character already calls `pickRandomCharacter(selectedChar)` on normal next-level transitions.
- Per-character snapshots are serialized into the optional `SavedRunData.characterStates` field at stage-clear and Random Character death save points, and restored when loading a run. Legacy saves without the field remain compatible. A fresh run starts with an empty snapshot map.
- Single Character continues with the selected character on normal stage transitions.
- Survival still has no fallen-character roster or revival flow. The original initializes every character as fallen, lets the initial revival selection spend one life to revive a character, marks a character fallen on death without consuming a life, and ends the run only when all roster entries are fallen. At designated gates, revival mode can also spend a life to strengthen a living character with two random upgrades. See [Survival roster/revival source audit](./survival-campaign-roster-revival-source-audit-2026-12-20.md).

## Required implementation boundary

Survival remains a campaign-lifecycle feature, not a safe one-line conditional. Correct implementation needs campaign-scoped per-character state (fallen state, upgrades/resources and selected-character persistence), roster-aware character selection, and Survival game-over evaluation across the eligible roster. The current per-character carry map is a useful in-session progression foundation but does not yet model fallen status or saved-run serialization.

## Priority and verification

- Standard's normal stage-clear character selection and Random Character's ordinary death/next-level reselection are implemented.
- Dedicated E2E journeys for Standard stage-clear/character-switch and Random Character death/reselection remain pending, as does manual Flash comparison.
- Treat Survival campaign-mode runtime parity as a Phase 2/3 blocker before claiming full-game acceptance.
- Full Flash comparison remains pending. No release or deployment is authorized.
