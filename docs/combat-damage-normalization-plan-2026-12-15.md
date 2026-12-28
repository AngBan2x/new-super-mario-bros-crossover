# Combat damage normalization plan — 2026-12-15

## Decision

The original damage catalog and the current port attack call sites support a consistent candidate unit:

**1 port damage unit represents 100 original AS3 damage points.**

This is already reflected by several existing attacks (for example, Link sword level 1: 200 original -> 2 port damage; Bill normal shot: 100 -> 1; Mario fireball: 1000 -> 10 in the original catalog, while the port currently uses a lower special-case value and needs separate reconciliation).

The candidate conversion for a source-defined attack is:

`normalizedDamage = trunc(sourceDamage * attackStrengthMultiplier) / 100`

This preserves the original order of operations: AS3 first computes `int(dmg * dmgMult)`, then subtracts that integer from health. It does not round each attack to a whole normalized unit.

This is a proposed migration contract, not yet a global implementation. The port's enemy HP values must be migrated to the same scale before source-defined attack values are introduced broadly.

## Source-to-port evidence

Original constants in `src/com/smbc/data/DamageValue.as` include:

| Attack family | Original values | Candidate normalized values |
|---|---:|---:|
| Bill normal / laser | 100 | 1 |
| Bill flare | 200 | 2 |
| Bill machine gun / spread | 125 | 1.25 |
| Link sword levels 1/2/3 | 200 / 275 / 400 | 2 / 2.75 / 4 |
| Link arrow / bomb | 350 / 800 | 3.5 / 8 |
| Mario fireball | 1,000 | 10 |
| Mega Man / Bass buster | 100 / 50 | 1 / 0.5 |
| Mega Man Metal Blade / Hard Knuckle | 150 / 800 | 1.5 / 8 |
| Ryu sword / jump slash | 400 / 800 | 4 / 8 |
| Simon short whip / morning star / flame whip | 200 / 275 / 400 | 2 / 2.75 / 4 |
| Simon axe / cross / dagger / holy water bottle | 350 / 300 / 300 / 50 | 3.5 / 3 / 3 / 0.5 |
| Sophia normal / hyper / crusher bullet | 100 / 200 / 300 | 1 / 2 / 3 |

Original `AttackStrength` multipliers are 0.66, 0.75, 1, 1.75 and 3. The conversion must apply the multiplier before truncation and divide only afterwards.

## Enemy health migration required

Original `src/com/smbc/data/HealthValue.as` values imply:

| Enemy | Original HP | Candidate port HP |
|---|---:|---:|
| Goomba | 250 | 2.5 |
| Koopa walking / flying | 600 / 900 | 6 / 9 |
| Hammer Bro | 800 | 8 |
| Bowser (Mario player) | 5,000 (1,000 fireball × 5) | 50 |
| Bowser normal / hammer / fireball-hammer | 2,400 / 3,600 / 4,400 | 24 / 36 / 44 |
| Fake Bowser | 3,600 | 36 |
| Beetle / Blooper / Crab / Spike Top | 600 | 6 |
| Barrel / Bullet Bill | 400 | 4 |
| Cheep swimming / flying | 300 / 200 | 3 / 2 |
| Fly / Lakitu | 350 / 800 | 3.5 / 8 |
| Icicle | 25 | 0.25 |
| Piranha | 275 | 2.75 |
| Spiny | 350 | 3.5 |

The port currently initializes most enemies to 1 HP, Hammer Bros to 2 and Bowser variants to 8. Those values do not follow the source health catalog. Koopa also has source state thresholds at 600 and 200 health; a migration must convert these thresholds to 6 and 2 respectively and preserve the flying/walking/shell transitions.

The Koopa source thresholds are 600 HP to transition from flying to walking and 200 HP to enter its shell state (candidate normalized thresholds: 6 and 2). Crab has a separate angry-state threshold of 400 HP (4 normalized units); a migration must preserve that state transition rather than treating all HP loss as a death-only counter.\n\nThe `HealthValue` catalog does not define every port enemy kind (for example Podoboo and some special hazards). Those require inspecting their own source classes and must not be assigned guessed HP.

## Existing port attack call-site audit

The current `src/engine/combat.ts` uses normalized-looking values at direct melee sites:
- Link sword: 2, or 3 with the magic sword (source values are 200/275/400).
- Simon whip: 2 or 3 (source values are 200/275/400).
- A separate Simon melee attack site uses 3 and needs identification against the original attack constant.
- Other direct contact paths include 3-damage and 999999 instant-kill special cases.

Projectile damage assignments range from 1 to 4, with fractional values 1.25 in Bill/Sophia-related paths. Most values are already in the candidate /100 scale, but this is not proof that every projectile matches its source constant. The complete mapping must identify each projectile kind, source constant, hit cadence, piercing/armor behavior, and exceptions before changing values.

## Migration sequence

1. Add a source-backed health mapping by enemy kind and Bowser subtype, preserving special enemy exceptions.
2. Convert Koopa's health-based transitions and every other HP threshold in the same atomic gameplay slice.
3. Add a pure conversion helper with tests for all five attack-strength multipliers and truncation-before-scaling semantics.
4. Audit each existing projectile and melee call site against `DamageValue.as`; preserve explicit instant-kill attacks and special one-hit mechanics.
5. Migrate enemy HP and damage together, then run unit, E2E and original-asset-backed acceptance tests.
6. Only after the shared scale is consistent, add Simon and Ryu source-defined melee values and contact de-duplication.

## Explicit non-goals

- No edits to `src/com/` (original AS3 reference).
- No blanket replacement of every `damage: N` value without mapping it to a source constant.
- No claim of full combat parity from this audit alone.
- No release or deployment.

## Evidence inspected

- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/data/HealthValue.as`
- `src/com/smbc/enums/AttackStrength.as`
- `src/com/smbc/enemies/Enemy.as` (`takeDamage` truncation and multiplier)
- `src/com/smbc/enemies/KoopaGreen.as` (health thresholds)
- `src/engine/enemies.ts` (`damageEnemy`)
- `src/engine/levels.ts` (`makeEnemy` current HP defaults)
- `src/engine/combat.ts` (melee and projectile damage call sites)

## Verification

Documentation-only. No gameplay code changed. The previous code baseline remains unchanged; this document requires its own CI run after commit.
