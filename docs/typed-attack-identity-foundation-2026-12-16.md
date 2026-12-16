# Typed Attack Identity Foundation — 2026-12-16

## Scope

Introduce a stable, typed source-attack identity independent of a projectile's presentation/runtime `kind`. This is the first bounded step toward the coordinated combat migration; it does not alter damage, enemy health, projectile timing, or collision behavior.

## Implementation

- Added the shared `AttackId` type and optional `ProjectileEntity.attackId` field.
- Tagged newly-created Mario fireballs with `attackId: 'mario_fireball'`.
- Projectile/enemy collision now forwards the explicit identity to `damageEnemy`; it no longer infers the special combat identity from the projectile's display/runtime kind.
- `damageEnemy` accepts the shared `AttackId` type. The existing Crab first-fireball exception remains unchanged.

## Migration boundary

At this stage `AttackId` intentionally contains only the one source identity already required by a verified gameplay exception. Do not add speculative attack names or migrate damage constants in isolation. Expand the catalog only alongside source-backed attack mappings and tests for the corresponding producers and consumers.

The next combat step is to inventory every projectile and melee producer, map each to the original AS3 damage constant/properties, and extend identity propagation without changing numeric behavior. Damage and enemy HP must then migrate together, including Koopa thresholds, Crab's state transition, Bowser's player-dependent health, armor/pierce and Brick damage.

## Verification

Pending execution on this commit: `bun run lint`, `bun run test`, `bun run build`, and relevant Playwright coverage. This change is infrastructure only; it does not satisfy manual gameplay acceptance.
