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

## Port correction

- Replaced the previous 320 px/s and 340 ms approximation with the source 300 px/s and 125 px contract.
- Added an explicit `slideEndX` and locked `slideDirection`; the port clamps the final movement to the source endpoint rather than allowing frame-step overshoot.
- Keeps the slide active based on remaining distance, not a fixed duration. It ends early when horizontal collision stops velocity.
- Uses the same speed/distance while `player.inWater` is true.
- Prevents retriggering a second slide before the current one ends and prevents starting a slide while carrying the Super Arm brick.

## Regression coverage

Added to `src/__tests__/physicsCollision.test.ts`:

- Mega Man and Bass each travel exactly 125 px at 300 px/s, including the water-state case.
- Left-facing slide travels exactly 125 px in the opposite direction.
- Tests advance at 50 ms steps to verify the endpoint clamp is independent of a 60 fps-only timer assumption.

## Verification

- Focused `physicsCollision.test.ts`: 339/339 passed after adding three slide movement cases.
- Full `bun run test`: **796/796 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; Vite retains the existing large-chunk warning (main JS 619.56 kB minified).
- `bun run test:e2e -- --grep-invert audio`: **5/5 passed**, including title-to-gameplay smoke and Mega Man weapon selection/attack input.

## Remaining parity gaps

- Original `ceilingAboveSlide` can keep a character in slide state past the nominal endpoint until overhead clearance; the current port stops at 125 px regardless of that special ceiling condition.
- The original has skin-specific slide restrictions (including Quick Man Bass skins and selected Mega Man skins); the current port's curated skin IDs still need a verified mapping to all original AS3 skin constants before those restrictions can be implemented safely.
- The original `slide()` also rejects carrying-item and certain shooting states; this slice blocks Super Arm carry but does not yet mirror every source shooting-state guard.
- Exact slide pose, hitbox transitions, dash-jump behavior, live Charge Kick graphic attachment and manual Flash comparison remain pending.
- No release or production deployment is authorized; the user's personal acceptance remains required.
