# Survival Classic power-up bonus bundles — 2026-12-22

## Source behavior

`StatManager.addCharUpgrade` recursively grants character bonuses when it records a Mushroom or, in Classic power-up mode, a Fire Flower. Outside Classic power-up mode, Mushroom uses each character's `mushroomUpgrades` declaration. Fire Flower grants no bonus bundle outside Classic mode.

The TypeScript catalog now records the statically declared portions:

| Character | Modern Mushroom | Classic Mushroom | Classic Fire Flower | Classic damage loss exceptions |
|---|---|---|---|---|
| Link | Blue Ring | Blue Ring | Red Ring, Magic Boomerang, Magic Sword, Bomb Bag, Quiver | Fire Flower loss excludes Bomb Bag and Quiver; Mushroom loss removes Blue Ring only |
| Mega Man | Charge Shot | Charge Shot | runtime weapon | Fire Flower loss removes its runtime weapon (base-class default) |
| Bass | none | Charge Shot (inherited from Mega Man base) | runtime weapon | Fire Flower loss removes its runtime weapon (base-class default) |
| Samus | Long Beam | Long Beam, Missile | Screw Attack, Missile Expansion | Mushroom loss removes Long Beam only; Fire Flower loss removes Screw Attack only |
| Simon | Whip Level 2 | Whip Level 2, Double | Whip Level 3, Triple | Both loss bundles match their grant bundles (base-class default) |
| Sophia | Hyper | Hyper, Hover | Crusher, Wall Climb, Ceiling Climb | Fire Flower loss removes those three, not its runtime weapon |
| Ryu | none | Sword Extension | Scroll | Fire Flower loss removes no bonus |
| Mario / Luigi | none | none | none declared | No character-specific bonus loss bundle |
| Bill | none | runtime weapon | runtime weapon | Both runtime weapons are lost with their respective power-ups (base-class default) |

## Runtime-dependent values

The original classes resolve additional weapon IDs from current settings/state: Link's Classic weapon, Mega Man/Bass's Classic weapon, Samus's Classic weapon, Bill's first/second weapon, and Sophia's Classic weapon. The selection context accepts grant IDs as `classicMushroomBonusUpgrades` and `classicFireFlowerBonusUpgrades`. Damage-loss IDs are supplied separately through `classicMushroomLossBonusUpgrades` and `classicFireFlowerLossBonusUpgrades`: Link and Sophia retain some runtime weapon bonuses, while Samus, Mega Man/Bass and Bill lose their respective Classic Fire Flower weapons. Bill's Classic Mushroom weapon is also lost by the base-class default.

The progression model now records both static gains and source-specific Classic damage losses. Loss behavior follows `Character.takeDamage`: Fire Flower and its loss bundle are removed first; Mushroom and its loss bundle are removed only for `LoseEverything` or when no Fire Flower was active. Removal deliberately does not restore tier availability, matching `StatManager.removeCharUpgrade`. Runtime weapon loss IDs remain explicit context inputs because Link, Samus and Sophia have different getter overrides, while Mega Man/Bass and Bill inherit the base get/loss relationship.

The model still does not implement non-Classic damage responses (`KeepUpgrades`, `LoseSomeUpgrades`, `LoseAllUpgrades`), pickup effects, or runtime state wiring. Those remain blockers; the UI stays disabled.

## Verification boundary

The tests cover modern Mega Man Mushroom grants and Sophia's static Classic bundles plus an explicitly supplied runtime weapon. These are unit-level progression checks, not full gameplay parity. Original ActionScript remains read-only.
