# Block hit parity audit — 2026-12-06

## Finding

The port had separate and inconsistent block-hit paths in `src/engine/physics.ts`:

- `hitBlockFromBelow()` handled head impacts, including item dispensing, enemy interaction above the block, and the bump animation.
- `hitBlockWithProjectile()` handled Sophia projectiles, but treated most non-coin contents as immediately consumed without creating the contained pickup. It also used different bump values (`-10` / `80` rather than `-9` / `75`) and did not apply the original above-block interaction.
- The generic player-projectile collision path also routed eligible projectiles through `hitBlockFromBelow()` with `canBreakBrick = damage > 0`, so any positive-damage shot broke an ordinary brick immediately instead of applying the original 125-point health threshold.

This contradicted the original ActionScript implementation in `src/com/smbc/ground/Brick.as`: `hitProj()` queues a confirmed hit; `confirmedHitProj()` calls `bounce()` whenever the block has an item, and otherwise applies projectile damage. `bounce()` runs the shared block bounce flow; item blocks release their contents, while empty bricks take damage / break according to the damage threshold. `startBounce()` also calls `hitObjectsAbove()`.

`ItemBlock.as` overrides `breakBrick()` to call `bounce()`, which means item blocks are activated rather than destroyed by projectile damage. This is important for the same behavior to hold for Sophia shots.

## Changes

- Extracted `bounceItemBlock()` so head impacts and Sophia projectile impacts share the same item-count decrement, final used-block conversion, pickup creation, sound, and bump animation.
- Standardized the bump motion at `-9px` with velocity `75`, matching the head-hit path.
- Extracted `hitEnemiesAboveBlock()` and reused it for block bounce and block break paths, reflecting the original `startBounce()` / `breakBrick()` side effects.
- Sophia and generic player-projectile hits now release non-coin contents instead of silently marking the block used. Multi-coin blocks decrement their remaining count in the same way for both hit sources.
- Generic projectile damage is converted from the port’s 100-point units to the original `DamageValue` scale before applying brick damage. The original `DamageValue.as` confirms, for example, a 100-point Bill normal shot against `HealthValue.BRICK = 125`; two such shots are required, rather than breaking the brick on the first hit.
- Kicked Koopa shells now recognize question/item blocks as `Brick` subclasses too, so they activate contained items instead of passing through them.
- Preserved the original distinction for ordinary bricks: projectiles apply their damage amount; a head hit either bumps or breaks according to the character's brick-breaking ability. The fix does not force all projectiles to behave like head impacts.

## Regression coverage

Added tests covering:

- Same contained Mushroom release and same bump motion from a head hit and a projectile hit.
- Same multi-coin decrement and block animation state from both hit sources.
- Sophia cannon projectile integration: an item block releases its `UPG_hover` pickup and transitions to the used block state.
- Existing Sophia brick damage thresholds, generic projectile damage thresholds, Triple Missile behavior, and kicked-shell item-block interaction remain covered.

## Validation

- `npm test -- --run`: 416/416 tests passed (9 test files).
- `npm run lint`: passed (`tsc --noEmit`).
- `npm run build`: passed.
- `git diff --check`: passed.

The production build still emits the existing Vite advisory that the main JavaScript chunk exceeds 500 kB. It is a bundle-size optimization warning, not a build failure, and is outside this block-behavior correction.

## Remaining validation

Automated simulation and tests establish the state transitions. A visual in-game comparison of the block bump and pickup emergence timing across hit sources remains useful before declaring full 1:1 parity.
