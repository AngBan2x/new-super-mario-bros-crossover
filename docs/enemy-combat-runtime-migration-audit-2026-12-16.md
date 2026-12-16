# Enemy Combat Runtime Migration Audit — 2026-12-16

## Purpose

This audit closes the implementation-discovery step before connecting the source-backed attack-damage and enemy-health catalogs to live combat. It records the actual runtime entry points, the damage dispatch contract, legacy test dependencies, and the migration order needed to avoid mixed HP units.

No gameplay behavior is changed by this document.

## Confirmed runtime architecture

### Player context is available

- `HeroEntity.type` is the selected `CharacterId`.
- `damageEnemy(state, ...)` can read `state.player.type`, current `skinNum`, `powerTier`, `upgrades`, and `state.settingsSnapshot.attackStrength`.
- The original player identity does not need to be copied into every enemy entity.
- Static level construction already receives `charId` and settings in `buildGameStateFromParsedLevel()`.

### Enemy creation entry points

- Static map enemies are created at the single `makeEnemy(eKind, centerX, bottomY, item.mods)` call in `src/engine/levels.ts`.
- `makeEnemy()` currently receives BowserType but not CharacterId.
- Dynamic enemy construction is separate and uses five inline object literals in `src/engine/enemies.ts`: two Bullet Bill spawners, Lakitu, flying Cheep-Cheep, and Lakitu-spawned Spiny.
- Dynamic spawns run with `state.player.type` available.
- `src/engine/enemies.ts` imports `getEnemyDimensions` from `levels.ts`; importing the enemy factory back into `enemies.ts` would introduce a module cycle. Keep shared health initialization in the neutral `enemyhealth.ts` module or use a neutral factory module.

### Damage dispatch

- All normal projectile collision paths converge on `damageEnemy()` in `src/engine/combat.ts`.
- Typed projectile identities are forwarded for Sophia, Bill, and ordinary projectiles; bomb explosions also forward `pr.attackId`.
- Typed melee identities are forwarded for Samus Screw Attack, Link sword, Simon whip, and Ryu slash/jump-slash.
- Mario Hammer contact forwards `mario_hammer`.
- The remaining direct `damageEnemy()` path without an attack identity is Atom's source-style `killAllEnemiesOnScreen()` effect in `combat.ts`; it should remain a deliberate screen-clear path, not infer an attack from projectile kind.
- Link boomerang is a control-only path and must never subtract HP.
- Existing hit lifecycle, hit de-duplication, pierce resistance, freeze/fire properties, Sophia drop behavior, and death effects are handled around this shared dispatch and must remain intact.

## Required numeric integration

The catalogs use original integer AS3 units; the port stores fractional HP where 100 source units equal one port HP unit.

For an attack with a known `AttackId`:

1. Resolve the source descriptor from the ID and current player context.
2. Respect its policy: finite, instant defeat, or control-only.
3. Apply the selected AttackStrength multiplier in source units and use `Math.trunc` once.
4. Divide the resulting source damage by 100 before subtracting normalized runtime HP.
5. Preserve source-specific status/pierce checks and the existing hit lifecycle.

Do not apply AttackStrength both at projectile creation and again in `damageEnemy()`. Current projectile `damage` fields are legacy values and are not a safe source of truth when an AttackId exists.

For an intentional no-ID direct defeat, preserve the explicit defeat semantics. Do not silently route it through a guessed catalog entry.

## Enemy health integration

- Finite enemy HP must be initialized as `sourceHealth / 100` at AttackStrength Normal.
- Static creation must pass the selected player type and the enemy's BowserType into the resolver.
- Each of the five dynamic spawn paths must use the same health initialization contract.
- Bowser and BowserFake depend on both player type and BowserType. Mario and Luigi use the MarioBase health path; other characters use the BowserType-specific source value.
- `FireEnemy` is a zero-health special policy with pierce resistance 11, not an ordinary finite-health enemy. Its zero source health must not be naively assigned to live `hp` until the original zero-health damage behavior is modeled. Preserve its existing special runtime handling during the first finite-health migration.
- Podoboo is a separate LavaFireBall hazard, not an Enemy, and stays outside the health catalog.

## State transitions that cannot be deferred

### Koopa

