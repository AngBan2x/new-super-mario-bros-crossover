# Mario Fireball Ground Contact Axis Audit — 2026-12-12

## Scope

Compare the original ActionScript 3 ground-contact resolution for Mario/Luigi fireballs with the TypeScript projectile update path. This is a narrow correction; it does not claim global projectile parity.

## Original source evidence

- `src/com/smbc/projectiles/MarioFireBall.as` sets `needsAccurateGroundHits = true` during construction and overrides `hitGround(ground, side)`: a `bottom` contact bounces; any other side triggers `blowUp()`.
- `src/com/smbc/data/HitTester.as`, `groundHitTest()`, routes accurate projectiles through `checkLastHitPoints(mc1, true, ground, false)`. This passes the previous projectile hitbox and current ground hitbox to the resolver.
- `HitTester.checkLastHitPoints()` compares previous top/bottom/left/right bounds to determine the contact side.
- `HitTester.calcAxis()` compares vertical and horizontal penetration (`xPenAmt` and `yPenAmt`) when a moving MarioFireBall contacts ground diagonally. The shallower penetration axis determines the contact side.
- `src/com/smbc/level/Level.as` processes deferred `gHitArr` contacts after the first ground collision pass, so the penetration-axis comparison is part of the original collision resolution rather than a generic AABB overlap test.

## Observed port discrepancy

Before this change, `src/engine/combat.ts` classified a Mario fireball floor hit using the bottom tile row and a fixed 6 px tolerance. It did not compare the horizontal penetration of a side-entry contact with the vertical penetration of the tile.

A deterministic regression case uses the original 32 px tile grid, a 16×16 fireball, a diagonal descending approach, and a shallow side overlap. The previous port logic kept the projectile alive and consumed one bounce; the source-side penetration comparison classifies this geometry as a side contact, for which `MarioFireBall.hitGround()` destroys the projectile.

## Correction

The Mario fireball collision path now reconstructs the previous horizontal position, detects entry through either vertical side of the candidate floor tile, and compares horizontal penetration with vertical penetration. A shallower horizontal overlap is treated as a side impact and therefore does not enter the floor-bounce branch.

Other projectile kinds retain their existing collision behavior. The existing floor-bounce response (`vy = -310`, decrementing the bounce count) remains unchanged when the contact is a floor impact.

## Regression coverage

Added deterministic cases in `src/__tests__/physicsCollision.test.ts`:

1. A shallow diagonal side impact destroys the fireball rather than consuming a bounce.
2. A descending fireball landing on a floor tile still bounces and decrements its bounce count.

The side-impact regression failed against the previous implementation and passed after the correction. Both focused regression cases pass after the change.

## Verification status

- Full `bun run test`: 496/496 tests passed.
- `bun run lint`: passed after correcting the mutable tuple typing in the new fixtures.
- `bun run build`: passed; Vite reports the existing large-bundle warning (569.09 kB minified).
- Focused Mario fireball regressions: 2 tests passed after the final fixture typing change.
- `git diff --check`: passed.
- Browser/Playwright validation: not run. Playwright is not installed in the local project dependencies and no browser executable was detected in the connected Windows environment.
- Manual comparison against the original SWF: pending. The source contract is inspected, but visual/gameplay acceptance has not been performed.

## Remaining projectile audit

This audit does not establish parity for Bill's multi-directional weapon shots, Link's boomerang/pickup interactions, enemy hammers, or all projectile/enemy collision pairs. Those remain separate source-to-port comparisons.
