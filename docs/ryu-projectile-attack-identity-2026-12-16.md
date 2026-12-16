# Ryu projectile attack identity — 2026-12-16

## Scope

Adds explicit identities to the Ryu projectile families produced by `src/engine/combat.ts`:

| Port projectile kind | AttackId | Original source family |
| --- | --- | --- |
| `shuriken` | `ryu_shuriken` | `RyuProjectile.TYPE_SHURIKEN` |
| `windmill_shuriken` | `ryu_windmill_shuriken` | `RyuProjectile.TYPE_WINDMILL_SHURIKEN` |
| `fire_wheel` | `ryu_fire_wheel` | `RyuProjectile.TYPE_ART_OF_FIRE_WHEEL` |
| `fire_dragon_ball` | `ryu_fire_dragon_ball` | `RyuProjectile.TYPE_FIRE_DRAGON_BALL` |

The ordinary and windmill shuriken share one port producer branch, but receive different identities because the original source defines different projectile types, damage values, and piercing behavior.

## Source verification

The original `src/com/smbc/projectiles/RyuProjectile.as` declares four source types: shuriken, windmill shuriken, fire dragon ball, and Art of Fire Wheel. Its setup methods distinguish their damage and status properties. The windmill shuriken and fire dragon ball have armor-piercing behavior; the fire wheel has passthrough-defeat behavior.

The port now exposes a producer and typed identity for all four source projectile families. Fire Dragon Ball has its own 400-source-damage identity, 5-Ninjitsu firing cost, numeric pierce strength 6, and defeat-only pass-through. Its source frame timing, exact hitbox, backward-climb direction and verified sound are still incomplete; see [Ryu Fire Dragon Ball Source-to-Port Gap](./ryu-fire-dragon-ball-source-to-port-gap-2026-12-16.md).

## Runtime impact

The existing three identities remain metadata-only. Fire Dragon Ball adds a producer and a conditional collision path; its remaining source-parity limits are tracked separately in the gap audit.

This change does not claim full Ryu projectile parity.

## Verification

Run lint, unit tests, production build, and Playwright E2E before committing. The original AS3 source remains read-only.
