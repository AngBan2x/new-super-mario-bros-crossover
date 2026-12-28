# Survival max-tier fallback catalog — 2026-12-21

## Source behavior

The original `StatManager.getRandomUpgrade` calls `maxTierUpgrades(charNum)` when `getNextAvailableTier` returns `-1`. The original `maxTierUpgrades` switch defines rewards for only five characters:

| Character | Reward |
|---|---|
| Mega Man / Bass | `REG_weaponEnergyBig` |
| Link | random: `REG_arrowAmmo` or `REG_bombAmmo` |
| Samus | `REG_missileAmmo` |
| Sophia | random: `REG_homingMissileAmmo` or `REG_missileAmmo` |
| Mario, Luigi, Simon, Bill, Ryu | `null` (no fallback case) |

The Link and Sophia alternatives use the original `Math.random() < .5` branch order. The port catalog keeps that order so the selection function can be deterministic under an injected random source.

## Port changes

- Added `maxTierFallbacks` to each source-backed character catalog.
- Added `chooseSurvivalMaxTierFallback`, returning the sole reward, selecting between the two source-ordered rewards, or returning `null` when the source has no fallback.
- Added tests for all ten characters and both branches of each random fallback.
- Confirmed the TypeScript pickup dispatcher handles the corresponding regular pickup kinds: weapon energy, Link arrow/bomb ammunition, Samus missile ammunition, and Sophia missile/homing-missile ammunition.

## Source references

- `src/com/smbc/managers/StatManager.as`: `getRandomUpgrade` and private `maxTierUpgrades`.
- `src/com/smbc/data/PickupInfo.as`: canonical `REG_*` pickup constants.
- `src/engine/combat.ts`: `applyPickupToHero` regular-ammunition and weapon-energy cases.

## Verification and boundary

This adds source-backed fallback data and a pure selector only. It does not yet connect the fallback selector to the Survival pickup-spawn runtime, and it does not enable revival strengthening. CI must pass on the resulting commit before treating the code as validated. Manual original-versus-port pickup comparison remains pending.
