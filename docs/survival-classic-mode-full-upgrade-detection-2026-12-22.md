# Survival Classic Mode full-upgrade detection — 2026-12-22

## Source contract

The original StatManager.charIsFullyUpgraded has two distinct rules:

- In Classic Mode, a character is fully upgraded only after both Mushroom and Fire Flower have been obtained.
- Outside Classic Mode, completion is determined by an empty available-upgrade dictionary.

The existing TypeScript helper previously represented only the non-Classic rule. This change adds an explicit classicMode argument and uses the same pickup identifiers already recognized by prepareSurvivalUpgrade (mushroom and fireFlower).

## Implementation

- isSurvivalCharacterFullyUpgraded(progress, classicMode) now selects the source-specific rule.
- The default remains false for classicMode, preserving existing callers and non-Classic behavior.
- Added tests for incomplete/complete Classic ownership and for non-Classic availability semantics.
- This remains a pure progression primitive. It does not enable revival strengthening or claim that all upgrade pickup effects are implemented.

## Verification boundary

The exact-commit CI run is required before treating this change as validated. Original-game manual comparison remains pending.
