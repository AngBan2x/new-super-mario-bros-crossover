# Survival Modern damage response — 2026-12-22

## Source contract

The reference is `Character.takeDamage`, `Character.beforeLoseSomeUpgradesCalled`, `MegaManBase.beforeLoseSomeUpgradesCalled`, and `StatManager.removeAllUpgradesForChar` / `removeCharUpgrade`.

- All non-Classic responses first remove Mushroom. In Modern mode, its declared `mushroomUpgrades` are also removed unless difficulty is Very Easy; each individual removal still respects `neverLoseUpgrades`.
- `KeepUpgrades` preserves the remaining progression. MarioBase characters additionally lose Fire Flower; other characters do not.
- `LoseSomeUpgrades` runs the character hook first, then clears obtained upgrades while retaining `neverLoseUpgrades`. Remaining `restorableUpgrades` are stored with the viewed-upgrade list and current tier for non-MarioBase characters. Progression resets to tier zero.
- Mega Man and Bass have a special hook: one third of currently obtained restorable upgrades (minimum one) are removed before the remaining restorable upgrades are stored. The original AS3 implementation indexes the first `count` entries of the restorable candidate list rather than its full length; the model deliberately preserves that selection bias.
- `LoseAllUpgrades` clears all obtained upgrades, including permanent ones, resets progression to tier zero, and grants the character's `START_WITH_UPGRADES`. It does not store recoverable upgrades.

## Implementation

`applySurvivalModernDamageLoss` models the obtained/available/viewed/tier progression transition and returns the recoverable snapshot separately. It accepts an injected random source for deterministic tests and explicit flags for MarioBase, Very Easy difficulty, and the Mega Man/Bass hook.

`restoreSurvivalStoredUpgrades` models the later Mushroom recovery path (`Character.fakeMushroomUpgrades` / `StatManager.addStoredUpgrades`): it restores the saved viewed list and replays stored upgrades in order, including single-upgrade replacement. The saved tier is deliberately not restored because the original `setTier` call is commented out.

These functions do not apply gameplay-side effects such as ammo changes, active weapon changes, HUD updates, damage animation, or pickup callbacks. They are not wired into the runtime damage pipeline. The UI remains disabled until those effects and the full pickup lifecycle are integrated.

## Verification

Unit tests cover all three response policies, Mushroom bonus removal and the Very Easy exception, MarioBase Fire Flower loss, permanent and restorable upgrades, the Mega Man/Bass pre-loss hook, tier reset, and starting upgrades. These are deterministic progression tests, not end-to-end gameplay parity evidence.
