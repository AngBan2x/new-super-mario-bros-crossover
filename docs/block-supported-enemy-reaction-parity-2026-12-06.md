# Block-supported enemy reactions — 2026-12-06

## Original behavior

`Brick.standingOnGround()` registers the object in `BOUNCE_HIT_DCT`. `Brick.hitObjectsAbove()` invokes `gBounceHit(this)` only for those registered objects, then clears the dictionary on the next ground update. This is not a proximity query: airborne objects passing above a block are not included.

The source audit of every `Enemy.gBounceHit()` override found these behaviors:

- Base `Enemy`: score using `scoreBelow`, create `StarBurst.TYPE_BELOW`, then `die()` (launch `vy=-200`, horizontal impulse ±100, kick sound).
- `FireEnemy`, `SpikeTop`, `Spiney`, and `Barrel`: bounce with `vy=-350`, gravity 1500, and reverse horizontal direction only when left of the block center.
- `KoopaGreen` (including red/blue and winged subclasses): same bounce, then enter shell; original shell timers total 4.95s before walking resumes.
- `Crab`: same bounce and direction rule, then enters angry animation/speed ×1.66, redirected toward the player unless frozen.

`ScoreValue.as` sets below-hit score to 5000 for Bowser, 1000 for Hammer Bros, 200 for Bullet Bills, and 100 for the remaining base enemies.

## Port correction

Replaced the old broad ±10px proximity check with a grounded-contact check: enemy bottom coordinate must match the block top, vertical velocity must be zero, and horizontal bounds must overlap the block. Airborne enemies are left untouched.

Implemented the original special bounce reactions, per-enemy 1500 gravity override, Koopa shell transition, Crab angry state and angry animation labels. Base enemies now use the original below-hit score table, death impulses and StarBurst effect. Shell entities retain horizontal motion during the bounce.

## Regression coverage

- A standing Goomba is affected while an airborne Goomba directly above the same block is not.
- Base death impulse, score pop and StarBurst are asserted.
- Spiny bounce velocity/gravity, Koopa shell state/timer and Crab angry speed are asserted.

## Known remaining parity gap

Original `Enemy.die()` calls `RandomDropGenerator.checkDropItem()` when `dropsItems` is true. The original source defines non-empty character drop arrays only for Link, Samus and Sophia; other characters inherit the empty default, rather than sharing a generic table. Sophia's 25% drops and empty-Brick multiplier (6.25%) were already implemented. On 2026-12-15, the port added Link's modern/classic arrow/bomb selection and Samus's modern/classic missile eligibility to the enemy-death path, corrected the inclusive 0.25 boundary, and suppressed Bowser/BowserFake drops as in `Bowser.as`. See [Enemy death and ammo-drop parity audit](./enemy-death-drop-parity-audit-2026-12-15.md). The original configurable drop-rate offset/debug override, StatManager counters, full status cleanup and character-specific death visuals remain open.

## Validation

- Focused physics collision suite: 204/204 passed.
- Full suite after Sophia enemy and empty-Brick drop integration: 437/437 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
