# Explosive collision parity audit — 2026-12-06

## Finding: bomb explosions must not damage bricks

The port's `triggerBombExplosion()` previously scanned nearby tiles and called `hitBlockFromBelow(..., true)` for ordinary bricks. This incorrectly reused the head-hit path to simulate an explosion, causing bricks in the blast radius to break immediately. It also omitted item blocks, producing an inconsistent result depending on the block type.

The original sources establish that neither bomb class damages bricks:

- `src/com/smbc/projectiles/LinkProjectile.as`: Link's bomb starts with `doesntHitBricks = true`. On explosion it enables its enemy/character attack hit targets and adds `PR_PASSTHROUGH_ALWAYS`; `Brick.hitProj()` explicitly rejects projectiles with `PR_PASSTHROUGH_ALWAYS`.
- `src/com/smbc/projectiles/SamusBomb.as`: Samus's morph-ball bomb registers character/enemy hit targets at explosion time, not brick targets.
- `src/com/smbc/ground/Brick.as`: brick projectile collision is a separate registration path; it is not a generic consequence of area damage.

## Correction

Removed the tile-damage scan from `triggerBombExplosion()`. The explosion continues to damage nearby enemies and create its visual/audio effect, but leaves both ordinary bricks and item blocks unchanged.

## Regression coverage

Added parameterized tests for both `link_bomb` and `morph_bomb`. Each test places an ordinary brick and an item block in the blast area and verifies that neither is damaged/activated, no pickup is released, and a nearby enemy still takes damage.

## Validation

- Focused physics collision suite: 191/191 passed.
- TypeScript lint (`npm run lint`): passed.
- Full suite: 418/418 passed (9 test files).
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
