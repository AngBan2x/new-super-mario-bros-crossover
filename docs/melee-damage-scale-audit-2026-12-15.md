# Melee damage scale audit — 2026-12-15

## Scope

This audit blocks Simon/Ryu melee implementation until source damage values can be mapped to the port's normalized enemy HP without changing unrelated combat behavior. Read-only original AS3 source was inspected; no files under `src/com/` were modified.

## Verified original constants

`src/com/smbc/data/DamageValue.as` defines raw damage values:

| Attack | Original damage |
|---|---:|
| Link sword level 1 / shooting sword | 200 |
| Link sword level 2 | 275 |
| Link sword level 3 | 400 |
| Simon short whip / morning star / flame whip | 200 / 275 / 400 |
| Ryu sword / jump slash | 400 / 800 |

`src/com/smbc/enums/AttackStrength.as` defines the global multiplier:

| Setting | Multiplier |
|---|---:|
| Very Weak | 0.66 |
| Weak | 0.75 |
| Normal | 1.00 |
| Strong | 1.75 |
| Very Strong | 3.00 |

`Enemy.takeDamage()` subtracts `int(dmg * DamageValue.dmgMult)` from enemy health. The truncation occurs after multiplication.

`src/com/smbc/data/HealthValue.as` gives representative original health values:

| Enemy | Original health |
|---|---:|
| Goomba | 250 |
| Koopa walking | 600 |
| Koopa flying | 900 |
| Hammer Bro | 800 |
| Bowser normal | 2,400 |
| Bowser hammer | 3,600 |
| Bowser fireball-hammer | 4,400 |

Koopa's source also changes state when health falls to 200 (shell) or 600 (walking threshold from flying), so health is not merely a death threshold.

## Current port representation

`src/engine/levels.ts` currently initializes ordinary enemies with 1 HP, Hammer Bros with 2 HP and Bowser variants with 8 HP. Existing Link melee uses hand-scaled damage of 2 or 3, and several other attacks use their own normalized values. This is a materially different scale from original AS3.

Consequently, copying raw values such as 200, 400 or 800 into `damageEnemy()` would be incorrect. A global conversion also cannot be chosen from Goomba alone: the original ratios across Goomba, Koopa, Hammer Bro and Bowser must be preserved, and Koopa's intermediate shell transition must remain representable. The attack-strength setting must be applied with the original integer-truncation semantics.

## Findings and implementation decision

1. Do not add Simon/Ryu melee damage constants to the current normalized HP model yet.
2. Do not globally rescale all enemy HP or projectile damage as part of a narrowly scoped melee change.
3. First define a documented source-to-port normalization strategy using representative enemy HP and weapon damage, and enumerate exceptions (Bowser variants, Koopa state thresholds, invulnerable/armored enemies, instant-kill attacks).
4. Then implement shared contact de-duplication and source-accurate Simon/Ryu attack windows/rectangles, applying normalized damage through one helper.
5. Link's existing 2/3 damage must be reconciled in the same strategy; leaving it untouched while assigning Simon/Ryu arbitrary values would create inconsistent weapon balance.

## Evidence inspected

- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/data/HealthValue.as`
- `src/com/smbc/enums/AttackStrength.as`
- `src/com/smbc/enemies/Enemy.as` (`takeDamage`, global multiplier application)
- `src/com/smbc/enemies/KoopaGreen.as` (600/200 state thresholds)
- `src/engine/levels.ts` (current normalized enemy HP)
- `src/engine/combat.ts` (current Link melee damage and hitbox path)
- `docs/simon-ryu-melee-hitbox-source-audit-2026-12-15.md`

## Verification status

Documentation-only audit. No gameplay code changed and no gameplay parity is claimed by this document. Existing automated verification remains the last verified baseline: exact HEAD `a972ee1` was clean and synchronized before this audit. A dedicated CI run will be recorded after the documentation commit.
