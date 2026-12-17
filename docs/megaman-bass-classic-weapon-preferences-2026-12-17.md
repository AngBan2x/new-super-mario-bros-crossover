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
- Added `getMegaManClassicSecondaryWeapon()`, a pure source-contract resolver that selects the character-specific preference only in Classic Mode, only when the corresponding source `UPG_*` upgrade is active and unlocked, and only when the selected behavior is implemented in the port's primary weapon catalog. Mega Man and Bass are resolved independently.
- The resolver deliberately returns `null` for unsupported Magma Bazooka behavior rather than exposing a nonfunctional secondary attack.
- Existing settings hydration merges parsed settings over `DEFAULT_SETTINGS`, so existing browser saves without these fields are migrated without dropping their other settings. The standard settings persistence path also serializes the new fields.

## Deliberate limits

- The preferences are represented and persisted, but no new Options UI selector is exposed in this checkpoint.
- The derived secondary weapon, physical attack-button swapping, Super Arm secondary pickup, and character-specific Select behavior are not implemented here.
- Unsupported weapon behaviors remain unselectable in the primary weapon cycle; this preference type is a settings contract, not a claim that every original weapon has been ported.

## Verification

- `npm run lint`: passed.
- `npm run build`: passed.
- `git diff --check`: passed.
- Full Vitest suite via the repository's CI-matching Bun runtime: 763/763 tests passed across 30 files (including two new Classic Mode resolver cases). The earlier `npm`/Node 26 local Vitest invocation issue does not occur under Bun 1.4.5.
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): 4/4 passed on commit `74233c3` (settings persistence, app boot, Mario launch, Mega Man primary weapon selection/attack input); the later resolver-only code change does not alter UI behavior.
- Latest lint/type-check, production build, and `git diff --check`: passed after the resolver implementation. Existing large-chunk warning remains.
- GitHub Actions has not reported a run for commit `74233c3` or its documentation follow-up; no remote CI result is claimed.
- No manual Flash comparison, release, or deployment was performed.
