# Projectile Armor-Piercing Strength Audit ? 2026-12-13

## Core finding

The original game uses numeric `PR_PIERCE_AGG` and `PR_PIERCE_PAS` strengths, not a boolean armor-piercing flag. `Projectile.as:38-45` gives every player projectile a default `PR_PIERCE_AGG` strength of **0**. Individual projectile classes may override that value. A target's `PR_PIERCE_PAS` strength is its minimum resistance threshold.

Source constants in `src/com/smbc/main/LevObj.as:89-90`:

- `PIERCE_STR_ARMORED = 5`
- `PIERCE_STR_ARMOR_PIERCING = 6`

## Source-backed attack strengths

| Original attack | `PR_PIERCE_AGG` strength | Source |
|---|---:|---|
| Default player projectile | 0 | `src/com/smbc/projectiles/Projectile.as:38-45` |
| Link arrow | 0 | `src/com/smbc/projectiles/LinkProjectile.as` (`TYPE_ARROW`; no override) |
| Link bomb | 10 | `LinkProjectile.as:82-97` |
| Link shooting sword | 0 | `LinkProjectile.as:99-112` (no override) |
| Link boomerang | 10 | `src/com/smbc/projectiles/LinkBoomerang.as:47-52` |
| HammerWeapon | 11 | `src/com/smbc/projectiles/HammerWeapon.as:22-31` |
| Mega Man default projectile | 0 | `src/com/smbc/projectiles/MegaManProjectile.as:152-155` (base constructor) |
| Mega Man Hard Knuckle | 10 | `MegaManProjectile.as:276-285` |
| Ryu Fire Dragon Ball | 6 | `src/com/smbc/projectiles/RyuProjectile.as:121-130` |
| Ryu Windmill Shuriken | 6 | `RyuProjectile.as:139-155` |
| Ryu ordinary projectile variants | 0 unless overridden | `RyuProjectile.as` (base `Projectile` value) |
| Samus normal beam | 0 | `src/com/smbc/projectiles/SamusShot.as:126-140` (no override) |
| Samus missile | 10 | `SamusShot.as:116-124` |
| Simon dagger / axe / cross | 0 | `src/com/smbc/projectiles/SimonProjectile.as:57-110` (no override) |
| Simon Holy Water | 6 | `SimonProjectile.as:112-128` |
| Sophia ordinary bullet | 0 | `src/com/smbc/projectiles/SophiaBullet.as` (base value) |
| Sophia missile | 10 | `SophiaBullet.as:123-133` |
| Bill ordinary / machine gun / spread / laser | 0 | `src/com/smbc/projectiles/BillBullet.as` (base value) |
| Bill Flare | 6 | `BillBullet.as:227` |

Character attacks also have their own strength. `Samus.as:321` assigns Samus strength 10. Link, Simon, Ryu, Mega Man and Bill do not override the base character value in their respective character files; Link's attack path explicitly queries `getProperty(PR_PIERCE_AGG)` in `Link.as:1072`.

## Source-backed enemy resistance

| Enemy | `PR_PIERCE_PAS` resistance | Source |
|---|---:|---|
| Barrel | 5 | `src/com/smbc/enemies/Barrel.as:22` |
| Beetle | 5 | `Beetle.as:24` |
| Bullet Bill | 5 | `BulletBill.as:53` |
| SpikeTop | 5 | `SpikeTop.as:24` |
| FireEnemy | 11 | `FireEnemy.as:26` |

The original source therefore distinguishes ordinary attacks, armor-piercing strength 6, stronger strength 10 attacks, and HammerWeapon strength 11. A single boolean cannot represent those matchups.

## Port discrepancies found (audit only; not all corrected here)

The current TypeScript port still uses `pierce_armor` as a boolean for many non-Bill attacks. Examples in `src/engine/combat.ts`:

- `arrow` carries `pierce_armor`, although Link's source arrow retains base strength 0.
- `metal_blade` carries `pierce_armor`, although its source case does not add `PR_PIERCE_AGG`.
- `dagger`, `simon_axe`, and `simon_cross` carry `pierce_armor`, although those source projectile types retain base strength 0.
- `holy_water` carries the boolean tag, but its exact source strength is 6; it must pass resistance 5 and fail resistance 11.
- `link_bomb` has source strength 10, so it must fail FireEnemy resistance 11 even though it passes resistance 5.
- `player_hammer` corresponds to HammerWeapon strength 11.
- `sophia_missile` currently has no numeric piercing strength despite the source missile strength 10.
- `sword_beam` corresponds to Link's shooting sword, whose source projectile retains strength 0.

The current `damageEnemy()` fallback also treats `explosive` as an automatic armor bypass. This is not a substitute for the original numeric strength check and must be audited per explosive attack before being removed.

## Implementation already completed

Bill projectiles now carry explicit numeric strengths (0 for Normal, Machine Gun, Spread and Laser; 6 for Flare), and Bill projectile hits use enemy resistance thresholds. FireEnemy resistance 11 blocks every Bill weapon, while a resistance-5 Beetle is vulnerable to Flare but not ordinary Bill shots. See `docs/bill-enemy-hitbox-and-armor-audit-2026-12-13.md` and commit `f50da42`.

## Next implementation scope

1. Give each port projectile an explicit source-backed `pierceStrength`, defaulting to 0 only where the original constructor confirms that default.
2. Pass that value through normal projectile hits and explosion damage; do not treat `pierce_always` (block/target pass-through) as armor penetration.
3. Map character melee attack strengths separately (notably Samus 10, and base-strength attacks for Link/Simon/Ryu/Mega Man/Bill).
4. Add a matrix of regression tests across strengths 0, 6, 10 and 11 against enemy resistances 5 and 11.
5. Only then remove incorrect boolean `pierce_armor` assignments and the generic explosive bypass, weapon by weapon.

No AS3 source was modified. This document records the remaining audit; it does not claim full armor-system parity.
