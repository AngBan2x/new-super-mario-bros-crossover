# Projectile / hidden block collision parity — 2026-12-06

## Original collision contract

The original ActionScript collision flow in `src/com/smbc/level/Level.as` runs `groundHT()` over the ground collision dictionaries without filtering `Ground.visible`. `Brick.hitProj()` in `src/com/smbc/ground/Brick.as` rejects only disabled/destroyed bricks, `doesntHitBricks`, and `PR_PASSTHROUGH_ALWAYS`; it does not reject an invisible block. For an invisible `ItemBlock`, `ItemBlock.bounce()` makes it visible before running the shared bounce behavior.

This means an invisible block can be activated by a projectile that registers brick hits. The port's general `findOverlappingSolidTiles()` intentionally excludes hidden tiles for character/world solidity, but reusing it for projectile/block detection incorrectly excluded those invisible blocks too.

There are also two explicit projectile exceptions:

- `MarioFireBall.as` sets `doesntHitBricks = true`, adds `PR_PASSTHROUGH_ALWAYS`, and registers only non-brick ground and platforms. It bounces on ordinary ground/platforms, not on bricks or item blocks.
- `SimonProjectile.as` holy-water bottle sets `PR_PASSTHROUGH_ALWAYS` and calls `addAllGroundToHitTestables()`. Brick hit registration rejects it, while its ground collision behavior is handled separately. It must not be stopped by a Brick / ItemBlock.

## Corrections

- Added a projectile-specific block overlap query that includes hidden and visible `brick` / `qblock` tiles, without changing world-solid collision semantics.
- Projectile hits now reveal hidden blocks before applying the normal shared block-hit behavior.
- Sophia bullets/missiles and generic player projectiles use the projectile-specific block query.
- Mario fireballs and Simon holy-water bottles explicitly ignore both visible and hidden brick/item-block tiles while retaining their normal non-brick ground behavior.

## Regression coverage

- Mega Man and Sophia projectiles reveal and activate an invisible item block, releasing its pickup.
- Mario fireballs and holy-water bottles pass through visible and invisible item blocks without revealing, consuming, or dispensing them.
- Existing ordinary projectile, Sophia projectile, and bomb-vs-block tests remain in the same collision suite.

## Validation

- Focused physics collision suite: 197/197 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 425/425 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
