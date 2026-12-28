# MultiCoin block parity audit — 2026-12-06

## Findings from the original

`src/com/smbc/ground/Brick.as` defines the original MultiCoin block behavior:

- `COIN_BRICK_MAX_COINS` is 15, not 10.
- `coinBrickTmrDur` is 6000 ms.
- The six-second timer starts on the first successful hit.
- Reaching the 15-coin limit marks the block as finished. If the timer expires first, the next successful hit gives one final coin and finishes the block.
- Every successful hit uses the shared `bounce()` / `startBounce()` flow.

## Port discrepancies corrected

- Level parsing initialized `MultiCoin` blocks with only 10 remaining coins.
- The port had no six-second timer, so an unexhausted MultiCoin block never transitioned to its final-hit state by timeout.
- The hit path assumed `coinsLeft` was always present, rather than applying the original 15-coin default.

## Changes

- Ordinary `Brick` instances with `ContainedItem=MultiCoin` now initialize with 15 coins.
- `ItemBlock.getPickup()` converts `MultiCoin` to a single `Coin`; the port now preserves that distinction instead of incorrectly giving question blocks the 15-coin timer/count behavior.
- `TileData` tracks the remaining six-second window and the original `lastHit` state.
- The timer starts on the first successful hit and advances with the regular physics tick.
- When the timer expires, the block remains available for one final hit; that hit dispenses a coin and converts the block to the used state.
- The 15th successful hit also converts the block to the used state.
- Head hits and projectile hits use the same `bounceItemBlock()` logic, so both paths share the coin count and timeout behavior.

## Regression coverage

- Fifteen consecutive head hits dispense exactly 15 coins and finish the block.
- A `Brick` with no explicit `coinsLeft` value receives the original 15-coin default.
- XML level parsing keeps `Brick` MultiCoin blocks distinct from `ItemBlock` single-coin blocks.
- After six seconds, the next hit dispenses the final coin and finishes the block.
- Existing head-hit/projectile parity tests continue to cover equal per-hit coin counts and bump state.

## Validation

- Focused physics collision suite: 193/193 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 421/421 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
