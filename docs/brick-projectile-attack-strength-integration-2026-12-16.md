# Brick Projectile Damage — Attack Strength Integration (2026-12-16)

## Scope

This change applies the configured original **Attack Strength** multiplier to projectile damage accumulated by ordinary Brick tiles. It deliberately does not alter enemy HP/damage migration, direct melee/head-hit brick breaking, item-block activation, or projectile collision eligibility.

## Source contract

The original `Brick.takeDamage(dmg)` applies `int(dmg * DamageValue.dmgMult)` before reducing Brick health. The original Brick health threshold is 125. The five Attack Strength multipliers were previously source-audited and are implemented by `applyAttackStrengthToSourceDamage` in `src/engine/combatdamage.ts`.

The port's shared `hitBlockWithProjectile` entry point already receives damage in source-scaled integer units. Applying the helper there keeps the operation centralized and avoids multiplying the same projectile at individual weapon callsites.

## Implementation

- `src/engine/physics.ts`: for `brick` tiles only, resolve projectile damage through `applyAttackStrengthToSourceDamage(damageAmount, state.settingsSnapshot.attackStrength)` before adding it to `hitCount`.
- Existing item-block handling remains on its own path.
- Existing callers that exclude Mario fireballs, Simon Holy Water, Bill pass-through shots, and Link/Samus bomb explosions remain unchanged.
- Direct head-hit/melee brick break policies remain separate and are not routed through projectile damage.

## Regression coverage

A deterministic physics regression uses a 125-unit projectile hit:
- `veryWeak`: `int(125 * 0.66) = 82`; the Brick remains below its 125 threshold.
- `strong`: `int(125 * 1.75) = 218`; the Brick breaks.

This also verifies that the runtime setting snapshot is consumed by the shared path.

## Verification

- `bun run lint`: passed.
- `bun run test -- src/__tests__/physicsCollision.test.ts`: passed, 300/300.
- `bun run test`: passed, 704/704 across 24 files.
- `bun run build`: passed; existing Vite warning remains because the minified JavaScript chunk is approximately 597 kB (above the 500 kB advisory threshold).
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): 3/4 passed. The Attack Strength settings test timed out during the initial `page.goto(..., waitUntil: 'domcontentloaded')` after 15 seconds, before exercising settings; the other three smoke/gameplay tests passed. An isolated retry reproduced the same initial-navigation timeout. This is recorded as an unresolved browser/E2E environment failure, not as a passing test or a confirmed gameplay regression.

## Remaining work

This does not complete combat migration. Enemy source HP, dynamic spawn paths, Crab/Koopa numeric health transitions, and attack damage normalization still require their own coordinated runtime integration and source-backed regression tests. Release and production deployment remain blocked pending the user's personal playtest approval.
