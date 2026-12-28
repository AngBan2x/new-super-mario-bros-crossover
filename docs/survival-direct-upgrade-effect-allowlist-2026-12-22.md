# Survival direct upgrade effect allowlist — 2026-12-22

## Purpose

The Survival strengthening flow must not select a catalog upgrade unless the TypeScript pickup runtime applies a verified character-specific effect for that exact pickup. Catalog membership, a generic Mushroom/Fire Flower bundle, or an effect for a different character is insufficient.

## Allowlist

The new `src/engine/survivalUpgradeEffects.ts` is a conservative character/pickup allowlist derived from explicit cases in `applyPickupToHero` (`src/engine/combat.ts`):

| Character | Directly supported pickup IDs |
|---|---|
| Link | `UPG_bow`, `UPG_bombBag`, `UPG_quiver` |
| Mega Man | `UPG_superArm`, `UPG_chargeKick` |
| Bass | `UPG_superArm`, `UPG_chargeKick` |
| Samus | `UPG_missileExpansion` |
| Ryu | `UPG_scroll` |
| Sophia | `UPG_hover`, `UPG_crusher`, `UPG_wallClimb`, `UPG_ceilingClimb` |

Characters without an explicit allowlist currently return no direct candidates.

## Explicit exclusions

The following examples are intentionally not allowlisted:

- Bundle-only effects: Link Magic Boomerang/Magic Sword, Mega Man/Bass Pharaoh Shot/Water Shield/Screw Crusher, Samus Ice/Wave Beam and Screw Attack, Simon Holy Water/Stopwatch/Cross/Axe, Bill Laser/Machine/Spread, Ryu Fire Wheel/Windmill Shuriken/Jump Slash.
- Missing or unverified individual effects: Link Red Ring, Mega Man/Bass Metal Blade/Hard Knuckle/Flame Blast/Magma Bazooka, Samus Varia Suit, Simon Dagger/Double, Bill Flare, Ryu Sword Extension.
- Starting/never-lose entries and max-tier ammo rewards are not obtainable-tier upgrades and are not candidates for this selector.

These exclusions do not assert that the original game lacks those abilities. They state only that the current TypeScript pickup runtime does not yet provide a verified individual effect suitable for this strengthening path.

## Source evidence

- `src/engine/combat.ts`, `applyPickupToHero`: explicit character checks and state changes for each allowlisted pickup.
- `src/engine/survivalUpgradeCatalog.ts`: active character tier and replacement declarations.
- `src/com/smbc/data/PickupInfo.as`: canonical source pickup identifiers.
- `docs/survival-upgrade-pickup-effect-coverage-2026-12-20.md`: broader direct/bundle/missing comparison.

## Verification boundary

- Added unit tests for the exact character/pickup pairs, exclusions, defensive copying and catalog membership.
- This allowlist is data only. It does not yet connect to the revival selector, execute two pickups, update progression state, or enable strengthening in the UI.
- CI for the exact commit must pass. Original Flash versus web manual comparison remains pending.
