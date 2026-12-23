# Samus Classic Mode weapon preference — 2026-12-23

## Original source contract

- `GameSettings.samusWeapon` defaults to `SamusWeapon.WaveBeam`.
- `SamusWeapon` has exactly two values: Ice Beam and Wave Beam.
- `Samus.classicWeapon` resolves the configured preference to `SAMUS_ICE_BEAM` or `SAMUS_WAVE_BEAM`.
- Samus's Classic Fire Flower upgrade bundle includes `classicWeapon`, Screw Attack and missile capacity. `GameSettings.NextClassicWeapons()` advances the selected preference.

## Web implementation

- Added the persisted `samusWeapon` setting with the source default, Wave Beam.
- Added the two-value preference control to General Options.
- Classic Mode Fire Flower grants the configured beam; Modern Mode retains the existing Wave Beam behavior.
- Added unit coverage for the default and selected-beam pickup behavior, plus Playwright coverage for cycling and persistence across reloads.

## Verification

CI is run against the branch commit. Manual comparison with the original remains part of user acceptance; this change does not claim full Samus weapon-cycle parity or implement the original in-game `NextClassicWeapons()` character-rebuild flow.
