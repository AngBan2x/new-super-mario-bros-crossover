# Mega Man / Bass Slide Facing Ownership — 2026-12-19

## Scope

Corrects facing changes while Mega Man or Bass is in the Charge Kick/slide state. The change is intentionally limited to the shared facing update; slide cancellation, low-ceiling reversal, movement distance and collision behavior are otherwise unchanged.

## Original source contract

In `src/com/smbc/characters/base/MegaManBase.as`, `movePlayer()` has separate branches for non-slide movement and `ST_SLIDE`:

- Outside `ST_SLIDE`, left/right movement updates `scaleX`.
- During `ST_SLIDE`, opposite input with no `ceilingAboveSlide` stops horizontal velocity and exits to `ST_STAND`; it does not update `scaleX`.
- During `ST_SLIDE` with `ceilingAboveSlide`, opposite input updates `scaleX), reverses `vx`, and marks `stopSlide`.

The original `checkState()` handles slide completion and the low-ceiling continuation separately. Therefore a generic facing update before the port's slide-input branch must not preempt the source-specific behavior.

## Port correction

`updatePlayerPhysics()` now suppresses the generic `p.facing = moveDir` update while a Mega Man/Bass slide is active (`slideEndX !== undefined`). The existing slide-input handler remains the sole owner of facing changes during that state: it changes facing for a low-ceiling reversal, while cancellation without an overhead obstruction preserves the original facing.

## Regression coverage

The cancellation regression now runs for both Mega Man and Bass and asserts that opposite input:

- clears `slideEndX` and `slideDirection`;
- resets `slideTimer` and horizontal velocity;
- preserves the facing direction from the start of the slide.

The existing low-ceiling reversal regression continues to assert that facing changes to the reversed direction.

## Verification and limits

The local targeted Vitest run could not initialize test suites: Vitest 5.1.2 throws `TypeError: Cannot read properties of undefined (reading 'config')` while evaluating `describe()`. The same failure reproduces on the unrelated `catalog.test.ts` suite, so this is recorded as an environment/test-runner failure rather than a regression result. No test pass is claimed from this local run.

`npm run lint` (TypeScript), `npm run build`, and `git diff --check` passed. The production build emits the existing >500 kB main-chunk advisory (625.84 kB). The Playwright smoke spec passed 3/3: application boot, Mario launch, and Mega Man primary weapon/attack input. Targeted Vitest remains blocked by the runner initialization error described above; the same error reproduces on an unrelated suite. CI verification is pending. Manual comparison against the original Flash build remains part of final acceptance.
