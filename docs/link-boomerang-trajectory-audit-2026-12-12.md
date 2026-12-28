# Link Boomerang Trajectory Audit — 2026-12-12

## Source contract

Inspected the original ActionScript implementation in `src/com/smbc/projectiles/LinkBoomerang.as`:

- Normal/yellow boomerang: speed 300 px/s, outbound distance threshold 150 px, follow acceleration 25.
- Magic/blue boomerang: speed 400 px/s, follow acceleration 60, configured distance 270 px. The source only enables distance-triggered friction for the yellow variant; the blue variant changes direction on enemy contact or stage-boundary contact.
- Both variants use `fxy = 0.000001`, `MIN_FRIC_DIST = 30`, `MIN_MOVE_DIST = 80`, and `ACCELERATION = 2500`.
- Yellow outbound motion begins friction after `level.getDistance(startX,startY,nx,ny) > fDist`; direction changes once a velocity component falls below 100 px/s in magnitude.
- On return, the source steers independently on X and Y toward Link's hitbox center, applies friction per axis within 30 px, and applies the near-player acceleration inside 80 px.
- Enemy contact changes direction. The boomerang does not deal ordinary enemy damage.
- The source checks all four stage boundaries and changes direction instead of being destroyed.
- Pickups are captured only when `pickup.boomerangGrabbable` is true. The original marks them `stopHit`, follows the boomerang, and hands them to Link on return contact. Coins, mushrooms, fire flowers, upgrades and ordinary block pickups opt in; pipe transporters opt out.

## Port discrepancy and change

The previous port used a fixed 0.36-second outbound timer and a simplified 340 px/s direct homing return shared with Simon's cross and windmill shuriken. That did not match Link's source algorithm.

The port now:
- Stores the launch origin and Link boomerang steering parameters on `ProjectileEntity`.
- Uses source speeds of 300/400 px/s.
- Starts yellow boomerang friction after its source-defined 150 px distance rather than a fixed age.
- Uses the source exponential friction, 100 px/s direction-change threshold, per-axis follow acceleration (25/60), 30 px friction distance, 80 px near-player distance, and 2500 px/s² near-player acceleration.
- Keeps Simon cross and windmill shuriken on their separate existing trajectory path.

## Regression

A deterministic Vitest case verifies that the yellow boomerang does not turn based on age alone, travels 180 px in the first 0.6 s, then starts friction and changes direction once its speed falls below the source threshold.

## Known gaps — do not claim full parity

- Magic boomerang stage-boundary reversal is not yet implemented in the port; current generic off-screen handling can remove it.
- Boomerang-grabbable pickup capture, attachment/follow, and delivery to Link are not implemented.
- The source's `Bowser` hit-object special case and all status-property effects need separate validation.
- No Playwright/browser gameplay run was performed; browser automation is unavailable in the connected Windows environment.
- Manual comparison against the original SWF remains pending.

## Verification

Record final test, lint, build, and diff-check results in the commit review. This is a partial trajectory correction, not a complete Link weapon parity claim.

## Verification update — 2026-12-15

Playwright browser automation is now available and exercises playable Mario/Mega Man runs, original-media audio transitions, and SMB 6-2 pipe traversal. There is still no Link-specific boomerang gameplay E2E, so the original source-backed trajectory correction remains supported by deterministic engine tests and still needs a dedicated browser/manual comparison. This replaces the historical note that browser automation was unavailable; it does not change the documented boundary-reversal and pickup-delivery gaps.
