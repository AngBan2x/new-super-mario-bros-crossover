# Enemy health source matrix — 2026-12-15

## Purpose and scope

This audit maps the original AS3 enemy health assignments to the port's `EnemyKind` values. It is a source audit, not a runtime migration. Values are divided by 100 only as a candidate representation in the port's fractional HP scale; no existing gameplay behavior is changed by this document.

Primary source: `src/com/smbc/data/HealthValue.as`. The authoritative assignment sites are the per-class `overwriteInitialStats()` methods listed below. The original damage pipeline is `Enemy.takeDamage()` in `src/com/smbc/enemies/Enemy.as`, which applies `int(dmg * DamageValue.dmgMult)` before subtracting health.

## Confirmed health assignments

| Port kind | Original class / constant | Source HP | Candidate port HP | Notes |
|---|---|---:|---:|---|
| goomba | Goomba / GOOMBA | 250 | 2.5 | |
| koopa_green, koopa_red | KoopaGreen / KOOPA_WALKING | 600 | 6 | KoopaRed extends KoopaGreen. |
| parakoopa_green, parakoopa_green_horiz, parakoopa_red | KoopaGreen / KOOPA_FLYING | 900 | 9 | Confirm flying state is selected by source level data. |
| beetle | Beetle / BEETLE | 600 | 6 | |
| spiketop | SpikeTop / SPIKE_TOP | 600 | 6 | |
| spiny | Spiney / SPINEY | 350 | 3.5 | Source class spelling is Spiney. |
| piranha_green, piranha_red, piranha_green_down, piranha_red_down | PiranhaGreen / PIRANHA | 275 | 2.75 | Red/down variants inherit the same health assignment. |
| blooper | Bloopa / BLOOPA | 600 | 6 | Port kind maps to original Bloopa class. |
| cheep_slow, cheep_fast | CheepSlow / CheepFast / CHEEP_SWIMMING | 300 | 3 | |
| cheep_flying | CheepFlying / CHEEP_FLYING | 200 | 2 | |
| hammer_bro, hammer_bro_chase | HammerBro / HAMMER_BRO | 800 | 8 | Chase variant uses the same source class family. |
| lakitu | Lakitu / LAKITU | 800 | 8 | |
| bullet_bill | BulletBill / BULLET_BILL | 400 | 4 | |
| crab | Crab / CRAB | 600 | 6 | Becomes 4 HP on the original angry-state transition; see below. |
| fly | Fly / FLY | 350 | 3.5 | |
| barrel | Barrel / BARREL | 400 | 4 | |
| icicle | Icicle / ICICLE | 25 | 0.25 | |

## Bowser health is conditional

`Bowser.overwriteInitialStats()` resolves health in this order:

1. If the player is a `MarioBase` (the original Mario class), health is `DamageValue.MARIO_FIRE_BALL * 5`. `MARIO_FIRE_BALL` is 1000, so this is 5000 source HP / 50 port HP, regardless of Bowser's hammer/fireball configuration.
2. Otherwise, fireballs only: `BOWSER_NORMAL = 2400` / 24 port HP.
3. Hammers only: `BOWSER_HAMMER = 3600` / 36 port HP.
4. Both: `BOWSER_FIREBALL_HAMMER = 4400` / 44 port HP.

`BowserFake` extends `Bowser` and does not override `overwriteInitialStats()`; its health therefore follows the same conditional logic. `HealthValue.BOWSER_FAKE = 3600` exists in the constants file but is not referenced by the inspected Bowser/BowserFake health assignment path. Do not assign 36 HP to every fake Bowser without resolving its actual BowserType and player class.

The port currently carries `bowserType` on `EnemyEntity` and `mods.BowserType` into `makeEnemy()`, but does not pass the selected player character into the factory. The 50-vs-24/36/44 distinction therefore needs an explicit, source-faithful resolution before runtime migration.

## Stateful health transitions

### KoopaGreen / KoopaRed

Source constants and `KoopaGreen.takeDamage()` establish these thresholds:

- Flying Koopa starts at 900 HP.
- At 600 HP or less while flying, it changes to walking state. It retains its remaining health; the transition does not reset HP to 600.
- At 200 HP or less while flying or walking, it enters shell state.
- KoopaRed extends KoopaGreen, so the same thresholds apply.
- These are damage-driven transitions, separate from the original stomp and block-bounce shell behavior.

The port currently changes Koopas to shell on stomp and block bounce, but does not implement damage-driven 6-HP/2-HP thresholds or the flying-to-walking transition. Its current `EnemyEntity.state` also does not encode a distinct flying/walking Koopa state; `kind` and `winged` currently carry some of that distinction.

