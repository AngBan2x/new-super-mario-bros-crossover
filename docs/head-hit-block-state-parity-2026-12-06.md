# Head-hit block-state parity — 2026-12-06

## Original behavior

The original `Character.as` starts with `brickState = BRICK_BOUNCER`. `Brick.hitCharacterBounceOrBreak()` ignores head contact entirely when `brickState == BRICK_NONE`; a bouncer can trigger a block but cannot break an ordinary brick, and a breaker can break it.

The character sources establish these `BRICK_NONE` cases relevant to upward head contact:

- Samus in Morph Ball (`Samus.changeBrickState()`).
- Ryu while attached to a wall (`Ryu.attachToWall()` sets `BRICK_NONE`; `detachFromWall()` restores `BRICK_BOUNCER`).
- Sophia while hovering, underwater, climbing, wall-oriented, or in the wall-transfer state; her ordinary floor pose is a bouncer, not a breaker.

## Finding and correction

The port previously processed every ceiling block contact regardless of the character's `BRICK_NONE` state. That meant a Morph Ball Samus, wall-clinging Ryu, or hovering/wall-oriented Sophia could still activate a question block from below even though the original character state disables Brick head-hit registration.

Added `canInteractWithBlocksOnHeadHit()` and filtered only `brick` / `qblock` candidates when the character is in one of those `BRICK_NONE` states. Other ceiling solids retain normal collision behavior. The separate `canBreakBricksOnHeadHit()` rule determines whether an eligible head hit breaks an ordinary brick or merely bumps it.

## Regression coverage

Added cases for Samus Morph Ball, Ryu wall-cling, Sophia hover, underwater, wall orientation, and wall transition, plus normal Mario/Sophia floor states. The separate breaker matrix covers powered Mario/Luigi and the two Cut Man skins.

## Validation

- Focused physics collision suite: 199/199 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 427/427 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
