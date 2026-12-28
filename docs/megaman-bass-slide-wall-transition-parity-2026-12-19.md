# Mega Man / Bass Slide Wall-Transition Parity — 2026-12-19

## Scope

Continue the source-to-port audit of Mega Man/Bass `ST_SLIDE` transitions after the facing-ownership correction. This slice covers wall stops under a low ceiling, persistence while the ceiling remains, and the stop/reversal handoff when the ceiling clears.

## Source contract

Inspection of `src/com/smbc/characters/base/MegaManBase.as` confirms:

- `movePlayer()` handles the opposite direction differently depending on `ceilingAboveSlide`: without overhead clearance it cancels the slide and sets horizontal velocity to zero without changing facing; with a low ceiling it reverses `scaleX` and `vx`, sets `stopSlide`, and updates the Charge Kick graphic facing.
- `checkState()` keeps the slide while overhead clearance blocks termination. Once the ceiling clears, `stopSlide`, passing the slide endpoint, moving back past the start, or a wall in the slide direction can end it.
- A wall stop under a low ceiling must remain stopped while that ceiling remains; it must not automatically restart horizontal movement.
- `setState()` calls `endSlide()` on every transition out of `ST_SLIDE`; `endSlide()` destroys and clears the Charge Kick graphic.

The source constants are `SLIDE_CEILING_CHECK_DIST = 50`, `SLIDE_TOP_OFS = 30`, and `SLIDE_BOT_OFS = 10`.

## Port audit

The port's slide lifecycle in `src/engine/physics.ts` already models the relevant state with `slideEndX`, `slideDirection`, `slideCeilingExtended`, and `slideStopPending`. Its overhead scan applies the same 50px proximity and 30px/10px vertical offsets to solid tiles, platforms, and modeled springs. The collision path stops horizontal velocity on wall contact; the slide remains active while the overhead obstruction remains and terminates after clearance.

No additional runtime behavior change was justified by this audit. In particular, the previous wall-stop and reversal implementation was retained rather than changed speculatively.

## Regression coverage

Expanded `src/__tests__/physicsCollision.test.ts` so both Mega Man and Bass exercise:

1. A wall stop under a low ceiling remains stationary while the ceiling remains.
2. Removing the wall-adjacent overhead obstruction does not restart motion while the remaining ceiling still blocks the slide.
3. Clearing the ceiling ends the stopped slide.
4. Opposite input under a low ceiling reverses facing and slide direction, marks the pending stop, and terminates the slide after the ceiling clears.

## Verification

- Source inspection: `MegaManBase.as` slide movement, state, jump, and side-ground transitions.
- Baseline CI for commit `c7e8cb2de68a636a117c07bbf0c8b5a8a12fabaf`: success, including tests, type-check, build, Playwright Chromium installation, and browser smoke tests. This run predates the additional Bass regression cases in this document; their CI result is pending the new test commit.
- Local targeted Vitest: could not initialize the suite; Vitest v5.1.2 throws `TypeError: Cannot read properties of undefined (reading 'config')` while evaluating the first `describe()` at line 114 (0 tests collected). This matches the previously observed local runner failure and is not reported as a passing test.
- `npm run lint` (TypeScript), `npm run build`, and `git diff --check`: passed. Build retains the existing advisory warning for the 625.84 kB main JS chunk.
- Local Playwright browser smoke: 3/3 passed (application boot, Mario launch, Mega Man weapon selection/attack input).

## Remaining acceptance boundary

This is automated source-contract coverage, not manual Flash comparison. Full in-game visual/behavioral acceptance remains pending user testing. No release or deployment is authorized by this work.
