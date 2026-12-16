# Samus projectile attack identity — 2026-12-16

## Scope

Adds explicit identities to the Samus projectile producers in `src/engine/combat.ts`:

| Port projectile kind | AttackId | Original source family |
| --- | --- | --- |
| Samus missile (shared missile producer) | `samus_missile` | `SamusShot.SHOT_TYPE_MISSILE` |
| `morph_bomb` | `samus_morph_bomb` | `SamusBomb` |
| `samus_beam` | `samus_beam` | `SamusShot.SHOT_TYPE_NORMAL` |
| `samus_ice` | `samus_ice_beam` | `SamusShot.SHOT_TYPE_ICE` |
| `samus_wave` | `samus_wave_beam` | `SamusShot.SHOT_TYPE_WAVE` |

The generic missile producer is also used by Sophia, so the missile identity is attached only when the active character is Samus. Long Beam remains part of the normal-beam identity because the source class keeps the same normal shot type and changes its range.

## Source verification

The original `src/com/smbc/projectiles/SamusShot.as` defines normal, ice, wave, and missile shot types. It applies freeze to the ice beam and distinct damage/range behavior to the other beam types; the missile receives armor-piercing strength 10. `src/com/smbc/projectiles/SamusBomb.as` defines the separate morph-ball bomb attack and its timed explosion.

## Runtime impact

These IDs are metadata only and flow through the existing projectile collision identity path. The missile's existing Sophia behavior is unchanged.

No damage values, hitboxes, velocities, range, gravity, timers, ammo costs, cadence, status properties, enemy exceptions, or projectile limits were changed. This change does not claim complete Samus parity.

## Verification

Run lint, unit tests, production build, and Playwright E2E before committing. The original AS3 source remains read-only.
