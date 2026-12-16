# Enemy Health and Damage Runtime Integration — 2026-12-16

## Scope

Connects the source-backed enemy-health and attack-damage catalogs to live gameplay. This change migrates enemy HP and attack damage together so both use the same normalized port scale (100 original AS3 units = 1 runtime HP).

## Enemy creation

### Static level enemies

- `makeEnemy()` now calls `resolveRuntimeEnemyVitals()`.
- `buildGameStateFromParsedLevel()` passes its selected `charId` into `makeEnemy()`.
- Bowser and BowserFake health therefore use both the selected player and XML BowserType.
- Direct factory calls used by isolated tests retain Mario as the explicit default context.
- FireEnemy now retains its original 0 HP and source pierce resistance 11. `FireEnemy.as` adds `PR_PIERCE_PAS` 11 while leaving the `HealthValue.FIRE_ENEMY` assignment commented out; `Enemy.as` rejects an attack whose `PR_PIERCE_AGG` strength does not overcome the passive resistance. The port's numeric resistance gate runs before damage subtraction, so ordinary attacks cannot defeat it; strength 11 or higher can.

### Dynamic enemies

All five manual dynamic spawn paths now use the same normalized health resolver:

- Ground Bullet Bill blaster.
- XML Bullet Bill spawner.
- Lakitu start zone.
- Flying Cheep-Cheep start zone.
- Lakitu-spawned Spiny.

## Damage dispatch

- `damageEnemy()` resolves a supplied `AttackId` with `resolveSourceAttackDamage()` and the current player skin, power tier, upgrades, and selected AttackStrength.
- Finite source damage is multiplied and truncated in original integer AS3 units, then normalized to port HP before subtraction.
- Instant-defeat descriptors defeat the target without relying on an arbitrary legacy projectile amount.
- Control-only descriptors do not subtract HP.
- Existing untyped callers (e.g. direct scripted damage paths) are retained: their legacy amount is interpreted as port HP, converted to source units, then receives AttackStrength once.
- Armor/pierce checks, freeze/fire early-outs, Sophia death/drop sequence, score/effects, and explicit direct defeat remain in their existing order.
- AttackStrength is not applied twice; the brick-only path remains separate in `hitBlockWithProjectile()`.

## Source transitions

### Koopa

- Flying Koopa at or below 600 source HP (6 normalized HP) loses wings and becomes the corresponding walking Koopa, preserving remaining health.
- At or below 200 source HP (2 normalized HP), Koopa enters shell state, with the original 4.95-second recovery timer.
- Red and green variants retain their identity; horizontal green Parakoopa transitions to green walking Koopa.

### Crab

- First Mario Fireball hit sets health to 400 source units (4 normalized HP), regardless of the projectile's nominal damage.
- The first-hit transition enters angry mode and applies the original 1.66 speed multiplier unless frozen.
- Frozen Crab still receives the health override but does not enter angry mode.
- Other damage crossing 400 source HP clamps to that threshold and enters angry mode. Once angry, later attacks subtract damage normally instead of repeatedly restoring the threshold.

## Tests and verification

- Added runtime coverage for normalized Goomba/Hammer Bro HP, character-dependent Bowser HP, FireEnemy resistance, source attack damage with Strong/Very Weak AttackStrength, both Koopa transitions, and instant-defeat/control-only attack policies.
- Updated existing Crab and normalized-HP expectations to source-scale values.
- `bun run lint`: passed (TypeScript check included).
- `bun run test`: 714/714 passed across 24 files after the FireEnemy zero-HP correction.
- `bun run build`: passed; Vite reports the existing advisory for the 602.45 kB minified JS chunk.
- `bun run test:e2e -- --grep-invert audio`: 4/4 passed (Attack Strength persistence, application boot, Mario run launch, Mega Man primary weapon input).

## Boundaries and remaining validation

- This does not claim that every original attack lifecycle or every special attack variant is complete. The source catalog still documents unsupported/incomplete attack variants separately.
- All five dynamic spawn paths have deterministic runtime coverage: ground blaster, XML Bullet Bill, Lakitu, flying Cheep-Cheep, and Lakitu-spawned Spiny.
- FireEnemy's zero-health special policy is integrated with numeric pierce resistance: strengths 0 and 10 are rejected; strength 11 defeats the zero-HP enemy. The runtime now initializes it at 0 / 0, not 1 / 1.
- CI for the exact integration commit must be checked after push.
- Manual original-vs-port gameplay acceptance remains outstanding. No release, tag, or deployment is authorized until the user personally tests and approves the build.
