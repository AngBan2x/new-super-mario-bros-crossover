# Enemy Health Port-vs-Source Matrix — 2026-12-16

## Purpose

Records original AS3 enemy health in source integer units and compares it with the normalized runtime values now initialized by makeEnemy() and all dynamic spawn paths.

Normalized runtime health at AttackStrength Normal is source health / 100. Enemy HP and finite attack damage now share this scale.

## Enemy health matrix

| Enemy kind | Original source health | Normalized candidate | Current port hp / maxHp | Notes |
|---|---:|---:|---:|---|
| Goomba | 250 | 2.5 | 2.5 / 2.5 | Finite |
| Green / Red walking Koopa | 600 | 6 | 6 / 6 | Walking source health |
| Green / Red flying Koopa | 900 | 9 | 9 / 9 | Flying-to-walking threshold at 600 |
| Beetle | 600 | 6 | 6 / 6 | Armored |
| SpikeTop | 600 | 6 | 6 / 6 | Armored |
| Spiny | 350 | 3.5 | 3.5 / 3.5 | Armored |
| Piranha (all variants) | 275 | 2.75 | 2.75 / 2.75 | Includes upside-down variants |
| Blooper | 600 | 6 | 6 / 6 | Finite |
| CheepSlow / CheepFast | 300 | 3 | 3 / 3 | Finite |
| CheepFlying | 200 | 2 | 2 / 2 | Finite |
| HammerBro / HammerBroChase | 800 | 8 | 8 / 8 | Finite |
| Lakitu | 800 | 8 | 8 / 8 | Finite |
| BulletBill | 400 | 4 | 4 / 4 | Armored resistance 5 |
| Crab | 600 | 6 | 6 / 6 | First Mario Fireball sets health to 4; angry threshold 4 |
| Fly | 350 | 3.5 | 3.5 / 3.5 | Finite |
| Barrel | 400 | 4 | 4 / 4 | Pierce resistance 5 |
| Icicle | 25 | 0.25 | 0.25 / 0.25 | Finite |
| FireEnemy | 0 (AS3 default) | 0 | 0 / 0 | Source assignment of FIRE_ENEMY max health is commented out; pierce resistance 11 is enforced before subtraction |
| Bowser (Mario or Luigi) | 5000 | 50 | 50 / 50 | Source checks player is MarioBase |
| Bowser (other character, Fireball) | 2400 | 24 | 24 / 24 | BowserType-dependent |
| Bowser (other character, Hammer) | 3600 | 36 | 36 / 36 | BowserType-dependent |
| Bowser (other character, FireballHammer) | 4400 | 44 | 44 / 44 | BowserType-dependent |
| BowserFake | same Bowser constructor path | same as Bowser | same as Bowser | BOWSER_FAKE=3600 is declared but unused in the inspected health assignment |

Podoboo is not an EnemyKind. It is represented by the separate LavaFireBall hazard entity and must not receive an enemy HP profile.

## Runtime state transitions

### Koopa

- Walking Koopa starts at 600 source HP; flying Koopa starts at 900.
- Source takeDamage branch order is important:
  1. At or below 200, flying or walking Koopa enters shell.
  2. Otherwise, a flying Koopa at or below 600 transitions to walking and retains remaining HP.
- Red Koopa inherits the same thresholds.
- Shell recovery consists of 3,800ms + 900ms + 250ms = 4,950ms. The port currently matches the total timer but not all staged source animation/score windows.

### Crab

- Initial source health is 600.
- A first Mario FireBall hit sets health directly to 400 and enters angry mode unless frozen.
- A frozen Crab still receives the fireball health override but suppresses the angry transition.
- Otherwise, reaching 400 or below triggers angry mode and clamps health to 400.
- Runtime starts at 6 HP, sets 4 HP on the first Mario Fireball, and applies the 4-HP angry threshold. Frozen first-hit behavior suppresses anger while retaining the HP override.

### Bowser / BowserFake

- Bowser health depends on both player class and BowserType.
- Mario and Luigi are both MarioBase and use 5000 regardless of BowserType.
- Other characters use 2400 / 3600 / 4400 for Fireball / Hammer / FireballHammer.
- BowserFake extends Bowser and uses the same inspected constructor health path; the declared BOWSER_FAKE constant is not assigned there.
- `makeEnemy()` receives both BowserType and the selected player CharacterId; static and dynamic enemy health now use the shared resolver.

### FireEnemy

- Source _health remains the AS3 default zero because the FIRE_ENEMY health assignment is commented out.
- Pierce resistance is 11.
- Do not assign INT_MAX or treat this as an ordinary finite-health enemy.

## Implementation boundary

src/engine/enemyhealth.ts now provides resolveSourceEnemyHealth() with typed finite and zero-health-special policies, Koopa and Crab transition descriptors, and player/BowserType-dependent Bowser health. Table-driven tests cover every current EnemyKind.

The resolver is integrated into `makeEnemy()`, all five dynamic spawn paths, and `damageEnemy()`. Finite health and attack damage use the same normalized source scale; FireEnemy's zero-HP policy is paired with its numeric pierce-resistance gate. Runtime tests cover the zero-HP entity remaining active below resistance 11 and being defeated at strength 11.

## Evidence

- Original: HealthValue.as, Enemy.takeDamage(), KoopaGreen.as, KoopaRed.as, Crab.as, Bowser.as, BowserFake.as, FireEnemy.as.
- Port: src/engine/levels.ts, src/engine/enemies.ts, src/types.ts.
- Related audits: combat-migration-dependency-audit-2026-12-15.md, koopa-damage-threshold-parity-audit-2026-12-15.md, combat-damage-port-vs-source-matrix-2026-12-16.md.

## Verification boundary

Runtime health integration and FireEnemy's numeric resistance gate are covered by Vitest, lint/type-check, build, and Playwright smoke/settings E2E. Manual original-vs-port gameplay acceptance remains required.
