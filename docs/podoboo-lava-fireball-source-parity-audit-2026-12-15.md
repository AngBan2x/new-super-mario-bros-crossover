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

### Collision evidence boundary

The constructor contains commented-out calls to register `HT_ENEMY` and `HT_PROJECTILE_CHARACTER` hit-test relationships. Those registrations are not active in this source file. This is evidence that those two registrations are disabled here; it is not sufficient by itself to prove that no other collision path can ever affect the object. Do not add player damage, stompability, enemy HP, score, drops, freezing, or ordinary enemy combat behavior without tracing the remaining shared Projectile / Level hit-test paths.

## Current web-port discrepancy

The current port does the following:

- `src/engine/levels.ts` maps token `podoboo` to `EnemyKind = 'podoboo'`.
- `makeEnemy()` creates a normal `EnemyEntity` with HP/state/score fields and classifies it as a flyer.
- `src/engine/enemies.ts` advances it with a fixed 2.4-second periodic arc and returns through the enemy update path.
- The enemy path exposes it to generic enemy lifecycle/combat/collision behavior that the original `LavaFireBall` class does not inherit.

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
