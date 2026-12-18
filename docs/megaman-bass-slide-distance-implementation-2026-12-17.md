# Mega Man / Bass slide distance correction — 2026-12-17

## Scope

Correct the measurable horizontal slide contract used by Mega Man and Bass. This is a focused movement slice, not a claim of complete slide or Charge Kick parity.

## Original-source contract

Inspected `src/com/smbc/characters/base/MegaManBase.as`:

- `SLIDE_SPEED = 300` px/s.
- `TOT_SLIDE_DIST = 125` px.
- `SLIDE_SPEED_WATER = slideSpeed` and `TOT_SLIDE_DIST_WATER = TOT_SLIDE_DIST`: water does not change the slide's speed or travel distance.
- `slide()` records `slideStartX` and `slideEndX` from the player's starting X and facing direction, sets horizontal velocity to ±300, then enters `ST_SLIDE`.
- The source exits slide on reaching the end coordinate, moving back past the start, or hitting a wall (subject to its `ceilingAboveSlide` handling).
- `skinDisableSlide` is true for Mega Man source skins 16, 17, 25 and 26, and Bass source skins 7 and 8. A disabled skin only slides when Charge Kick is the primary weapon or the active secondary and at least 4 energy is available; otherwise Down+Jump falls through to the normal jump.

## Port correction

- Replaced the previous 320 px/s and 340 ms approximation with the source 300 px/s and 125 px contract.
- Added an explicit `slideEndX` and locked `slideDirection`; the port clamps the final movement to the source endpoint rather than allowing frame-step overshoot.
- Keeps the slide active based on remaining distance, not a fixed duration. It ends early when horizontal collision stops velocity.
- Uses the same speed/distance while `player.inWater` is true.
- Prevents retriggering a second slide before the current one ends and prevents starting a slide while carrying the Super Arm brick.
- Resolves curated skins through `sourceSkinNum` and applies the source slide-disabled skin set. An active primary or secondary Charge Kick with at least 4 energy enables the slide on those skins.

## Regression coverage

Added to `src/__tests__/physicsCollision.test.ts`:

- Mega Man and Bass each travel exactly 125 px at 300 px/s, including the water-state case.
- Left-facing slide travels exactly 125 px in the opposite direction.
- All six source slide-disabled skin IDs jump without Charge Kick; funded primary/secondary Charge Kick enables the slide, while an underfunded slot does not.
- Tests advance at 50 ms steps to verify the endpoint clamp is independent of a 60 fps-only timer assumption.

## Verification

- Focused `physicsCollision.test.ts`: 346/346 passed after adding slide-distance and skin-restriction cases.
- Full `bun run test`: **803/803 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; Vite retains the existing large-chunk warning (main JS 620.00 kB minified).
- `bun run test:e2e -- --grep-invert audio`: **5/5 passed**, including title-to-gameplay smoke and Mega Man weapon selection/attack input.

## Remaining parity gaps

- Original `ceilingAboveSlide` is now modeled for solid map tiles and moving platforms using the source 50px proximity and overhead band. The slide remains active past `slideEndX`, and the extended movement is not snapped back when clearance returns. A continuous low-ceiling regression test covers this path; wall/edge and direction-reversal details still need Flash comparison.
- Skin restrictions are enforced for the source IDs represented by the port metadata and known Bass Quick Man IDs. Additional legacy/uncurated skin mappings still need verification.
- The original `slide()` also rejects carrying-item and certain shooting states; this slice blocks Super Arm carry but does not yet mirror every source shooting-state guard.
- Exact slide pose, hitbox transitions, dash-jump behavior, live Charge Kick graphic attachment and manual Flash comparison remain pending.
- No release or production deployment is authorized; the user's personal acceptance remains required.


## Ceiling-clearance follow-up — 2026-12-18

- Source review of `MegaManBase.checkState()` confirmed `SLIDE_CEILING_CHECK_DIST = 50`, `SLIDE_TOP_OFS = 30`, and `SLIDE_BOT_OFS = 10`; `ceilingAboveSlide` is recomputed from nearby `Ground` geometry each state check.
- Added `hasMegaManSlideCeiling()` over solid map tiles and moving platforms, using the source overhead band and 50px center-distance threshold.
- The slide now remains active beyond the nominal endpoint while that overhead band is obstructed. It preserves the extended travel distance when clearance returns instead of snapping the player back to `slideEndX`.
- Regression coverage includes a continuous low ceiling; the existing clear-ceiling 125px travel tests remain green for Mega Man and Bass.
- Focused slide travel tests: **4/4 passed**.
- Full `bun run test`: **804/804 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite chunk-size warning remains (main JS 620.72 kB minified).
- This does not close shooting-state guards, input-driven slide reversal/`stopSlide`, complete pose/hitbox parity, or manual Flash acceptance.
