# Podoboo / LavaFireBall Source-Parity Audit — 2026-12-15

## Scope

This audit isolates the Podoboo token's entity classification and lifecycle. It does not change gameplay code. The original AS3 files under `src/com/` remain read-only.

## Original AS3 evidence

### Level token construction

In `src/com/smbc/level/Level.as`, the level-token parser handles `podoboo` in the `LAVAFIREBALL` branch and executes:

```as3
objectToSpawn = new LavaFireBall();
```

The same method later adds the resulting object to the level's general animated-object collection. It is not created through the Enemy factory.

### LavaFireBall lifecycle

In `src/com/smbc/projectiles/LavaFireBall.as`:

- The class extends `Projectile`, not `Enemy`.
- The constructor calls `super(null, SOURCE_TYPE_ENEMY)`, disables off-screen destruction, enables animation, and creates a one-shot wait timer.
- Initial wait duration is 750 ms; subsequent waits are randomized between 750 and 2000 ms.
- Its resting position is `GLOB_STG_BOT + height * .5`.
- On timer completion, it disables gravity-defiance and sets upward velocity to `-sy`, where `sy = 700`.
- While moving upward/downward it flips its vertical scale based on velocity.
- Once fully below the stage bottom and no longer rising, it resets to the resting position, zeroes vertical velocity, restores gravity-defiance and restarts the randomized wait timer.
- `rearm()` restores the resting pose and timer state.

### Collision and combat evidence

The two commented-out calls in `LavaFireBall.as` add the `HT_ENEMY` hit-test type and `HT_PROJECTILE_CHARACTER` as a hit-testable target; those extra registrations are disabled. However, `Projectile`'s constructor has already run via `super(null, SOURCE_TYPE_ENEMY)`. In `src/com/smbc/projectiles/Projectile.as`, that base constructor registers `HT_PROJECTILE_ENEMY`, adds `HT_CHARACTER` as a hit-testable target, and applies `PR_DAMAGES_PLAYER_AGG` plus `PR_STOP_PAS`. Therefore the LavaFireBall retains the base enemy-projectile-to-character collision/damage contract; the commented lines do not make it harmless.

The source evidence does not make it an `Enemy`: it is still a `Projectile` with no Enemy health/stomp/death lifecycle. Preserve the inherited character-hazard behavior while keeping it out of enemy-only combat, stomping, score/drop, and enemy-death systems. Trace the exact Level collision dispatch before deciding how its projectile collision interacts with star power or character-specific defenses.

## Current web-port discrepancy

The current port does the following:

- `src/engine/levels.ts` maps token `podoboo` to `EnemyKind = 'podoboo'`.
- `makeEnemy()` creates a normal `EnemyEntity` with HP/state/score fields and classifies it as a flyer.
- `src/engine/enemies.ts` advances it with a fixed 2.4-second periodic arc and returns through the enemy update path.
- The enemy path exposes it to generic enemy lifecycle/combat/collision behavior that the original `LavaFireBall` class does not inherit. In particular, the generic player-vs-enemy loop treats it as stomp-immune and may defeat it on star contact, whereas the original is an enemy-source `Projectile` with its own character-hit contract.
- The port does currently make it a player-contact hazard, which is directionally consistent with the inherited `PR_DAMAGES_PLAYER_AGG` source behavior; that behavior must be retained in the dedicated hazard implementation rather than accidentally lost during reclassification.

The port's current 2.4-second arc is therefore not source-equivalent to the original timer-driven wait / ballistic-rise / fall / reset cycle.

## Required correction design

1. Remove `podoboo` from `EnemyKind`, `getEnemyDimensions()`, `makeEnemy()`, and `tokenToEnemyKind()`.
2. Introduce an explicit lava-fireball/hazard entity collection in `GameState`; it must not be represented as an enemy or as an ordinary player/enemy combat projectile unless source tracing proves that contract.
3. Spawn the entity from the `podoboo` level token at the original resting baseline. Preserve the 750 ms initial delay and 750–2000 ms randomized subsequent delay.
4. Reproduce the source's 700 px/s upward launch and gravity-driven return using the port's established simulation time units, with stage-bottom reset semantics and vertical orientation state.
5. Integrate rendering and area lifecycle/rearm behavior without adding unverified collisions, score, HP, drops, freeze, or stomp behavior.
6. Add deterministic tests by injecting the random source or testing timer bounds/state transitions without relying on wall-clock timers.
7. Audit every former `podoboo` special case in enemy combat, rendering, freeze, fire immunity, and tests before deleting the enemy kind.

## Verification status

- Original `Level.as` token branch and `LavaFireBall.as` implementation inspected.
- Port classification and update path inspected.
- No runtime changes made in this audit.
- No claim of Podoboo parity is made.
- Next implementation step is to trace the renderer's entity dispatch and shared Projectile hit-test/removal behavior, then implement the dedicated hazard lifecycle as one coherent change.

## Follow-up implementation

The initial discrepancy described above has since been addressed by the dedicated implementation documented in [Podoboo / LavaFireBall Implementation — 2026-12-15](./podoboo-lava-fireball-implementation-2026-12-15.md). That follow-up removes Podoboo from Enemy and records remaining hitbox, camera-boundary, and visual/manual parity limits.
