# Enemy Health Port-vs-Source Matrix — 2026-12-16

## Purpose

Records original AS3 enemy health in source integer units and compares it with the current simplified port values initialized by makeEnemy(). The source-health catalog is implemented as a pure descriptor resolver but is not connected to live EnemyEntity HP yet.

Candidate normalized health at AttackStrength Normal is source health / 100. Attack damage and enemy HP must switch scales together.

## Enemy health matrix

| Enemy kind | Original source health | Normalized candidate | Current port hp / maxHp | Notes |
|---|---:|---:|---:|---|
| Goomba | 250 | 2.5 | 1 / 1 | Finite |
| Green / Red walking Koopa | 600 | 6 | 1 / 1 | Walking source health |
| Green / Red flying Koopa | 900 | 9 | 1 / 1 | Flying-to-walking threshold at 600 |
| Beetle | 600 | 6 | 1 / 1 | Armored |
| SpikeTop | 600 | 6 | 1 / 1 | Armored |
| Spiny | 350 | 3.5 | 1 / 1 | Armored |
| Piranha (all variants) | 275 | 2.75 | 1 / 1 | Includes upside-down variants |
| Blooper | 600 | 6 | 1 / 1 | Finite |
| CheepSlow / CheepFast | 300 | 3 | 1 / 1 | Finite |
| CheepFlying | 200 | 2 | 1 / 1 | Finite |
| HammerBro / HammerBroChase | 800 | 8 | 1 / 2 | Port hp=2 but maxHp=1 |
| Lakitu | 800 | 8 | 1 / 1 | Finite |
| BulletBill | 400 | 4 | 1 / 1 | Armored resistance 5 in port |
| Crab | 600 | 6 | 1 / 1 | Mario fireball sets health to 400 source units |
| Fly | 350 | 3.5 | 1 / 1 | Finite |
| Barrel | 400 | 4 | 1 / 1 | Pierce resistance 5 in port |
| Icicle | 25 | 0.25 | 1 / 1 | Finite |
| FireEnemy | 0 (AS3 default) | 0 | 1 / 1 | Source assignment of FIRE_ENEMY max health is commented out; pierce resistance 11 |
| Bowser (Mario or Luigi) | 5000 | 50 | 8 / 8 | Source checks player is MarioBase |
| Bowser (other character, Fireball) | 2400 | 24 | 8 / 8 | BowserType-dependent |
| Bowser (other character, Hammer) | 3600 | 36 | 8 / 8 | BowserType-dependent |
| Bowser (other character, FireballHammer) | 4400 | 44 | 8 / 8 | BowserType-dependent |
| BowserFake | same Bowser constructor path | same as Bowser | 8 / 8 | BOWSER_FAKE=3600 is declared but unused in the inspected health assignment |

Podoboo is not an EnemyKind. It is represented by the separate LavaFireBall hazard entity and must not receive an enemy HP profile.

## State transitions that must migrate with health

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
- The existing port exception preserves its current 1-HP legacy scale; the source-health descriptor records the 600/400 source values for the coordinated migration.

### Bowser / BowserFake

- Bowser health depends on both player class and BowserType.
- Mario and Luigi are both MarioBase and use 5000 regardless of BowserType.
- Other characters use 2400 / 3600 / 4400 for Fireball / Hammer / FireballHammer.
- BowserFake extends Bowser and uses the same inspected constructor health path; the declared BOWSER_FAKE constant is not assigned there.
- Current makeEnemy() receives BowserType but not the player CharacterId, even though createGameState() already knows charId. That context must be threaded into enemy creation before runtime health can be source-correct.

### FireEnemy

- Source _health remains the AS3 default zero because the FIRE_ENEMY health assignment is commented out.
- Pierce resistance is 11.
- Do not assign INT_MAX or treat this as an ordinary finite-health enemy.

## Implementation boundary

src/engine/enemyhealth.ts now provides resolveSourceEnemyHealth() with typed finite and zero-health-special policies, Koopa and Crab transition descriptors, and player/BowserType-dependent Bowser health. Table-driven tests cover every current EnemyKind.

The resolver is intentionally not wired into makeEnemy() or damageEnemy(). Current live HP remains unchanged until the attack-damage catalog, enemy health, source truncation order, Bowser creation context, and special transition policies are integrated and tested together.

## Evidence

- Original: HealthValue.as, Enemy.takeDamage(), KoopaGreen.as, KoopaRed.as, Crab.as, Bowser.as, BowserFake.as, FireEnemy.as.
- Port: src/engine/levels.ts, src/engine/enemies.ts, src/types.ts.
- Related audits: combat-migration-dependency-audit-2026-12-15.md, koopa-damage-threshold-parity-audit-2026-12-15.md, combat-damage-port-vs-source-matrix-2026-12-16.md.

## Verification boundary

Documentation and pure source-health descriptor only. No live enemy HP, damage, knockback, death, collision, or special state behavior changed. Manual original-vs-port gameplay acceptance remains required.
