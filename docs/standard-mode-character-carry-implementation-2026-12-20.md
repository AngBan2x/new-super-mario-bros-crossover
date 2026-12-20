# Standard Mode Level-Boundary Character Carry — 2026-12-20

## Source contract

The original `ScreenManager.createLevel()` sends Standard mode through `CharacterSelect` whenever a new level is created. `SINGLE_CHARACTER` continues with the selected character, while `SINGLE_CHARACTER_RANDOM` selects a random character. The existing web `App.handleContinueNext()` already performed random selection on ordinary stage transitions, but Standard shared the Single Character path.

## Implementation

- On a cleared level with another level available, Standard now advances the level selection and returns to the existing `char_select` route instead of immediately launching the next level with the same hero.
- `GameCanvas` reports a `getHeroReconstructionCarry()` snapshot at stage clear. `App` stores that snapshot in an in-memory campaign-scoped map keyed by `CharacterId`.
- When a character is selected for the next Standard level, `GameCanvas` receives that character's last snapshot as `initialPlayerCarry`. This preserves that character's unlocked weapons, upgrades, ammo/resources, health/power and control preferences without carrying movement/combat transients.
- The stage score, coins and lives are retained across the intervening character-select screen.
- A fresh run and loading a saved run clear this in-memory roster map. The current save format does not persist per-character campaign snapshots.
- Random Character retains its normal next-level selection and now also reselects after ordinary death/reload. The dying character's death carry is saved; the newly selected character restores its own prior in-memory snapshot when available.

## Scope and remaining gaps

- This implements Standard's normal stage-clear character-selection boundary and in-session per-character carry.
- It does not implement the Survival fallen-character roster or roster-exhaustion game-over rule.
- Random Character death/reload now selects another character and restores its prior in-memory snapshot when available.
- The per-character snapshots are in-memory only and are not serialized into `SavedRunData`.
- Full Flash comparison and a dedicated end-to-end stage-clear/character-switch journey remain pending. The existing smoke suite verifies boot and character run startup, not this complete transition.
- No release or deployment is authorized.

## Verification

- `bunx vitest run`: 876 tests passed after the Standard and Random Character lifecycle changes.
- `npm run lint`: passed after prop wiring.
- `npm run build`: passed; Vite retains the existing advisory for a 627.12 kB main chunk.
- `npm run test:e2e -- e2e/smoke.spec.ts`: 3/3 passed.
- `git diff --check`: passed.
