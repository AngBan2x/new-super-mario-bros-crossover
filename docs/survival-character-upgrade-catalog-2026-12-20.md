# Survival character upgrade catalog — 2026-12-20

## Scope

Added a typed, source-backed catalog for the ten characters supported by the current Survival roster. The catalog records active `OBTAINABLE_UPGRADES_ARR` tiers and the active character declarations for mushroom, never-lose, restorable, start-with, single, and replaceable upgrades.

Source of truth: the corresponding character classes under `src/com/smbc/characters/`. Commented-out historical tier layouts were excluded. The ActionScript sources remain read-only.

## Important distinctions retained

- Mega Man starts with Rush Coil and has Charge Shot as a mushroom upgrade; neither is inserted into the obtainable tier.
- Ryu starts with Shuriken, which is also declared in the never-lose and single-upgrade lists.
- Samus starts with Morph Ball and declares Ice Beam/Wave Beam as single upgrades.
- Simon starts with Dagger and has Double → Triple replacement.
- Bill's replacement chain is Laser/Flare/Machine/Spread → Rapid 1 → Rapid 2.
- Mega Man and Bass replace each of their nine obtainable weapons with Energy Balancer. Mega Man's starting Rush Coil is separately declared as never-lose and is not in its replacement map.
- Sophia declares Wall Climb → Ceiling Climb.
- Mario and Luigi share the Mario Fire Flower tier declaration.

## Safety boundary

Catalog entries are normalized to the canonical `UPG_*` pickup strings declared in `src/com/smbc/data/PickupInfo.as`. This makes their identifiers compatible with the TypeScript pickup dispatcher; it does not assert that every corresponding pickup effect is implemented. The catalog is deliberately not wired into live Survival revival selection. The effect-coverage audit remains the gate before that behavior can be enabled.

## Validation

The catalog tests verify character coverage, active tier boundaries, canonical pickup identifiers, separation of initial/mushroom upgrades, replacement declarations, unknown character handling, and defensive copies returned by the lookup helper.

- Targeted Vitest: 2 files, 11 tests passed.
- Full Vitest suite: 36 files, 902 tests passed.
- TypeScript lint (`bun run lint`): passed.
- Playwright Survival E2E (`bun run test:e2e -- e2e/survival.spec.ts`): 1 test passed; existing startup/revival-selection life-cost flow remains green.
- Production build: passed; Vite emitted the existing non-blocking chunk-size warning (main JS chunk 630.45 kB minified).
