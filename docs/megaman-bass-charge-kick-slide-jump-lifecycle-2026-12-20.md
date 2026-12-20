# Mega Man / Bass Charge Kick Slide-Jump Lifecycle — 2026-12-20

## Scope

Audited the transition from an active Charge Kick slide to a jump initiated by the player. Focus: `MegaManBase.setState(ST_JUMP)` / `endSlide()` and the port's Charge Kick visual/combat lifecycle.

## Original source contract

In `src/com/smbc/characters/base/MegaManBase.as`, `setState(nState)` calls `endSlide()` whenever the current state is `ST_SLIDE` and the next state differs. `endSlide()` destroys `chargeKickGraphic` and clears the reference immediately. `pressJmpBtn()` can invoke `jump()` from an active slide when the overhead-clearance and character/down-input guards allow it.

## Confirmed port discrepancy

The port's slide-jump branch cleared the slide coordinates, direction, timer and ceiling flags, but did not immediately clear its Charge Kick runtime/graphic state. The renderer gates the sprite on the slide timer, so it was hidden, but `chargeKickActive`, `chargeKickSlideStarted`, elapsed time and hit registries remained stale until a later combat update. This did not mirror the source's immediate `endSlide()` cleanup.

## Correction

When a Mega Man/Bass slide jump is accepted, `updatePlayerPhysics()` now immediately clears:
- Charge Kick active/started flags;
- elapsed animation time;
- enemy and ground hit registries.

This is limited to the slide-to-jump transition and does not change weapon selection or the persistent selected Charge Kick subweapon.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` verifies a Mega Man with Charge Kick selected starts the slide graphic state, jumps after releasing Down, and immediately clears every transient Charge Kick field during the jump transition.

## Verification

- Targeted physics collision suite: 397/397 passed.
- TypeScript/lint, production build and Playwright smoke (3/3) passed immediately before this final lifecycle adjustment; rerun against the final commit before treating the block as fully verified.
- Build retains the existing advisory warning for the main JavaScript chunk above 500 kB.
- Manual comparison against Flash remains pending. No release/deployment is authorized.
