# Survival Classic power-up bonus bundles — 2026-12-22

## Source behavior

`StatManager.addCharUpgrade` recursively grants character bonuses when it records a Mushroom or, in Classic power-up mode, a Fire Flower. Outside Classic power-up mode, Mushroom uses each character's `mushroomUpgrades` declaration. Fire Flower grants no bonus bundle outside Classic mode.

The TypeScript catalog now records the statically declared portions:

| Character | Modern Mushroom | Classic Mushroom | Classic Fire Flower |
|---|---|---|---|
| Link | Blue Ring | Blue Ring | Red Ring, Magic Boomerang, Magic Sword, Bomb Bag, Quiver |
| Mega Man | Charge Shot | Charge Shot | runtime weapon |
| Bass | none | Charge Shot (inherited from Mega Man base) | runtime weapon |
| Samus | Long Beam | Long Beam, Missile | Screw Attack, Missile Expansion |
| Simon | Whip Level 2 | Whip Level 2, Double | Whip Level 3, Triple |
| Sophia | Hyper | Hyper, Hover | Crusher, Wall Climb, Ceiling Climb |
| Ryu | none | Sword Extension | Scroll |
| Mario / Luigi | none | none | none declared |
| Bill | none | runtime weapon | runtime weapon |

## Runtime-dependent values

The original classes resolve additional weapon IDs from current settings/state: Link's Classic weapon, Mega Man/Bass's Classic weapon, Samus's Classic weapon, Bill's first/second weapon, and Sophia's Classic weapon. The selection context accepts these as `classicMushroomBonusUpgrades` and `classicFireFlowerBonusUpgrades` rather than guessing values.

The strengthening projection now records static and explicitly supplied bonuses as obtained upgrades, including replacement handling. It does not implement the original loss-bundle behavior (`classicLoseMushroomUpgrades` / `classicLoseFireFlowerUpgrades`), pickup effects, or runtime state wiring. Those remain blockers; the UI stays disabled.

## Verification boundary

The tests cover modern Mega Man Mushroom grants and Sophia's static Classic bundles plus an explicitly supplied runtime weapon. These are unit-level progression checks, not full gameplay parity. Original ActionScript remains read-only.
