# Used block animation parity — 2026-12-06

## Original behavior

The original `Brick` and `ItemBlock` clips share `hitMoving` and `hitResting` labels, but retain distinct clip identity. On a successful item-block hit, the block switches to `hitMoving` while bouncing, then to `hitResting` after it returns to its resting position. Invisible `ItemBlock`s end on `hitRestingInvisible`. A normal `Brick` containing an item remains a `Brick` clip, not an `ItemBlock` clip.

## Discrepancy and correction

The port set `kind = 'hard'` immediately for consumed item blocks and rendered every used block as `ItemBlock/hitResting`, even while the block was still rising. This skipped the original moving frame and also lost whether the source object was a `Brick` or an `ItemBlock`, and whether the item block was originally invisible.

Added `usedBlockType` and `usedInvisible` metadata. The renderer now selects the original clip, renders `hitMoving` during the upward/downward bounce, then the appropriate resting label when the block settles.

## Regression coverage

Tests verify that a consumed invisible item block retains ItemBlock identity and invisibility, while a regular Brick with a contained coin retains Brick identity.

## Validation

- Focused physics collision suite: 206/206 passed.
- Full suite: 434/434 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
