# Enemy Runtime HP Normalization Primitive — 2026-12-16

## Scope

Adds a pure, neutral runtime-vitals resolver on top of the original AS3 enemy-health catalog. This is the first implementation step of the coordinated health/damage migration. It deliberately does not change live enemy creation or combat yet.

## Contract

- Finite source health is normalized to the port's HP scale using 100 AS3 health units per one port HP.
- `hp` and `maxHp` are initialized from the same normalized source health.
- Source transitions (Koopa and Crab) are carried through unchanged so the runtime integration cannot lose their thresholds or behavior metadata.
- Bowser health is resolved using both selected `CharacterId` and Bowser weapon configuration.
- FireEnemy remains a distinct `zeroHealthSpecial` policy with pierce resistance 11. It does not become an ordinary zero-HP entity, because that would make it immediately defeatable by normal finite damage.

## Implementation

- Added `RuntimeEnemyVitals` and `resolveRuntimeEnemyVitals()` in `src/engine/enemyhealth.ts`.
- The resolver delegates to `resolveSourceEnemyHealth()`, then converts only finite health to normalized HP.
- No imports from the level factory or enemy runtime are introduced; the helper remains safe for both static and dynamic spawn paths.
- Added tests for Goomba (2.5 HP), Parakoopa (9 HP), Crab (6 HP), Mario-vs-other-character Bowser health, and FireEnemy's special policy.

## Verification

- `bun run test -- src/__tests__/enemyhealthcatalog.test.ts`: 32/32 passed.
- `bun run lint`: passed.
- `git diff --check`: passed.

## Deliberate non-changes

- `makeEnemy()` and the five dynamic spawn literals still use legacy HP values.
- `damageEnemy()` still consumes legacy damage values; the source attack catalog and AttackStrength are not yet wired into runtime.
- Koopa and Crab runtime threshold transitions are not yet migrated.
- FireEnemy runtime behavior is unchanged.
- This is not a claim of combat parity. Runtime health and damage must be switched together in a later change, with legacy absolute-HP tests migrated in the same coordinated change.

## Next step

Thread player identity and BowserType into static enemy creation, replace the five dynamic enemy HP literals with the shared resolver, then integrate source attack damage and AttackStrength in the same runtime migration before enabling the normalized values in gameplay.