### Crab

Source `Crab.takeDamage()` establishes:

- Initial health: 600 (6 port HP).
- When hit by MarioFireBall while not angry, health is set directly to 400 (4 port HP), rather than subtracting the fireball damage.
- Otherwise normal damage is subtracted. If health reaches 400 or less and the Crab is not frozen/dead, it enters angry state and health is set to 400.
- The angry transition also changes animation and speed/direction.

The port currently enters angry state on block bounce in `physics.ts`; `damageEnemy()` does not receive enough attack identity to reproduce the MarioFireBall-specific health reset. Preserve this distinction when designing the damage API.

## Source constants and non-enemy entities

- `HealthValue.BOWSER_FAKE = 3600`: declared but not used in the inspected BowserFake health path; BowserFake inherits Bowser's conditional health assignment.
- `HealthValue.FIRE_ENEMY = int.MAX_VALUE`: the assignment in `FireEnemy.overwriteInitialStats()` is commented out. `Enemy._health` is declared as an uninitialized AS3 `int`, whose default is 0; FireEnemy therefore retains 0 HP while relying on its pierce resistance of 11 to reject ordinary attacks. This is not equivalent to assigning `int.MAX_VALUE`.
- `HealthValue.BRICK = 125`: belongs to `ground/Brick.as`, not an `EnemyKind`; it must not be assigned to an enemy.
- `Podoboo`: the original level loader does not instantiate an Enemy. In `Level.as`, a level token containing `podoboo` creates `new LavaFireBall()`. The port currently includes `podoboo` in `EnemyKind` and `makeEnemy()` dimensions/factory logic, so this is an entity-classification/parity issue, not an unmapped enemy HP value. It should be migrated to the hazard/projectile lifecycle in a separate bounded change.

Do not substitute 1 HP or `int.MAX_VALUE` for these cases. Preserve FireEnemy's armor semantics and model Podoboo as the original LavaFireBall hazard rather than inventing an enemy health profile.

## Port implementation gaps found

- `makeEnemy()` currently assigns 1 HP to nearly every enemy, 2 HP to Hammer Bros, and 8 HP to Bowser variants.
- `makeEnemy()` does not initialize Koopa flying/walking health profiles.
- `damageEnemy()` subtracts raw port damage but has no Koopa damage-threshold transition and no Crab MarioFireBall special case.
- The stomp path already creates Koopa shells, while block bounce also creates shells; these must remain distinct from damage-triggered shell conversion.
- The current `damageEnemy()` API accepts a broad source category (`sophia` / `other`) rather than the original attack identity needed by Crab's special rule.

## Migration requirements

1. Resolve Bowser's player-class and BowserType health selection at enemy creation without introducing hidden global coupling.
2. Add explicit state for Koopa flight/walk transition if existing `kind`/`winged` cannot express the source lifecycle without ambiguity.
3. Model Koopa damage thresholds at 6 and 2 port HP, preserving remaining HP across the flight-to-walk transition.
4. Extend attack metadata so Crab can distinguish MarioFireBall from other damage; reproduce the direct 6-to-4 HP reset and the ordinary damage threshold.
5. Preserve FireEnemy's zero default HP plus pierce-resistance behavior; separately migrate the port's `podoboo` EnemyKind to the original LavaFireBall hazard lifecycle.
6. Audit every attack damage call site and preserve original integer truncation before converting damage to port units.
7. Migrate health and attack damage in one coordinated change, with regression tests for every transition and each Bowser variant. Do not partially switch the runtime HP scale.

## Evidence inspected

- `src/com/smbc/data/HealthValue.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/enemies/Enemy.as`
- `src/com/smbc/enemies/Goomba.as`
- `src/com/smbc/enemies/KoopaGreen.as`
- `src/com/smbc/enemies/KoopaRed.as`
- `src/com/smbc/enemies/Crab.as`
- `src/com/smbc/enemies/Bowser.as`
- `src/com/smbc/enemies/BowserFake.as`
- `src/com/smbc/enemies/Beetle.as`, `SpikeTop.as`, `Spiney.as`, `PiranhaGreen.as`, `Bloopa.as`, `CheepSlow.as`, `CheepFast.as`, `CheepFlying.as`, `HammerBro.as`, `Lakitu.as`, `BulletBill.as`, `Fly.as`, `Barrel.as`, `Icicle.as`, `FireEnemy.as`
- Port: `src/engine/levels.ts`, `src/engine/enemies.ts`, `src/engine/physics.ts`, `src/types.ts`
