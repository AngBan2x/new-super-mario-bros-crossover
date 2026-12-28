# Coin-block FlyingCoin parity — 2026-12-06

## Original behavior

`src/com/smbc/projectiles/FlyingCoin.as` defines the coin emitted by a `Brick` with `Coin` or `MultiCoin` contents:

- It starts at the block center (`x = b.x + TILE_SIZE/2`, `y = b.y + TILE_SIZE/2`).
- Launch velocity is `-620px/s` (`JUMP_PWR`), with `1550px/s²` gravity.
- It creates a `CoinExplosion` when it rises 120px above the start point, then awards 200 points after a 300ms delay. If it does not explode on ascent, it also explodes when descending to 70px above its start point and awards the same score at `endY + 8`.
- The coin itself is behind ground; the explosion and score pop are separate visual phases.

## Discrepancy and correction

The port's `coin_pop` effect previously started near the block's top, used `-260px/s` and `980px/s²`, lasted only 450ms, and never rendered the original stationary `CoinExplosion` phase.

Updated it to:

- Start at the block center with `-620px/s` launch velocity and `1550px/s²` gravity.
- Transition to a stationary `CoinExplosion` at 120px above its start point after approximately 330ms.
- Award 200 points after the subsequent 300ms delay, placing the score pop at the original `endY + 8` position.
- Render the original `FlyingCoin` and `CoinExplosion` clips in their respective phases.

The coin count still increments immediately when the block is hit, matching `EventManager.getCoin()` in the original.

## Regression coverage

A test verifies launch position and velocity, the upward explosion transition, the delayed 200-point award, and the score effect. It advances effects in game-sized time slices to exercise the actual per-frame integration.

## Validation

- Focused physics collision suite: 202/202 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 430/430 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
