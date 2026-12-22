# Sophia Viewed-Upgrades Character Isolation — 2026-12-22

## Defect

`createHeroEntity()` previously copied `sophiaViewedUpgrades` from any previous hero. The death/reconstruction carry contains that field regardless of the current character, so switching away from Sophia and later returning could preserve stale viewed IDs and suppress fresh upgrade reveals.

## Fix

The constructor now copies Sophia's viewed IDs only when `prev.type` matches the character being constructed. Same-character death and stage reconstruction still preserve the array; character switches start with an empty viewed set.

## Regression

`survivalCharacterCarry.test.ts` now covers Sophia → Link → Sophia and verifies that neither transition carries stale viewed IDs.

CI must pass on the exact commit. This change does not authorize a release or replace the requested manual comparison.
