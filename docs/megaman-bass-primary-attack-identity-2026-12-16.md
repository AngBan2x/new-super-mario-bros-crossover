# Mega Man and Bass primary attack identity — 2026-12-16

## Scope

Adds explicit identities to the three primary projectile producers in `src/engine/combat.ts`:

| Port projectile kind | AttackId | Original source family |
| --- | --- | --- |
| `mega_buster` | `megaman_buster` | `MegaManProjectile.TYPE_MEGA_BUSTER` |
| `bass_buster` | `bass_buster` | `MegaManProjectile.TYPE_BASS_BUSTER` |
| `mega_charge` | `megaman_charge_shot` | Mega Man charge-shot projectile family (`TYPE_CHARGE_WEAK` / `TYPE_CHARGE_STRONG`) |

The current port's charged projectile is emitted at the full-charge threshold, so its identity describes that port producer and does not imply that weak-charge source behavior has been implemented.

## Source verification

The original `src/com/smbc/projectiles/MegaManProjectile.as` declares separate Mega Buster, Bass Buster, weak charge, and strong charge types. The identity values remain distinct even where the port uses similar projectile presentation.

## Runtime impact

These IDs are metadata only and follow the existing projectile collision identity path. No damage values, projectile caps, cooldowns, charge thresholds, hitboxes, velocity, lifetime, properties, or enemy exceptions were changed.

This is limited to primary attacks. Mega Man/Bass subweapons and their many source-specific variants remain to be mapped separately.

## Verification

Run lint, unit tests, production build, and Playwright E2E before committing. The original AS3 source remains read-only.
