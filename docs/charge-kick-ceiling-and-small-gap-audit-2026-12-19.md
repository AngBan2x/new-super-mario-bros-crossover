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

## Follow-up correction — SpringRed collision coordinates (2026-12-19)

A deeper comparison of `SpringRed.setColPoints()` with the port's `SpringEntity` representation found that the first ceiling integration used the wrong coordinate origin. The port stores springs as center-X / bottom-Y (`levels.ts` creates them with `centerX` and `bottomY`), while the SWF SpringRed collision rectangle is derived as:

- Left: `spring.x` in the SWF, represented by `springEntity.x - TILE_SIZE / 2` in the port.
- Right: left + the spring's actual width (28px in the level parser).
- Bottom: `spring.y + TILE_SIZE` in the SWF, represented by `springEntity.y` in the port.
- Top: bottom - the spring's actual height.

`hasMegaManSlideCeiling()` now converts the entity coordinates before applying the same distance and directional overlap checks used for Ground objects. The previous rectangle shifted the spring 16px right and 32px down, producing both false positives and false negatives around the clearance band.

Regression coverage now verifies a valid overhead SpringRed, a horizontally adjacent spring that must not obstruct the slide, and the bottom-Y conversion. Verification on 2026-12-19: targeted physics suite 383/383; full Vitest suite 842/842 across 32 files; TypeScript (`npm run lint`) passed; Vite production build passed; `git diff --check` passed; Playwright 9/9 passed. The first full Playwright run had one transient pipe-transition timeout; the isolated pipe test passed, and a complete second run passed all nine tests. Vite still reports the existing >500 kB minified chunk advisory. Manual comparison against Flash remains part of final acceptance.

## Follow-up correction — falling-slide Ground separation (2026-12-19)

The original `MegaManBase.checkState()` has a second use of the same nearby-Ground scan when a character leaves the floor during `ST_SLIDE`. Before changing to `ST_JUMP`, it calls `setHitPoints()`, finds the first nearby Ground object overlapping the same slide clearance band, and sets `ny = ground.hBot + hHeight`. This is the source workaround for the character getting stuck in a wall after falling while sliding.

The port previously ended Charge Kick on losing support but omitted this vertical separation. The scan is now shared through `getMegaManSlideOverheadGroundBottom()`: it preserves the 50px center-distance filter, the directional horizontal edge rules, and the tile/platform/SpringRed rectangles. When a Mega Man/Bass slide loses support, the port now places the hero's bottom-center anchor at the matched Ground bottom plus the current slide hitbox height before clearing slide state.

Regression coverage exercises the fall path for both Mega Man and Bass under a nearby overhead tile, verifying the source-aligned `ground.bottom + slideHeight` position and slide termination. It confirms the 30px Mega Man slide hitbox places the anchor at 446px, while Bass's 48px dash-slide hitbox places it at 464px. Verification: targeted physics suite 386/386; full Vitest suite 845/845 across 32 files; TypeScript (`npm run lint`), production build and `git diff --check` passed. The full local Playwright run was unstable (5/9 passed; failures included startup navigation and time-based audio/pipe/settings timeouts); a separate smoke run passed Mario and Mega Man gameplay but its initial app-mount test timed out waiting for `domcontentloaded`. GitHub Actions run `50524894703` passed all jobs, including browser smoke tests, for this follow-up commit. Manual comparison against Flash remains part of final acceptance.

## Verification

The earlier ceiling/SpringRed obstruction block passed its full CI run in commit `6bf9148`. The SpringRed coordinate correction passed the full local test, type-check, build and E2E suites, and GitHub Actions run `50521619920` passed all jobs. The falling-slide separation passed local Vitest (845/845), TypeScript, build, and GitHub Actions run `50524894703` (tests, type-check, build and browser smoke tests). The small-gap reconciliation has its own targeted regression suite. Manual comparison against Flash remains part of final acceptance.
