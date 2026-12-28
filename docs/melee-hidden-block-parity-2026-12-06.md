# Melee / hidden ItemBlock parity — 2026-12-06

## Finding

The original `Ground.hit()` routes attack collisions to `hitAttack()`, and `Brick.hitByAttack()` handles attack-box contacts independently of block visibility. `ItemBlock` inherits this path and overrides `breakBrick()` to call `bounce()`, revealing the item block and dispensing its contents.

The port's `hitTilesInMeleeBox()` previously queried `findOverlappingSolidTiles()`, which intentionally excludes hidden tiles for ordinary world solidity. As a result, melee hitboxes could not reach invisible ItemBlocks, despite the original attack collision registration including those Brick objects.

## Correction

Melee attacks now query the same projectile-specific block overlap helper used by projectile collision. This includes visible and hidden `brick` / `qblock` tiles, then delegates to `hitBlockFromBelow()` for the shared reveal, bounce, contents, and brick-break behavior.

This does not make hidden blocks solid for player movement; it only restores their independent attack-hit registration.

## Regression coverage

Extended the existing Link sword / melee collision integration test to hit an invisible Mushroom ItemBlock. It verifies the block becomes revealed, transitions to the used state, and releases the Mushroom pickup.

## Validation

- Focused physics collision suite: 198/198 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 426/426 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
