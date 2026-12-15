# Link Boomerang Pickup and Boundary Parity Audit — 2026-12-13

## Original-source contract

Inspected `src/com/smbc/projectiles/LinkBoomerang.as` and `src/com/smbc/pickups/Pickup.as`:

- `hitPickup()` captures only `boomerangGrabbable` pickups that are not destroyed or already held, and sets `stopHit`.
- `movePickups()` pins held pickups to the boomerang position, with their vertical center offset by half their height.
- On return, `hitCharacter()` destroys the boomerang and hands every held pickup to `link.hitPickup()`.
- `checkLoc()` calls `changeDir()` at the top, bottom, right, or left stage bound.
- `changeDir()` is idempotent after return starts and reverses both velocity components.
- `hitEnemy()` also calls `changeDir()`; ordinary enemies are not damaged by the boomerang. Bowser is additionally remembered in the original hit-object dictionary.
- `Pickup.as` marks `REG_` and `UPG_` items grabbable, and block-emerging pickups grabbable except `MAIN_TYPE_FAKE`. `PickupInfo.VINE` is `NON_vine`; `PipeTransporter.as` explicitly disables capture.
- `Coin`, `Mushroom`, and `FireFlower` explicitly opt in.

## Port changes

- `PickupEntity.boomerangGrabbable` carries the original eligibility decision; `boomerangCapturedBy` is the port equivalent of `stopHit` plus the boomerang's held-item collection.
- Block pickups preserve `NON_` exclusions; vine and pipe transporters are explicitly excluded. Level coins and Sophia's `REG_` ammo drops are marked grabbable.
- `collectPickups()` ignores captured pickups so Link cannot collect them before delivery.
- Both Link boomerang variants reverse at all four world-stage boundaries. Enemy contact reverses velocity once and does not apply normal projectile damage.
- Captured pickups follow their boomerang and are applied to Link only when the returning boomerang overlaps the player's collision bounds.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` covers boundary reversal, eligible pickup capture, non-grabbable pickup exclusion (including `NON_vine` and pipe transporter), normal collection suppression, and delivery to Link.

## Verification

The focused physics suite passed (225 tests in that file). Final verification on this change: full Vitest suite (501 tests), TypeScript check, production build, and Playwright startup smoke test. The build retains the existing >500 kB chunk-size advisory.

## Remaining limitations

- Bowser's original special `HIT_OBJS_DCT` interaction is not modeled as a separate projectile-side state in this change.
- Browser E2E currently covers application startup only; boomerang gameplay remains covered by deterministic engine tests and still needs visual/manual comparison against the original.

## Verification update — 2026-12-15

The Playwright suite no longer covers startup only: it now enters Mario and Mega Man gameplay and verifies original-media audio and SMB 6-2 pipe transitions. It still has no Link boomerang/pickup gameplay journey. Pickup capture, follow, and delivery remain covered by deterministic engine tests and require a dedicated browser/manual comparison against the original. Bowser's separate original hit-object interaction remains open.
