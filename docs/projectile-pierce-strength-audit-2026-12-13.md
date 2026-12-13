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
| Sophia standard missile (`SH_MISSILE`) | 10 | `SophiaBullet.as:124-132` |
| Sophia homing missile (`SH_HOMING_MISSILE`) | 0 (the strength-10 addition is commented out) | `SophiaBullet.as:111-122` |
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

## Implementation status

The port now carries numeric `pierceStrength` through player projectile hits and bomb-radius damage. An omitted value is interpreted as the original base projectile strength 0; source-specific overrides are explicit. `pierce_always` remains a separate pass-through behavior and does not grant armor penetration.

Source-backed values implemented in `src/engine/combat.ts` and `src/engine/enemies.ts`:

- Link: bomb 10, boomerang 10, arrow and shooting sword 0.
- Mega Man: Hard Knuckle 10; default/charge projectile and Metal Blade 0.
- Samus: missile 10, normal/ice/wave beam 0, Screw Attack character hit 10, morph-ball bomb 0 (`SamusBomb.as` has no piercing override).
- Simon: Holy Water 6; dagger, axe, cross and whip 0.
- Ryu: Windmill Shuriken 6 and melee slash 0. The source Fire Dragon Ball is strength 6, but the current port does not yet expose a distinct matching projectile; `fire_wheel` corresponds to Art of Fire Wheel and remains 0.
- Sophia: standard missile 10; homing missile 0 because the strength-10 source line is commented out. Ordinary cannon shots remain 0.
- Bill: Normal, Machine Gun, Spread and Laser 0; Flare 6.
- Attached `HammerWeapon`: 11. The separate Mario/Luigi `player_hammer` projectile is not the same source class and remains 0 pending a class-level mapping.

The generic projectile collision path and `triggerBombExplosion()` now pass numeric strength to `damageEnemy()`. The Sophia missile path compares its strength to the target threshold, so standard missiles penetrate resistance 5 but not 11; homing missiles retain strength 0. The Atom screen-clear effect explicitly uses strength 11 to cover the highest enemy threshold currently identified.

Incorrect boolean armor bypass tags were removed from the mapped base-strength attacks (Link arrow, Mega Man Metal Blade/charge, Simon dagger/axe/cross, Link shooting sword, Simon/Ryu melee, and Samus wave beam). Bill Flare retains its legacy tag for compatibility, but its numeric strength is authoritative on the Bill projectile path.

Regression coverage now includes the strength 0/6/10/11 ? resistance 5/11 matrix, Sophia standard missile vs resistance-5 armor, and Link/Samus bomb explosion propagation. Validation on the working tree: `bun run test` passed (547 tests), `bun run lint` passed (`tsc --noEmit`), `bun run build` passed (with the existing >500 kB bundle-size warning), and `bun run test:e2e` passed its single application-startup smoke test. The E2E test does not exercise weapon gameplay.

## Remaining audit work

1. Map the remaining original attack classes not yet represented directly in the port, especially Ryu Fire Dragon Ball and the separate Mario/Luigi thrown hammer.
2. Audit every non-projectile `damageEnemy()` caller still using the legacy boolean fallback (for example enemy shell collisions and star contact) against its original `PR_PIERCE_AGG` value.
3. Remove the legacy `explosive`/`pierce_armor` fallback only after all remaining direct damage callsites have source-backed numeric values.
4. Complete gameplay/browser comparison against the original for each affected weapon and resistance matchup; automated tests alone do not establish 1:1 parity.

No AS3 source was modified. This document records the remaining audit; it does not claim full armor-system parity.
