# Mega Man / Bass Classic Mode weapon preferences — 2026-12-17

## Source contract

The supplied ActionScript original defines and persists two independent Classic Mode preferences in `GameSettings.as`:

- `megaManWeapon`, default `MegaManSpecialWeapon.MetalBlade`.
- `bassWeapon`, default `MegaManSpecialWeapon.WaterShield`.

The source `resetClassicSettings()` assigns those defaults. Both fields are included in `prepareLoadSave()`, so they are part of the original saved settings contract.

`MegaManBase.classicWeapon` resolves `GameSettings.megaManWeapon` through `getClassicWeapon()`; `Bass.classicWeapon` resolves `GameSettings.bassWeapon` through the same mapping. `secondaryWeapon` is available only in Classic Mode and only while the configured upgrade is active. It is not an independently cycled second slot.

The original `MegaManSpecialWeapon` enum includes Super Arm, Metal Blade, Hard Knuckle, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Water Shield, and Screw Crusher.

## Port changes in this checkpoint

- Added the source-backed `MegaManClassicWeaponId` type.
- Added `megaManWeapon` and `bassWeapon` to `GameSettingsState`.
- Added source-matching defaults (`metal_blade`, `water_shield`) to `DEFAULT_SETTINGS`.
- Added a regression test for both defaults.
- Existing settings hydration merges parsed settings over `DEFAULT_SETTINGS`, so existing browser saves without these fields are migrated without dropping their other settings. The standard settings persistence path also serializes the new fields.

## Deliberate limits

- The preferences are represented and persisted, but no new Options UI selector is exposed in this checkpoint.
- The derived secondary weapon, physical attack-button swapping, Super Arm secondary pickup, and character-specific Select behavior are not implemented here.
- Unsupported weapon behaviors remain unselectable in the primary weapon cycle; this preference type is a settings contract, not a claim that every original weapon has been ported.

## Verification

- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.
- Full Vitest suite via the repository's CI-matching Bun runtime: 761/761 tests passed across 30 files. The earlier `npm`/Node 26 local Vitest invocation issue does not occur under Bun 1.4.5.
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): 4/4 passed (settings persistence, app boot, Mario launch, Mega Man primary weapon selection/attack input).
- GitHub Actions has not reported a run for commit `74233c3` yet; no remote CI result is claimed.
- No manual Flash comparison, release, or deployment was performed.
