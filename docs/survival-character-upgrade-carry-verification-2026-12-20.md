# Survival character upgrade carry verification — 2026-12-20

## Findings

Survival does not need a second copy of the obtained upgrades in `SurvivalState`. The current runtime already persists per-character `HeroEntity` snapshots in `campaignCharacterStates`, stores them in `SavedRunData.characterStates`, and supplies the selected character's snapshot to `GameCanvas.initialPlayerCarry`.

The relevant carry paths in `src/engine/levels.ts` are:
- `getHeroDeathCarry`: preserves upgrades, unlocked weapons, character ammunition/capacity, and other progression when a character dies.
- `getHeroReconstructionCarry`: preserves upgrades and viewed-upgrade state when rebuilding the same character between stages.
- `createHeroEntity`: restores the supplied carry snapshot when reconstructing that character.

The App flow stores the dead character's carry under its own character ID before opening Survival character selection. When that character is selected again, the same per-character snapshot is supplied back to the new hero entity. Saved runs serialize this map as `characterStates`.

## Verification added

Added `src/__tests__/survivalCharacterCarry.test.ts`:
1. Link's upgrades, unlocked weapons, and bomb/arrow capacities survive death and reselection reconstruction.
2. Sophia's upgrades and viewed-upgrade state survive same-character stage reconstruction.
3. Death carry snapshots copy the upgrade array rather than retaining a mutable reference to the live player array.

## Boundary

This confirms persistence of current hero progression. It does **not** implement the missing generic per-character upgrade selection lifecycle, the viewed/available tier bookkeeping for all characters, or safe two-upgrade revival strengthening. Those remain separate work and the revival strengthening path stays disabled.

## Validation

- Targeted carry tests: 3/3 passed.
- Full Vitest suite: 37 files, 905 tests passed.
- TypeScript lint (`bun run lint`): passed.
