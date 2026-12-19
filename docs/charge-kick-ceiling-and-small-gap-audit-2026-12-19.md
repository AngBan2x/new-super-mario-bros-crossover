# Charge Kick ceiling geometry audit — 2026-12-19

## Source contract

The original `MegaManBase.checkState()` resets `ceilingAboveSlide` each update and, while grounded in `ST_SLIDE`, scans every visible, on-screen object in `level.GROUND_STG_DCT`. It first filters by Euclidean distance between the character and Ground hitbox centers (`SLIDE_CEILING_CHECK_DIST = 50`), then tests the slide clearance band:

- Top: `hTop - 30 <= ground.hBot`.
- Bottom: `hBot - 10 > ground.hTop`.
- Horizontal overlap is direction-sensitive: facing right uses `hLft <= ground.hRht && hRht > ground.hLft`; facing left uses `hLft < ground.hRht && hRht >= ground.hLft`.

The same nearby Ground scan is used when leaving the ground during a slide to resolve the player's vertical position before transitioning to `ST_JUMP`. Source references: `src/com/smbc/characters/base/MegaManBase.as`, lines 270, 1001–1054 and 1115–1150.

The port's `hasMegaManSlideCeiling()` already mirrors the distance filter, band offsets, directional edge inclusivity, and checks static solid tile rectangles and moving-platform rectangles. A confirmed omission was `SpringRed`: it is a `Ground` subclass registered in `GROUND_STG_DCT`, but the port represented springs separately and did not include their collision rectangles in the slide-ceiling query.

## Change in this block

- Include live `state.springs` rectangles in `hasMegaManSlideCeiling()`.
- Add a regression test proving a red spring overlapping the source clearance band blocks slide completion.
- No general collision model or other character behavior was changed.

## Small-gap source contract and remaining gap

The original enables `canCrossSmallGaps` while grounded in `ST_SLIDE`, clears it outside slide, and calls `checkCrossSmallGap(player)` after collision resolution when the player was grounded on the previous update but is no longer grounded. That routine samples the grid columns one tile to either side of the player's current grid column, requires non-Platform Ground at the player's current Y in both columns, and calls `groundBelow()` using the right-side Ground before synchronizing hit points.

The port implementation is now recorded in [Charge Kick Small-Gap Reconciliation — 2026-12-19](./charge-kick-small-gap-reconciliation-2026-12-19.md). Static solid tile support, two-column eligibility, exact Y alignment, level boundaries, platform exclusion, and the distinct SpringRed queued-launch handoff are implemented and covered by tests. The implementation preserves SpringRed's ungrounded compression/launch lifecycle rather than treating it as an ordinary tile.

## Verification

The ceiling/SpringRed obstruction block passed its full CI run in commit `6bf9148`. The small-gap reconciliation has its own targeted regression suite and will be verified with the full suite, lint, build, diff checks, and CI in its implementation commit. Manual comparison against Flash remains part of final acceptance.
