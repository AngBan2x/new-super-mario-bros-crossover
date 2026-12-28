# Combat damage normalization implementation — 2026-12-15

## Delivered

Added `src/engine/combatdamage.ts` with:

- `SOURCE_COMBAT_UNITS_PER_PORT_UNIT = 100`.
- The five source `AttackStrength.as` multipliers (0.66, 0.75, 1, 1.75, 3).
- `normalizeSourceDamage(sourceDamage, strength)`, which multiplies in original integer units, truncates with `Math.trunc` to mirror AS3 `int()`, and only then converts to the port's fractional scale.
- Input validation for negative and non-finite source damage.

Added `src/__tests__/combatdamage.test.ts` covering source scale, all multipliers, truncation order, fractional output and invalid inputs.

## Important scope boundary

This is a tested conversion primitive, not a global combat migration. Existing enemy HP, projectile damage and melee damage remain unchanged. The current gameplay model uses simplified HP values, so switching only enemy HP or only attack damage would change combat balance and could break Koopa/Crab state thresholds. The source-backed health/attack mapping must be migrated together in a subsequent bounded implementation.

No original AS3 files under `src/com/` were changed.

## Verification on working tree

- `bun run test -- src/__tests__/combatdamage.test.ts`: 5/5 passed.
- `bun run lint`: passed after correcting Windows filename casing.
- `bun run test`: 620/620 passed across 21 files.
- `bun run build`: passed.
- `git diff --check`: passed.

The full test/build command exited 0. The build output retains the previously documented Vite chunk-size warning; no unrelated chunking changes were made.

## Next step

Create source-backed normalized enemy health profiles by enemy kind and subtype, and identify every state threshold and attack call site that depends on HP. Migrate health and attacks together only after the full matrix is covered by regression tests. Until then, the helper remains intentionally unused by runtime combat.
