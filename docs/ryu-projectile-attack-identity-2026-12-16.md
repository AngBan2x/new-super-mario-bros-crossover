# Ryu projectile attack identity — 2026-12-16

## Scope

Adds explicit identities to the three Ryu projectile families currently produced by `src/engine/combat.ts`:

| Port projectile kind | AttackId | Original source family |
| --- | --- | --- |
| `shuriken` | `ryu_shuriken` | `RyuProjectile.TYPE_SHURIKEN` |
| `windmill_shuriken` | `ryu_windmill_shuriken` | `RyuProjectile.TYPE_WINDMILL_SHURIKEN` |
| `fire_wheel` | `ryu_fire_wheel` | `RyuProjectile.TYPE_ART_OF_FIRE_WHEEL` |

The ordinary and windmill shuriken share one port producer branch, but receive different identities because the original source defines different projectile types, damage values, and piercing behavior.

## Source verification

The original `src/com/smbc/projectiles/RyuProjectile.as` declares four source types: shuriken, windmill shuriken, fire dragon ball, and Art of Fire Wheel. Its setup methods distinguish their damage and status properties. The windmill shuriken and fire dragon ball have armor-piercing behavior; the fire wheel has passthrough-defeat behavior.

The port currently exposes producers for shuriken, windmill shuriken, and fire wheel. A search of `src/engine/*.ts` and `src/types.ts` found no fire-dragon-ball producer or projectile kind. This remains a documented parity gap; this change does not fabricate a producer or attach the fire-dragon-ball identity to another attack.

## Runtime impact

The three identities are metadata only and flow through the existing `ProjectileEntity.attackId` collision path. No damage values, hitboxes, trajectory, gravity, lifetime, ammo costs, cadence, status properties, enemy exceptions, or projectile limits were changed.

This change does not claim full Ryu projectile parity.

## Verification

Run lint, unit tests, production build, and Playwright E2E before committing. The original AS3 source remains read-only.
