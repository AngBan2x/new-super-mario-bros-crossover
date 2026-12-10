# Phase 4: problem log

Format: symptom, diagnosis, cause, fix, verification, files. Numbered L1, L2, ...

## L1. Goomba animation cycle and fireballs vanishing early (2026-12-10)
- **Symptom (Brave test):** the Goomba's walk cycle did not look like the original; fireballs disappeared before the screen edge.
- **Goomba, cause:** a global clock was used (all Goombas in phase). In the original (`Level.renderLsr`, `MCAnimator.animate`, `Goomba.checkFrame`) every object keeps **its own** frame counter: on each tick of the `ANIM_SLOW` timer (100 ms) it advances one frame (`walkStart` -> `walkEnd` -> `die`, which `checkFrame` sends back to `walkStart` in the same tick), and only while it is on screen (`AO_STG_DCT`) and the game is not frozen. So each Goomba starts at `walkStart` when it appears on screen, they are not in phase with each other, and they stop when they leave it.
- **Fireballs, cause:** they were removed after travelling 540 px from where they were shot (a Phase 3D approximation). The original (`Projectile.checkDosSides`, `destroyOffScreen`) destroys them when **all** of their clip (68x48) is outside the stage.
- **Fix:** `Enemy.tickAnim` with its own counter on `World.time` (new; only advances while the world is not frozen); `Fireball` uses the camera edge (`World.viewLeft`) and half the clip width; without a camera (tests) it keeps the 540 px limit.
- **Verification:** `tests/enemies.ts` (cases 10 and 11).
- **Files:** `core/enemies.ts`, `core/actors.ts`, `core/world.ts`, `graphics/actorsView.ts`.
