# Link projectile attack identity — 2026-12-16

## Scope

This change extends the typed attack-identity foundation to the four Link projectile producers in `src/engine/combat.ts`:

| Port projectile kind | AttackId |
| --- | --- |
| `boomerang` / `magic_boomerang` | `link_boomerang` |
| `link_bomb` | `link_bomb` |
| `arrow` | `link_arrow` |
| `sword_beam` | `link_sword_beam` |

Both boomerang variants intentionally share one identity because they are the same Link attack family with different upgrade behavior. The sword beam remains distinct from the close-range `link_sword` identity.

## Source basis

- `src/com/smbc/projectiles/LinkProjectile.as` is included in the source attack audit.
- `src/com/smbc/projectiles/LinkBoomerang.as` is documented in the existing boomerang trajectory, enemy-stop, and pickup-parity audits.
- `docs/link-ammo-reserve-parity-audit-2026-12-14.md` documents the separate bomb and arrow ammunition behavior.
- `docs/combat-attack-damage-source-audit-2026-12-15.md` records the source damage values for Link's arrow, bomb, and sword attacks.

## Runtime impact

Identity is metadata only. Projectile collision already forwards `ProjectileEntity.attackId` into `damageEnemy()`; this change makes Link's four projectile producers participate in that path.

No damage, hitbox, velocity, gravity, lifetime, pierce strength, properties, ammo cost, cooldown, projectile cap, or collision behavior was changed. No new enemy-specific exception is introduced. The identities are groundwork for a later coordinated combat migration, not a claim that source damage parity is complete.

## Verification

The typed union and producer annotations must pass TypeScript/lint, unit tests, production build, and the existing Playwright suite before commit.
