# Random Character Death Reselection — 2026-12-20

## Original source contract

- `StatManager.playerDie()` in non-Survival mode resets the dying character's player-state marker to `PS_NORMAL` and consumes a life.
- `EventManager.checkGameOver()` reloads the level while lives remain; `ScreenManager.loadNewLevel()` calls `createLevel()` again.
- `ScreenManager.createLevel()` applies `SINGLE_CHARACTER_RANDOM` by selecting a random character, so a non-terminal death/reload returns with a newly selected hero rather than forcing the same hero to respawn.

## Port implementation

- `GameCanvas` now delegates Random Character death selection to `App` after confirming the death is not terminal (the remaining-life check occurs first).
- `App` selects a different character using the existing `pickRandomCharacter(deadCharacter)` helper, saves the dying character's `getHeroDeathCarry()` projection in the in-memory per-character campaign map, updates the selected character, and returns that newly selected character's prior snapshot if available.
- `GameCanvas` reconstructs the level using the returned character and that character's snapshot. If the character has no snapshot, it starts from its constructor baseline.
- Non-Random modes continue using the existing same-character death reconstruction path. Survival remains explicitly out of scope.

## Verification and limitations

- Full Vitest suite: 878/878 passed, including saved-run snapshot round-trip and legacy-save compatibility tests.
- TypeScript lint/type-check: passed.
- Production build: passed; main chunk is 627.28 kB and still triggers Vite's advisory threshold warning.
- Playwright smoke: 3/3 passed. This smoke suite does not force a death, so Random Character death/reselection still needs a dedicated browser journey and manual Flash comparison.
- Per-character snapshots are included in the optional `SavedRunData.characterStates` field at stage-clear and Random Character death save points; legacy save records remain loadable.
- No release or deployment is authorized.
