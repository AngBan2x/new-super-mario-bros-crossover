# Survival upgrade tier wraparound parity — 2026-12-21

## Finding

The TypeScript `getNextSurvivalUpgradeTier` previously resolved replacement IDs in both its forward scan and its wraparound scan. The original ActionScript `StatManager.getNextAvailableTier` does not do that: it resolves `player.replaceableUpgrades[puType]` only in the first scan (from the next tier through the maximum tier). Its second scan (tier zero through `tierStart`) checks only whether the declared source upgrade ID is absent from the obtained-upgrade dictionary.

This is an observable algorithm difference for a character whose predecessor upgrade has already been obtained and whose replacement is not yet obtained. During the fallback scan, the original can report no next tier even though that replacement exists. The port must preserve that behavior rather than silently making the algorithm more permissive.

## Change

- Kept replacement resolution in the forward scan.
- Changed the wraparound scan to test only the original tier entry against `obtained`, matching the second AS3 loop.
- Added a regression test with a fully obtained three-tier catalog and an explicit predecessor/replacement pair. With the current tier in the middle, the expected result is `-1`.

## Source evidence

- `src/com/smbc/managers/StatManager.as`, `getNextAvailableTier`: first loop resolves an obtained upgrade through `player.replaceableUpgrades`; the subsequent wraparound loop checks `!obtainedDct.containsValue(puType)` without replacement resolution.
- `src/engine/survivalUpgrades.ts`, `getNextSurvivalUpgradeTier`: now follows those two distinct scan rules.

## Verification status

- Regression test added; execution is not available through the GitHub contents API.
- `bun run test`, `bun run lint`, `bun run build` and Playwright have not been run for this commit.
- The GitHub Actions result for the exact commit must be checked before treating this change as validated.

## Scope boundary

This is a narrow source-parity correction to a pure progression primitive. It does not enable Survival revival strengthening, add pickup effects, or claim full Survival parity. The source's max-tier fallback and character-specific pickup-effect gaps remain open.
