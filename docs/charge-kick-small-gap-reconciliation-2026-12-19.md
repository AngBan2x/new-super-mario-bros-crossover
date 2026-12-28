# Charge Kick small-gap reconciliation — 2026-12-19

## Original behavior

`Level.gameLoop()` calls `checkCrossSmallGap(player)` after collision resolution when `player.canCrossSmallGaps` is true, the player is no longer grounded, and `player.lastOnGround` is true. Mega Man/Bass enable that flag while grounded in `ST_SLIDE`.

The source routine:
- Floors the player's X position to the current 32px grid column.
- Requires both adjacent columns (one tile left and one tile right) to be strictly inside the level bounds.
- Searches each column for Ground whose `y` exactly equals the player's current `y`.
- Rejects `Platform` objects.
- Calls `player.groundBelow()` using the Ground object on the right, then synchronizes hit points.

The base `AnimatedObject.groundBelow()` sets vertical velocity to zero and snaps to the Ground's top. Mega Man's override deliberately does not run the normal landing transition when `lastOnGround` is already true. Source files: `src/com/smbc/level/Level.as`, `src/com/smbc/characters/base/MegaManBase.as`, `src/com/smbc/characters/Character.as`, and `src/com/smbc/main/LevObj.as`.

## Port implementation

- Added `getMegaManSmallGapSupportY()`, gated by Mega Man/Bass and an active `slideEndX` (the port equivalent of `canCrossSmallGaps`).
- It checks the two neighboring columns, exact floor-grid alignment, both level boundaries, and solid tile collision state. Moving platforms are not considered support.
- It also maps port `SpringEntity` coordinates back to the source grid anchor (`x - TILE_SIZE/2`, `y - TILE_SIZE`) for red springs, matching `GroundNestedColumnDictionary`'s exact `Ground.x` / `Ground.y` column-row keys. Green springs are not treated as Ground support.
- If the right-hand support is `SpringRed`, the port follows `groundBelow(SpringRed)`: queues the saved horizontal velocity/position, starts the 200ms spring compression phase, leaves the player ungrounded, and lets the existing spring-launch lifecycle perform the launch. It does not incorrectly convert a spring into ordinary floor.
- Integrated the check after collision resolution and before the existing grounded-to-airborne Charge Kick cleanup. Ordinary Ground reconciliation restores `onGround`, exact source floor Y, and zero vertical velocity, preserving the active slide and Charge Kick. A SpringRed handoff correctly ends the slide/Charge Kick as the source state leaves Ground.
- No generic coyote-time or broad grounded snap was introduced.

## Regression coverage

- Mega Man and Bass both recover over a one-column gap.
- The two-column rule is independent of facing direction.
- Missing support, platform-only support, non-grid-aligned Y, and either level boundary do not recover.
- Physics integration restores grounded state before the Charge Kick airborne cleanup can run.
- A right-column SpringRed support queues the original spring launch instead of being treated as ordinary floor.
- A left-column SpringRed counts as the required left-side Ground while ordinary right-column Ground remains the support selected for `groundBelow()`.

## Verification

Targeted small-gap tests: 9 passing. Full suite, lint, build, diff checks, and CI are run for the implementation commit. Manual comparison against Flash remains part of final acceptance.
