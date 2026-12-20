# Survival upgrade progression primitives — 2026-12-20

## Scope

This change adds pure TypeScript progression primitives corresponding to the original StatManager tier lifecycle. It is a tested foundation, not a completed Survival integration: no character catalog is wired to it, no pickup effects are invoked by it, and the revival UI remains gated from strengthening living characters.

## Source contract

The implementation was checked against the original source:

- StatManager.getRandomUpgrade (around line 1339): prioritizes Mushroom/Fire Flower when eligible, filters viewed candidates from the active available dictionary, advances to the next available tier, and uses a character-specific max-tier fallback when no tier remains.
- StatManager.getRandomValueFromDct (around line 1376): removes viewed entries from the available dictionary before random selection.
- StatManager.prepareNextUpgrade (around line 1139): removes the spawned upgrade from available, marks ordinary upgrade types viewed, and advances tier when the active available dictionary is empty.
- StatManager.getNextAvailableTier (around line 1427): searches forward from the current tier, then wraps through earlier tiers; it resolves already-obtained upgrades through the character's explicit replacement dictionary.
- StatManager.setTier (around line 1473): resets viewed state and inserts not-yet-obtained candidates for the selected tier, including replacement candidates.
- StatManager.addCharUpgrade (around line 1180): records obtained upgrades, removes them from available, and adds a declared replacement when applicable.
- StatManager.charIsFullyUpgraded (around line 1159): outside Classic Mode, checks whether the available-upgrade dictionary is empty. Classic Mode instead requires both Mushroom and Fire Flower.

## Implemented primitives

src/engine/survivalUpgrades.ts now provides:

- Immutable progress initialization with master tiers, obtained upgrades and explicit replacement pairs.
- Source-shaped next-tier lookup with wraparound.
- Tier activation and viewed-state reset.
- Deterministic/injectable random selection after viewed filtering.
- Spawn-time preparation and tier advancement.
- Obtained-upgrade recording and replacement insertion.
- The non-Classic available-list full-upgrade predicate.

The module deliberately accepts source upgrade identifiers and replacement pairs from its caller. It does not guess mappings from original identifiers to current port pickup kinds. The original character catalogs, Mushroom/Fire Flower bundles, single-upgrade groups, never-lose/restorable behavior and max-tier ammunition fallbacks still need to be modelled and verified before runtime integration.

## Verification

- src/__tests__/survivalUpgrades.test.ts: five deterministic tests cover tier progression, viewed filtering, explicit replacement, exhaustion and immutability.
- bunx vitest run src/__tests__/survivalUpgrades.test.ts src/__tests__/survival.test.ts: 2 files passed, 17 tests passed.
- bun run lint: passed.
- git diff --check: passed.

## Remaining gates

1. Build the source-backed per-character catalog including initial, Mushroom, never-lose, restorable and replaceable upgrades.
2. Map every active source candidate to a verified port effect or keep it explicitly unsupported.
3. Model single-upgrade replacement and max-tier ammo/energy fallbacks.
4. Persist progress through character carry, death/revival and saved-run restoration.
5. Integrate the original two-upgrade revival boost only after all selectable outcomes are effect-safe and covered by tests.

No runtime behavior or release status is changed by this foundation.
