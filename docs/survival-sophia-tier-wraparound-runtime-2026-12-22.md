# Sophia Survival Upgrade Tier Wraparound — 2026-12-22

## Source contract

`StatManager.prepareNextUpgrade()` removes the newly revealed pickup from the available dictionary, records it as viewed, and immediately calls `setTier(getNextAvailableTier())` when the pool becomes empty. `setTier()` resets the viewed dictionary and adds unobtained entries from the selected tier, resolving a previously obtained upgrade through its replacement mapping.

For Sophia, the currently transcribed modern catalog contains one tier: `UPG_hover`, `UPG_crusher`, and `UPG_wallClimb`. The wall-climb upgrade can be replaced by `UPG_ceilingClimb` after collection.

## Runtime correction

`resolveBlockPickupKind()` now mirrors the immediate one-tier reset after revealing the last currently available Sophia candidate. It rebuilds the tier from canonical obtained IDs and resolves replacements before selection. When the pickup is collected, the shared pickup boundary removes that canonical ID from the rebuilt available pool and then adds its replacement, matching `StatManager.addCharUpgrade()`. Character-specific active-upgrade checks remain in place; max-tier ammunition remains the fallback when no eligible upgrade remains.

This is deliberately Sophia-only. Other characters' available/viewed tier state and pickup effects are not inferred from this integration.

## Regression coverage

A deterministic physics test reveals every Sophia tier-zero upgrade without collecting it, then verifies that the viewed set resets immediately and the next block starts a fresh cycle. Existing tests continue to cover replacement availability after `UPG_wallClimb` is collected and max-tier ammunition after all upgrades are obtained.

## Verification boundary

CI must complete successfully on the exact commit; this does not replace the user's requested manual comparison against the original game. No release or deployment is authorized.
