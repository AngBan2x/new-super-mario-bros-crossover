# Mega Man / Bass Super Arm — carry foundation (2026-12-16)

## Scope

This is the first implementation slice after the source audit. It models the original empty-Brick pickup eligibility, removes the selected tile from the level grid, stores the carried Brick on the hero, and renders it using the active MegaMan parent-frame arm transform.

It does **not** claim complete Super Arm parity. Super Arm remains unavailable in the weapon selector until the throw, projectile, impact, debris, cleanup and classic secondary-weapon paths are implemented.

## Source contract

The implementation is grounded in:

- `MegaManBase.hitGround()`: pickup requires Super Arm as primary or secondary, the matching attack button held, at least 8 energy, no slide, no existing carried Brick, no active shooting, and the target's `TYPE_SUPER_ARM_GRABBABLE_PAS` property.
- `Brick`: only an ordinary Brick initialized without an item receives the grabbable property; `getPickup(item)` removes it when an item is assigned.
- `ItemBlock`: explicitly removes the grabbable property.
- `MegaManBase.finalCheck()`: the arm is held on `superArm`, and the Brick position is computed from the active parent-frame `MegaManArm` subclip transform, the arm's 34px rendered height, and source offsets X=4 / Y=10.
- `MegaManBase.as`: the held Brick is destroyed on player cleanup; pickup itself does not spend weapon energy.

## Port changes

- Added optional `HeroEntity.superArmCarry` state.
- Added `tryPickUpSuperArmBrick()` with source-backed character, selected-energy-key, held-attack, energy, slide, shooting, carry-state, empty-Brick and ItemBlock/item exclusion checks.
- Pickup removes the original tile from the grid and stores its visual variant. It does not debit energy.
- Physics invokes the pickup check after movement/collision resolution.
- Mega Man/Bass rendering selects the original `MegaManArm.superArm` frame while carrying and positions the Brick from the active `MegaMan` frame's `MegaManArm` subclip transform. The arm height is derived from the extracted frame layer UV (17px × 2).
- Added deterministic tests for successful pickup, item-containing Brick exclusion, ItemBlock exclusion, energy/input/carry guards, and character/slide/shoot guards.

## Current limitation

The current weapon model does not yet expose `superArm` as a selectable `SubWeaponId`, intentionally. Consequently this pickup path is a tested foundation, not yet reachable through normal gameplay. The next implementation slice must add the source-correct selection/secondary mapping and complete throw/projectile/debris lifecycle before enabling the weapon in the selector.

## Verification

- `bun run lint`: passed.
- `bun run test`: 749/749 tests passed (26 files).
- `bun run build`: passed; Vite emitted the existing large-chunk advisory.
- `git diff --check`: passed.
- Playwright and original-vs-port manual acceptance have not yet been run for this feature.
