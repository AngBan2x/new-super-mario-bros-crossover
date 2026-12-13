# Bill Enemy Hitbox and Armor Audit ? 2026-12-13

## Scope and evidence

This audit compares the extracted SWF `hRect` metadata, the TypeScript enemy dimensions, and the original AS3 Bill projectile/enemy damage path. Canonical AS3 files under `src/com/` were read only.

### Enemy hit rectangles

The manifest stores `hRect` per animation frame. Representative primary rectangles:

| SWF clip | `hRect` | Port dimensions |
|---|---:|---:|
| `Goomba` | `[-14, -30, 28, 30]` | 28 ? 30 |
| `KoopaGreen` | `[-14, -28, 28, 28]` | 28 ? 28 |
| `KoopaRed` | `[-14, -28, 28, 28]` | 28 ? 28 |
| `PiranhaGreen` | `[-14, -38, 28, 38]` | 28 ? 38 |
| `BulletBill` | `[-15.95, -28, 31.9, 28]` | 32 ? 28 (rounded) |
| `HammerBro` | `[-10, -36, 20, 36]` | 20 ? 36 |
| `Lakitu` | `[-15.95, -31.9, 31.9, 31.9]` | 32 ? 32 (rounded) |
| `Beetle` | `[-13.5, -31.9, 27, 31.9]` | 27 ? 32 (rounded) |

These sampled primary rectangles agree with `getEnemyDimensions()` and the existing `matches SWF hRect dimensions` regression test. No speculative dimensions change was made. Koopa and HammerBro frames also expose `hRect2`; that secondary rectangle is not currently represented in the port and requires a separate audit of the original hit-test type selection before implementing it.

### Bill projectile susceptibility

Source references:

- `src/com/smbc/projectiles/BillBullet.as`: constructor always adds `PR_PASSTHROUGH_ALWAYS`; only `flare()` additionally adds `PR_PIERCE_AGG` with `PIERCE_STR_ARMOR_PIERCING`.
- `BillBullet.normal()`, `machineGun()`, `spread()`, and `laser()` set damage and movement but do not add `PR_PIERCE_AGG`.
- `src/com/smbc/enemies/Enemy.as`: `confirmedHitProj()` calls `checkAttackProps()` before applying damage; `checkAttackProps()` rejects an attack when a property is not susceptible, including a failed `PR_PIERCE_AGG` check.
- `src/com/smbc/main/LevObj.as:89-90` defines `PIERCE_STR_ARMORED = 5` and `PIERCE_STR_ARMOR_PIERCING = 6`. `Beetle.as`, `SpikeTop.as`, `Barrel.as`, and `BulletBill.as` use resistance 5. `FireEnemy.as` uses resistance 11.

The port had incorrectly assigned `pierce_armor` to Spread and Laser, and `fire` to Flare. The source only grants Bill's Flare a piercing strength of 6; Normal, Machine Gun, Spread and Laser retain the base strength 0. FireEnemy's resistance is 11, so even Bill Flare must be rejected by it. The earlier boolean `armored` model could not represent this threshold. Flare does not add a fire status property.

## Changes

- Removed `pierce_armor` from Spread and Laser projectiles.
- Kept Laser's `pierce_always` behavior, which is distinct from armor piercing.
- Removed the unsupported `fire` property from Flare.
- Added source-backed numeric resistance thresholds to enemy data and explicit piercing strengths to Bill projectiles: 0 for Normal/Machine Gun/Spread/Laser and 6 for Flare.
- FireEnemy resistance 11 now rejects every Bill weapon, including Flare; resistance-5 Beetle accepts Flare but rejects ordinary Bill shots.
- Added a regression test asserting the exact Bill property sets for all five weapon modes.
- Left sampled enemy dimensions unchanged because the SWF primary rectangles already match.

## Verification

- Focused and full validation for the numeric resistance change: pending.
- Manual Flash-vs-port gameplay comparison against armored enemies remains pending.

## Remaining questions

- Audit `hRect2` against the original `HitTester` hit-test category and each enemy's active collision registration before modeling secondary rectangles.
- Continue auditing other projectile/character piercing strengths. The numeric threshold path is currently wired specifically for Bill projectiles; other weapons retain the existing boolean armor behavior until their source strengths are mapped.
- Compare Flare, Laser, Spread and ordinary shots in browser gameplay against the original executable.
