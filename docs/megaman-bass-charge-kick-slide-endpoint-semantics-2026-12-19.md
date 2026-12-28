# Mega Man / Bass Charge Kick Slide Endpoint Semantics — 2026-12-19

## Scope

This audit isolates the nominal 125px Charge Kick/slide endpoint and its completion threshold for Mega Man and Bass. It does not change the slide speed, nominal distance, low-ceiling continuation, reversal, wall collision, or airborne transition rules.

## Original source contract

`src/com/smbc/characters/base/MegaManBase.as` defines `SLIDE_SPEED = 300` and `TOT_SLIDE_DIST = 125` (with the same distance in water). `slide()` stores `slideStartX` and `slideEndX` from the character's current `nx` coordinate.

In `checkState()`, slide completion uses strict comparisons:

- Facing right: `nx > slideEndX`.
- Facing left: `nx < slideEndX`.

The equality case does not complete the slide. The source also does not clamp `nx` back to `slideEndX`; the character exits after crossing the nominal endpoint. The nearby-ceiling branch may continue the slide beyond the endpoint until clearance is restored.

## Confirmed port discrepancy

The port previously used inclusive `>=` / `<=` comparisons and clamped the player coordinate to the nominal endpoint when the slide ended. That differed from the source in two observable ways: it ended on the exact endpoint frame and removed any frame-step overshoot.

## Correction

`src/engine/physics.ts` now uses the source's strict directional comparison and no longer clamps the player's position to `slideEndX` when completing the slide. The existing low-ceiling extension still uses the nominal endpoint as its threshold and continues until overhead clearance is available.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` now covers:

- exact endpoint equality while facing right and left (slide remains active);
- completion after crossing the nominal endpoint in both directions;
- the bounded frame-step overshoot at the existing 300px/s movement cadence;
- the existing low-ceiling continuation beyond the nominal endpoint.

## Verification boundaries

The local targeted Vitest invocation is currently blocked before test collection by the existing runner initialization error: `TypeError: Cannot read properties of undefined (reading 'config')` at a `describe()` declaration. No local Vitest pass is claimed. Lint, build, full CI tests and browser smoke tests will be recorded against the exact commit after this change is published.

Manual comparison against the original Flash build remains pending and is required for final acceptance. No release or deployment is authorized by this change.
