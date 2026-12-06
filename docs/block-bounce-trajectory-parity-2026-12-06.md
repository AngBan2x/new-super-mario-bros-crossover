# Block bounce trajectory parity — 2026-12-06

## Finding

Although head hits and projectile hits had been routed through the same block state transition, the shared port animation still did not match the original. It started at `-9px` and moved linearly back to zero at `75px/s`, yielding a short 120ms movement.

`Brick.startBounce()` in the original `src/com/smbc/ground/Brick.as` instead resets the block to its resting `yPos`, applies `vy = -BOUNCE_PWR` with `BOUNCE_PWR = 150`, then `Brick.updateGround()` integrates `y += vy * dt` and `vy += GRAVITY * dt` with `GRAVITY = 1000`. The block returns to its resting coordinate when its trajectory reaches `yPos` (about 300ms total). `ItemBlock.bounce()` delegates to this same path.

## Correction

- Block hits now initialize `bumpOffset = 0` and `bumpVel = -150`.
- The physics tick integrates the original `1000px/s²` gravity and clamps the block to rest when it crosses its original vertical position while descending.
- The same integrator is used for head hits, melee hits, projectiles, and shell impacts because they all share the same block transition.

## Regression coverage

A physics integration test checks the initial velocity, the approximately 12.5px peak rise under the port's semi-implicit per-frame integration, and the return to zero after the original ~300ms bounce interval. Existing parity tests assert that head and projectile impacts start with identical block animation state.

## Validation

- Focused physics collision suite: 200/200 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 428/428 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