The original damage branch checks shell threshold (200 source HP) before the flying-to-walking threshold (600). A flying Koopa damaged to the walking threshold must lose its wings and adopt walking movement without resetting its remaining health. Reaching shell threshold must enter shell state. Red and green variants share this transition contract. Keep the existing 4,950ms recovery timing while migrating these thresholds.

### Crab

The source first-Mario-Fireball override sets health to 400 source units (4 port HP units), independently of the projectile's nominal damage. It also enters angry mode unless frozen. A frozen Crab still receives the health override but suppresses the angry transition. Other damage reaching 400 or below enters angry mode and clamps to 400. The current implementation instead restores legacy `maxHp`; this must be changed in the same migration as HP scale.

### FireEnemy

Keep pierce resistance 11 and its zero-health special policy distinct from finite HP. Do not let ordinary finite-damage subtraction kill it merely because its source constructor health is zero.

## Legacy tests that must be migrated or deliberately retained

The existing test suite contains assertions coupled to the old HP scale, including:

- `src/__tests__/physicsCollision.test.ts`: direct HP values and damage deltas for Goomba, Beetle, Hammer Bro, Crab, Bowser, Koopa, and armored enemies (notably the clusters around lines 1,900–2,200, 3,600–3,620, 4,940–5,075, 6,080–6,220, and 6,400–6,490).
- `src/__tests__/enemyDrops.test.ts`, `sophiaDrops.test.ts`, `sophiaEffects.test.ts`, `flyBehavior.test.ts`, and other tests construct enemies directly through `makeEnemy()`; most do not assert absolute HP, but must be run after changing its default context/initialization.
- Tests that explicitly assert armor rejection or unchanged HP should retain their intent while deriving expected values from the new source-normalized initial HP.
- The standalone `enemyhealthcatalog.test.ts` and `attackdamagecatalog.test.ts` currently validate the pure catalogs only; add runtime integration tests rather than treating those catalog tests as evidence of live parity.

## Safe implementation sequence

1. **Completed:** add a neutral, tested enemy-vitals initializer that resolves finite HP and the FireEnemy special policy without importing the level factory.
2. **Completed:** thread player identity into static `makeEnemy()`; default direct factory calls to Mario for isolated tests, and resolve Bowser health from player identity plus BowserType.
3. **Completed:** apply the same normalized health resolver to all five dynamic spawn paths (both Bullet Bill spawners, Lakitu, flying Cheep-Cheep, and Lakitu-spawned Spiny).
4. **Completed:** resolve typed attack descriptors and AttackStrength once in `damageEnemy()`; preserve explicit direct-defeat and control-only behavior. Untyped legacy damage is interpreted in port HP units and converted to source units before applying AttackStrength.
5. **Completed:** implement Koopa flying-to-walking (600 source HP) and shell (200 source HP) transitions, plus Crab's 400-source-HP angry threshold and first-Mario-Fireball override/frozen exception.
6. **Completed in this block:** migrate the existing HP assertions affected by the new scale and add runtime tests for source HP, Bowser character scaling, FireEnemy's special resistance, AttackStrength, and Koopa thresholds. The broader attack-policy catalog remains covered by its dedicated unit tests.
7. **Completed locally:** lint/type-check, full Vitest, build, and Playwright smoke/settings E2E. CI for the exact new commit remains pending. Manual original-vs-port gameplay acceptance remains outstanding.

## Evidence inspected

- Port: `src/engine/enemies.ts`, `levels.ts`, `combat.ts`, `combatdamage.ts`, `enemyhealth.ts`, `types.ts`.
- Existing source-backed catalogs and matrices: `combat-damage-port-vs-source-matrix-2026-12-16.md`, `enemy-health-port-vs-source-matrix-2026-12-16.md`, `typed-attack-identity-coverage-audit-2026-12-16.md`.
- Runtime damage callers were enumerated with repository-wide source search; creation paths and test assertions were checked against current HEAD `5303fef`.

## Verification boundary

The audit itself remains a static migration map. A pure runtime HP normalization primitive has since been added and tested, but it is not yet wired into enemy creation or combat. No live HP values, attack damage, AttackStrength behavior, Koopa/Crab state transitions, or release state changed. The current branch remains a development branch; no release or deployment is authorized before the user's personal playtest approval.
