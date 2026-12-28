# Head-hit brick-breaking parity — 2026-12-06

## Finding

The port derived head-hit brick-breaking eligibility from generic `powerTier` and a few hard-coded character exceptions. This did not match the original `Character.brickState` state machine and `Brick.hitCharacterBounceOrBreak()`.

Original source evidence:

- `Character.as` initializes `brickState` to `BRICK_BOUNCER`.
- `MarioBase.changeBrickState()` uses `BRICK_BOUNCER` without Mushroom and `BRICK_BREAKER` with Mushroom. Mario and Luigi can therefore break ordinary bricks from below when powered up.
- `MegaManBase.changeBrickState()` uses `BRICK_BREAKER` only when the instance is `MegaMan` and the selected skin is Cut Man NES (`13`) or Cut Man SNES (`21`). Other Mega Man skins and Bass remain bouncers.
- `Samus.changeBrickState()` does not assign `BRICK_BREAKER`; it uses `BRICK_BOUNCER` normally and `BRICK_NONE` in Morph Ball.
- Sophia's state transitions set `BRICK_BOUNCER` on normal floor movement and `BRICK_NONE` while hovering/underwater; they do not set `BRICK_BREAKER`.
- Simon and Ryu inherit the default bouncer state outside Ryu's wall-cling `BRICK_NONE` state.
- `Brick.hitCharacterBounceOrBreak()` breaks a brick only when `player.brickState == BRICK_BREAKER`; otherwise it bounces (or does nothing when `BRICK_NONE`).

## Correction

Added `canBreakBricksOnHeadHit()` to mirror those original character-specific rules:

- Mario/Luigi: powered-up (`powerTier > 0`).
- Mega Man: Cut Man skins 13 and 21 only.
- Every other character: no head-hit brick breaking.
- The explicit `alwaysBreakBricks` cheat still overrides the rule.

Item blocks still dispense their contents on head hits regardless of this ordinary-brick breaking capability.

## Regression coverage

Added direct state-rule coverage for powered/unpowered Mario and Luigi, both Cut Man skins, regular powered Mega Man, Samus, Simon, Ryu, Sophia, Link, Bill, Bass, and the cheat override.

## Validation

- Focused physics collision suite: 198/198 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 426/426 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
