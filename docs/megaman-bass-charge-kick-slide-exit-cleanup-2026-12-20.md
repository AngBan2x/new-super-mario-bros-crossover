# Mega Man / Bass Charge Kick Slide Exit Cleanup — 2026-12-20

## Scope

Audited every port transition that ends `ST_SLIDE`: opposite-direction cancellation without a ceiling, wall-stop termination after overhead clearance, natural endpoint crossing, jump-out, and loss of Ground. The comparison target is `MegaManBase.setState()` calling `endSlide()` whenever the current state is `ST_SLIDE` and the next state differs.

## Source and update-order findings

- In `MegaManBase.as`, slide cancellation and natural/wall-stop completion transition through `setState(ST_STAND)`; slide-jump and falling transitions also leave `ST_SLIDE`.
- `endSlide()` immediately destroys the attached Charge Kick graphic.
- In the port frame pipeline, `updatePlayerPhysics()` runs before `handlePlayerCombat()`, and rendering occurs after the simulation step. Combat normally cleared stale Charge Kick fields later in the same frame when `slideTimer <= 0`.
- That later cleanup was not a faithful lifecycle boundary and was not guaranteed on paths where combat returns early (for example, a dead/goal/pipe player). The physics transition itself must end the attached effect and its transient hit state.

## Confirmed discrepancy and correction

Several physics exit paths cleared slide coordinates/timer but relied on the later combat update to clear Charge Kick state. The correction centralizes the source-equivalent transition in `endMegaManSlide(player)`, which clears:

- slide endpoint, direction, ceiling-extension and pending-stop metadata;
- slide timer;
- Charge Kick active/started flags and elapsed time;
- enemy and ground hit registries.

The helper is used by opposite-input cancellation, slide timer/wall-stop termination, natural endpoint crossing, slide jump, and falling out of Ground. Low-ceiling continuation and reversal remain active and do not invoke the helper until the source would leave `ST_SLIDE`.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` now verifies immediate cleanup without calling combat update for:
- opposite-input cancellation (Mega Man and Bass);
- natural endpoint completion (Mega Man and Bass);
- a wall-stopped slide that remains active under a ceiling, then ends when the ceiling clears (Mega Man and Bass).

Existing slide-jump and falling-slide tests continue to cover their separate exits.

## Verification

- Targeted physics collision suite: 397/397 passed.
- Full Vitest suite: 856/856 passed across 32 files.
- `npm run lint`: passed.
- `npm run build`: passed; existing main bundle advisory remains (625.43 kB minified, above 500 kB).
- Playwright smoke: 3/3 passed (application boot, Mario run launch, Mega Man weapon selection/attack input).
- `git diff --check`: passed.
- Manual comparison against Flash remains pending. No release/deployment is authorized.
