# Melee Attack Identity — 2026-12-16

## Scope

Extend the shared attack identity from the Mario fireball exception to four implemented melee attack families. This is metadata propagation only: damage values, hitboxes, cooldowns, hit cadence, target selection, and enemy health remain unchanged.

## Mappings

| Port producer | Attack identity | Source family |
| --- | --- | --- |
| Samus airborne Screw Attack overlap | `samus_screw_attack` | Screw Attack |
| Link primary sword hit | `link_sword` | Sword / thrust attack |
| Simon primary whip hit | `simon_whip` | Whip |
| Ryu primary slash hit | `ryu_slash` | Sword slash / jump slash |

The existing `mario_fireball` identity remains unchanged. The names describe attack families, not individual weapon-level damage constants. Link sword tiers and Simon whip upgrades therefore share their family identity at this stage.

## Migration boundary

- No numeric damage was changed.
- No new enemy exception was introduced.
- The existing Crab first-Mario-fireball rule still keys exclusively on `mario_fireball`.
- Link sword beam, Ryu projectiles, and all other projectile families remain for subsequent producer-by-producer source mapping.
- Attack identity alone does not imply source damage, pierce strength, properties, or hit cadence; those must be mapped independently before coordinated HP/damage migration.

## Verification

Validated with the repository lint/typecheck, unit suite, production build, and Playwright suite for the resulting commit. The original-AS3 damage mapping is tracked in [Combat Attack Damage Source Audit](./combat-attack-damage-source-audit-2026-12-15.md).
