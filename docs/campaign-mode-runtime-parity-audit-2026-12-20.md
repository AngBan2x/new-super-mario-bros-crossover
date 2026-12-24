# Campaign Mode Runtime Parity Audit — 2026-12-20

## Finding

The web menu exposes four campaign modes (`standard`, `single_char`, `random_char`, `survival`). Standard's normal stage-clear transition and per-character progression carry are implemented. Random Character reselects on normal next-level transitions and ordinary death/reload. Survival now implements the fallen-character roster, no-life-loss death transition, living-character handoff, revival gates, one-life revival selection, save/load persistence, and roster-exhaustion Game Over. The remaining major Survival gap is the source-equivalent two-upgrade strengthening flow for living characters.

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
- Survival's fallen roster and core revival lifecycle are now integrated: the initial roster is fallen, the first selection costs one life, death marks only the active character fallen without consuming a life, a living character can be selected after another falls, designated world/warp gates reopen revival, and the run ends when every enabled roster entry is fallen. State is persisted with the saved run, including zero lives. Living-character strengthening remains deliberately disabled until two source-equivalent random pickup effects can be applied. See [Survival roster/revival source audit](./survival-campaign-roster-revival-source-audit-2026-12-20.md) and [Survival runtime integration](./survival-runtime-integration-2026-12-20.md).

## Required implementation boundary

Survival's core roster lifecycle is implemented. The remaining strengthening feature still requires source-equivalent per-character available/viewed upgrade progression, tier and replacement rules, verified pickup-effect mappings, two real pickup applications, and persistence of the progression state. Do not expose living-character strengthening until that chain is complete.

## Priority and verification

- Standard's normal stage-clear character selection and Random Character's ordinary death/next-level reselection are implemented.
- Survival's initial revival, one-life cost, living-character handoff, final-roster Game Over, and Infinite Lives behavior have browser coverage. World-boundary revival and dedicated Standard/Random Character browser journeys remain pending.
- Source-equivalent two-upgrade strengthening remains a Survival parity gap. Original-Flash manual comparison remains pending; do not claim full-game acceptance.
- Full Flash comparison remains pending. No release or deployment is authorized.
