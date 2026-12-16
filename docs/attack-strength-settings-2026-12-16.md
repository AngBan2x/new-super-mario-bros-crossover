# Attack Strength settings — 2026-12-16

## Scope

This change ports the original Attack Strength configuration as a persistent user preference. It does not yet alter combat damage. The runtime damage application remains intentionally gated on the coordinated enemy-health and attack-damage migration.

## Original behavior verified

- `AttackStrength.as` defines five choices in this order: Very Weak (0.66), Weak (0.75), Normal (1.0), Strong (1.75), Very Strong (3.0).
- `GameSettings.as` defaults `attackStrength` to `AttackStrength.Normal` and resets it to Normal with the difficulty settings.
- `DifficultySettingsMenu.as` exposes the option and cycles the enum.
- `GameSettings.saveData()/loadData()` persists the setting.
- `StatManager` transfers the selected strength to `DamageValue.dmgMult` at run initialization and after loading saved settings.

## Port implementation

- Added the typed `AttackStrength` setting to `GameSettingsState`.
- Added `attackStrength: 'normal'` to `DEFAULT_SETTINGS`.
- Added an Attack Strength row to General Options with the same five choices and wraparound order.
- Existing settings persistence serializes the full settings object to local storage. Existing settings loading merges saved values over `DEFAULT_SETTINGS`, so installations with older settings automatically receive Normal without a migration prompt.
- The active game's existing `settingsSnapshot` receives the settings object; the selected value is therefore available to the future damage migration.

## Deliberately not changed

- `normalizeSourceDamage()` is not connected to live attack call sites yet.
- Enemy HP and current simplified combat damage remain unchanged.
- This avoids changing the effective damage scale before every implemented attack, enemy health profile, state threshold, pierce rule and special defeat path is migrated coherently.

## Verification

- `bun run test`: 631 tests passed across 22 files.
- `bun run lint` (TypeScript `tsc --noEmit`): passed.
- `bun run build`: passed; Vite retains the existing advisory that the main minified chunk exceeds 500 kB.
- Playwright full suite: 7/7 passed. Dedicated Attack Strength UI/persistence test: 1/1 passed, verifying the five-option wraparound path and reload persistence.
- `git diff --check`: passed.
