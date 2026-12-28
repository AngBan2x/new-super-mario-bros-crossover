# Sophia wheel stop regression — 2026-12-05

## Finding

`Sophia.as` declares `VX_MIN = 5`, assigns it to `vxMin`, and sets `vyMin` to the same value while attached to a wall. The inherited `AnimatedObject.updateLoc()` clamps either velocity component to zero when its magnitude is below the corresponding minimum. The web movement integrator applied exponential grounded friction (`fx = 0.001`) but never reproduced that post-update clamp. Because wheel animation eligibility used `tangentialSpeed > 0`, the wheel timer could continue advancing indefinitely on a surface after Sophia appeared to have stopped.

## Correction

- Grounded Sophia tangential velocity now snaps to zero once friction reduces its magnitude below the original 5 px/s minimum, after the movement update, independent of held direction.
- Surface wheel animation uses the same 5 px/s movement threshold. Airborne wheel behavior remains input-driven and hover-engaged wheels remain frozen.
- The original 100/70/45 ms surface wheel cadence and rear-wheel one-frame phase are unchanged.

## Regression coverage

`sophia.test.ts` verifies sub-threshold speed stops the wheel, exactly 5 px/s remains animated, and grounded residual velocity snaps to zero. Full test suite: 9 files, 385 tests passing; TypeScript and production build passed.
