# Link Boomerang Enemy Stop Audit ? 2026-12-13

## Scope

Model the enemy stop effect carried by Link's yellow and magic boomerangs, with special attention to Bowser. This is a focused correction to the already implemented outbound/return trajectory; it does not claim complete Link parity.

## Original ActionScript evidence

- `src/com/smbc/projectiles/LinkBoomerang.as:46-69`: the projectile adds `PR_STOP_AGG` with `new StatFxStop(null, 3000, false)`, adds `PR_PIERCE_AGG`, and enables `PR_PASSTHROUGH_ALWAYS`. The property is shared by yellow and blue/magic variants.
- `src/com/smbc/enemies/Enemy.as:174-176`: ordinary enemies accept `PR_STOP_PAS` by default.
- `src/com/smbc/enemies/Bowser.as:94-100`: Bowser explicitly accepts `PR_STOP_PAS` (with Simon's stop-watch strength).
- `src/com/smbc/projectiles/Projectile.as:102-105` and `src/com/smbc/enemies/Enemy.as:550-563`: pass-through projectiles still call `confirmedHitProj`; enemy attack-property checks apply susceptible effects before resolving damage.
- `src/com/smbc/enemies/Enemy.as:544-548`: `HIT_OBJS_DCT` prevents repeat projectile registration against the same enemy. The port's per-projectile `hitIds` already provides this one-hit guard.
- `src/com/explodingRabbit/cross/gameplay/statusEffects/StatFxStop.as:24-30,39-58,74-90`: duration is 3000 ms; `stopAnimation=false` means update and timer processing are stopped, while animation is not explicitly stopped. The effect does not zero velocity.

## Port change

- `ProjectileEntity` collision handling for `boomerang` and `magic_boomerang` now sets `EnemyEntity.stoppedTimer` to at least 3 seconds, does not reduce enemy HP, and retains the existing one-time boomerang reversal.
- `updateEnemiesAndHazards` counts down the stop duration and skips enemy AI/update logic while the effect remains active. The animation clock continues, matching `stopAnimation=false`; velocity is preserved.
- The effect is modeled for the base Enemy contract, not only Bowser, because `Enemy.as` grants `PR_STOP_PAS` by default. Bowser's explicit property is also covered.

## Regression coverage

- Bowser contact: no HP loss, 3-second stop, boomerang reverses.
- Stopped Bowser: position and attack timer remain unchanged during the stop; attack logic resumes after expiration.

## Verification

- `bun run test -- src/__tests__/physicsCollision.test.ts`: 227 tests passed after this change.
- Full suite, type-check, production build, and diff hygiene are recorded below after final verification.
- Manual original-vs-port gameplay comparison remains pending; do not treat these deterministic tests as audiovisual acceptance.

## Remaining limitations

- The original uses `StatusEffect` reason overrides and target timer management. The port currently represents the behavior with a dedicated timer and skipped enemy AI; this matches the observed gameplay contract but is not a general-purpose status-effect framework.
- The exact frame in which the effect is first applied and timer expiration are not yet compared in a side-by-side browser test.
