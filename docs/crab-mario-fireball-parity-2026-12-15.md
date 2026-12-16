# Crab Mario Fireball Reaction — 2026-12-15

## Source behavior

`src/com/smbc/enemies/Crab.as` is authoritative for this exception:

- `takeDamage` checks the damage source type. A `MarioFireBall` hit while the crab is not angry replaces health with `HEALTH_VALUE_ANGRY = 400`; other attacks call the superclass damage handler.
- After damage, a non-angry crab that is not dying and has health at or below 400 enters the angry walk animation, sets health to 400, multiplies horizontal velocity by 1.66, and faces/moves toward the player.
- The angry transition is suppressed while the freeze status is active. A fireball hit while frozen still applies the 400-health override; it does not yet enter the angry state.
- Later hits, after the crab is angry, use normal superclass damage.

## Port implementation

The projectile collision path now preserves the explicit `mario_fireball` attack identity when calling `damageEnemy`. The crab-specific branch applies only to its first Mario fireball hit.

The current port enemy-health model is still a simplified 1-HP scale, not the source's 600/400 units. Accordingly, the first-hit override restores the crab to its current 1-HP maximum instead of introducing an isolated 4-HP conversion. This prevents the fireball from killing the crab and preserves the source's state transition. A coordinated enemy-health and attack-damage migration remains required before exact numeric health parity can be claimed.

The angry speed multiplier and player-facing direction match the source. The existing renderer maps the `angry` state to `walkStartAngry` / `walkEndAngry`.

## Regression coverage

- First Mario fireball: crab survives, enters angry state, accelerates by 1.66 and faces the player.
- Non-Mario damage remains ordinary damage.
- Subsequent Mario fireballs after the angry transition use ordinary damage.
- A fireball during freeze retains the health override but does not prematurely enter angry state.

## Verification

- Focused physics/collision suite: 298 passed.
- Full unit suite: 630 passed across 22 files.
- `bun run lint`: passed.
- `bun run build`: passed. Vite continues to report the existing >500 kB main-chunk advisory.

## Remaining parity work

- Migrate enemy health and attack damage together from the current normalized approximations to source-backed values.
- Validate the fireball/crab interaction in a browser session using original assets and compare the animation/state timing against the Flash original.
