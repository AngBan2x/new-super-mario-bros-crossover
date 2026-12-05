# Sophia wheel stop regression — 2026-12-05

## Finding

`Sophia.as` declares `VX_MIN = 5` and assigns it to the inherited `vxMin`. The web movement integrator applied exponential grounded friction (`fx = 0.001`) but never snapped the resulting velocity to zero. Because wheel animation eligibility used `tangentialSpeed > 0`, the wheel timer could continue advancing indefinitely on a surface after Sophia appeared to have stopped.

## Correction

- Grounded Sophia tangential velocity now snaps to zero once friction reduces its magnitude below the original 5 px/s minimum, when neither direction or both directions are held.
- Surface wheel animation uses the same 5 px/s movement threshold. Airborne wheel behavior remains input-driven and hover-engaged wheels remain frozen.
- The original 100/70/45 ms surface wheel cadence and rear-wheel one-frame phase are unchanged.

## Regression coverage

`sophia.test.ts` verifies sub-threshold speed stops the wheel, exactly 5 px/s remains animated, and grounded residual velocity snaps to zero. Full test suite: 9 files, 385 tests passing; TypeScript and production build passed.
