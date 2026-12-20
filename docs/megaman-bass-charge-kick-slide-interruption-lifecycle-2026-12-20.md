# Mega Man / Bass Charge Kick Slide Interruption Lifecycle — 2026-12-20

## Scope

Audited interruption of an active `ST_SLIDE` when Mega Man or Bass attaches to a vine, takes damage, dies, enters a pipe, or reaches a level goal. The source lifecycle is controlled by `MegaManBase.setState()`: leaving `ST_SLIDE` immediately calls `endSlide()`, which destroys the attached Charge Kick graphic.

## Source evidence

- Non-fatal damage: `MegaManBase.takeDamageStart()` calls `setState(ST_TAKE_DAMAGE)`.
- Death: `Character.initiateDeath()` calls `setState("die")`.
- Pipe entry: `Character.enterPipeVert()` and `enterPipeHorz()` call `setState("pipe")`.
- Vine attachment: `Character.getOnVine()` calls `setState("vine")`.
- Flagpole: `Character.slideDownFlagPole()` calls `setState(ST_FLAG_SLIDE)`.
- Mega Man's `setState()` calls `endSlide()` whenever the current state is `ST_SLIDE` and the next state differs.

## Confirmed discrepancy

The web port had explicit immediate cleanup for ordinary slide exits, but the separate damage, death, pipe-entry and goal paths did not invoke that cleanup. For example, `damagePlayer()` applied Mega Man/Bass knockback or marked the player dead without clearing the slide endpoint or Charge Kick transient hit state. The pipe and goal handlers similarly switched to their own control flow while leaving the Charge Kick state attached.

## Correction

Reused `endMegaManSlide()` at the transition boundary for:
- non-fatal Mega Man/Bass damage;
- fatal damage/death;
- vertical and horizontal pipe entry;
- vine attachment;
- flagpole goal activation;
- castle axe goal activation.

The helper clears slide endpoint/direction/timer/continuation metadata and Charge Kick active/started flags, elapsed time, and enemy/ground hit registries. It does not change other characters' behavior.

Same-area teleporter relocation was inspected separately. The source `Character.teleport()` only shifts coordinates and refreshes hit points/camera offsets; it does not change character state, so it is not treated as an `endSlide()` transition.

## Regression coverage

Added 12 cases to `src/__tests__/physicsCollision.test.ts` covering Mega Man and Bass:
- non-fatal damage;
- fatal damage/death;
- vertical and horizontal pipe entry;
- vine attachment;
- flagpole goal;
- castle axe goal.

Each verifies cleanup synchronously at the interruption boundary, without waiting for combat or rendering.

## Verification

- Targeted physics collision suite: 407/407 passed.
- Full Vitest suite: 868/868 passed across 32 files.
- `npm run lint`: passed.
- `npm run build`: passed; existing main bundle advisory remains (625.70 kB minified, above 500 kB).
- Playwright smoke: 3/3 passed (application boot, Mario run launch, Mega Man weapon selection/attack input).
- `git diff --check`: passed.
- Manual comparison against Flash remains pending. No release/deployment is authorized.
