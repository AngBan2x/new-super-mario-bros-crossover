# Simon projectile attack identity — 2026-12-16

## Scope

Adds explicit attack identities to Simon's four projectile families created in `src/engine/combat.ts`:

| Projectile kind | AttackId | Original source family |
| --- | --- | --- |
| `dagger` | `simon_dagger` | `SimonProjectile.TYPE_DAGGER` |
| `simon_axe` | `simon_axe` | `SimonProjectile.TYPE_AXE` |
| `simon_cross` | `simon_cross` | `SimonProjectile.TYPE_CROSS` |
| `holy_water` | `simon_holy_water` | `SimonProjectile.TYPE_HOLY_WATER` |

## Source verification

The original `src/com/smbc/projectiles/SimonProjectile.as` defines the four projectile type constants and configures their attack damage and properties independently. In particular, the axe and cross use passthrough behavior, while the holy-water bottle has passthrough and armor-piercing properties and becomes a flame after impact. These differences are why each family receives its own identity.

The source class and its `setType()` implementation were inspected directly. The port's attack-damage source mapping is also recorded in `docs/combat-attack-damage-source-audit-2026-12-15.md`.

## Runtime impact

The identity is metadata only and follows the existing `ProjectileEntity.attackId` -> collision -> `damageEnemy()` path. The four IDs are not inferred from projectile visuals.

No damage values, collision boxes, trajectory, gravity, lifetime, hit limits, ammo costs, cadence, status properties, or enemy behavior were changed. In particular, this does not claim full Simon combat parity.

## Verification

Run lint, unit tests, production build, and Playwright E2E before committing. The original AS3 source remains read-only.


## Stopwatch duration parity — 2026-12-24

`Simon.as` defines `STOP_WATCH_DURATION = 3000` milliseconds and constructs the one-shot timer with that duration. The TypeScript simulation measures `stopwatchTimer` in seconds, so `fireSubWeapon()` now sets it to `3` seconds rather than `5.5`. The Simon ammo/combat regression asserts the source-equivalent duration.

- Implementation commit: `4de7fc85b4996450aed0b0589df1b4f5bc36d5d7` (`fix: match Simon Stopwatch duration to source`). CI verification pending.


## Simon projectile launch constants — 2026-12-24

`SimonProjectile.as` defines a shared launch origin of 22 px horizontally and 50 px above Simon while standing / 30 px while crouching. The TypeScript dispatcher now uses that origin and the source launch values: Dagger 500 px/s; Axe 250 px/s with -560 px/s initial vertical speed and 1500 px/s² gravity (900 px/s downward cap); Cross 200 px/s; Holy Water 250 px/s with -100 px/s initial vertical speed and 1200 px/s² gravity. The existing TypeScript Cross turn/return lifecycle still differs from the source distance-triggered acceleration and remains an explicit follow-up; this change does not claim complete projectile parity.

- Projectile launch implementation commit: `dd281cc8b9a28f2941ac519a9dc26a9821e86266` (`fix: align Simon projectile launch physics with source`). CI verification pending.


## Cross return lifecycle — 2026-12-25

The original `SimonProjectile.as` starts Cross acceleration only after its horizontal position passes `crossEndX = launchX + 220 * direction`. It then applies `CROSS_AX = 700` px/s² opposite the initial direction until velocity reverses. `crossReverse()` flips the projectile and enables character collision; acceleration continues, so the returning Cross follows a horizontal trajectory rather than homing toward Simon. Before the distance point, reaching either horizontal stage boundary forces velocity to `-CROSS_VX * initialDirection` and activates the same return collision. The TypeScript runtime now models those transitions and removes the Cross on collision with Simon. Windmill Shuriken retains its separate homing behavior.

- Source: `src/com/smbc/projectiles/SimonProjectile.as` (`CROSS_AX`, `CROSS_VX`, `CROSS_DISTANCE`, `updateObj()`, `crossReverse()`, `checkLoc()`, `hitCharacter()`).
- Regression coverage: distance threshold, acceleration/reversal, straight-line return, Simon collision and horizontal boundary reversal.
- Implementation commit: pending.
