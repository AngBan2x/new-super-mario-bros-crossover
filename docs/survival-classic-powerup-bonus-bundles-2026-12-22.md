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
| Bill | none | configured first weapon (normally unreachable) | configured second weapon | `Bill.canGetMushroom = false`; Classic damage is fatal before the ordinary loss path can run |

## Runtime-dependent values

The original classes resolve additional weapon IDs from current settings/state: Link's Classic weapon, Mega Man/Bass's Classic weapon, Samus's Classic weapon, Bill's first/second weapon, and Sophia's Classic weapon. The selection context accepts grant IDs as `classicMushroomBonusUpgrades` and `classicFireFlowerBonusUpgrades`. Damage-loss IDs are supplied separately through `classicMushroomLossBonusUpgrades` and `classicFireFlowerLossBonusUpgrades`: Link and Sophia retain some runtime weapon bonuses, while Samus, Mega Man/Bass and Bill lose their respective Classic Fire Flower weapons. Bill's Classic Mushroom weapon is also lost by the base-class default.

The progression model now records both static gains and source-specific Classic damage losses. Loss behavior follows `Character.takeDamage`: Fire Flower and its loss bundle are removed first; Mushroom and its loss bundle are removed only for `LoseEverything` or when no Fire Flower was active. Removal deliberately does not restore tier availability, matching `StatManager.removeCharUpgrade`. Runtime weapon loss IDs remain explicit context inputs because Link, Samus and Sophia have different getter overrides, while Mega Man/Bass and Bill inherit the base get/loss relationship.

## Port runtime implementation — 2026-12-25

Commits `2a11713305e0cd5d7a2fdcf38bcf533be2818cad` and `180942f4a4cc191e1f80dd3eb91b912c1240cb73` connect the declared bundles to `applyPickupToHero`. Link, Samus, Simon, Mega Man/Bass, Bill and Ryu gate Classic-only additions on `powerupMode === 'classic'`; Sophia retains its existing `classicUpgrades` compatibility gate.

| Character | Mushroom effect | Classic Fire Flower effect |
|---|---|---|
| Link | Blue Ring + source default Bomb | Red Ring, Magic Boomerang, Magic Sword, Bomb Bag (40), Quiver (40) |
| Mega Man | Charge Shot | configured special weapon |
| Bass | no Modern bonus; Charge Shot in Classic | configured special weapon |
| Samus | Long Beam; Classic also Missile | configured Ice/Wave Beam, Screw Attack, Missile Expansion (99) |
| Simon | Whip Level 2; Classic also Double | Whip Level 3 + Triple (replaces Double) |
| Bill | no Modern bonus; source default Machine Gun in Classic | source default Spread in Classic |
| Ryu | no Modern bonus; Classic Sword Extension | Classic Scroll; Ninjitsu capacity 200 |
| Sophia | Hyper; Classic also Hover | Crusher, Wall Climb, Ceiling Climb + configured missile |
| Mario / Luigi | no character-specific bonus | no character-specific bonus |

The Link and Bill preferences are now represented in `GameSettingsState` and the General Options menu. Defaults match `GameSettings.resetClassicSettings()`: Link Bomb, Bill Machine Gun first, and Bill Spread second. Bill's Mushroom path is normally unavailable (`Bill.as` sets `canGetMushroom = false`); the first-weapon preference remains available and is honored if a generic Mushroom is injected, but ordinary Bill gameplay uses the second preference on Fire Flower.

The implementation also gates Mega Man's charge shot on the Charge Shot upgrade, raises Bass Buster concurrency from three to four after Mushroom, and keeps Samus's Ice/Wave Beam source IDs mutually exclusive. Simon's Whip Level 2/3 updates the runtime tier; Double/Triple use the source replacement rule.

Classic damage loss is now integrated in `physics.ts`: `Previous State` removes the Fire Flower bundle when one is active, otherwise the Mushroom bundle; `Lose Everything` removes both; `Instant Death` bypasses the loss path. The source default after `resetClassicSettings()` is `Lose Everything` (the static field initializer is overwritten during default initialization). See [Classic weapon preferences and damage-loss runtime](classic-weapon-preferences-and-damage-loss-2026-12-25.md) for per-character loss details.

## Verification boundary

Regression tests cover the per-character Classic bundles, selected Mega Man/Bass weapons, Samus beam preference, Simon's Double-to-Triple replacement, Bill defaults, Bass's Buster cap and Modern/Classic separation. The first CI attempt exposed six compatibility regressions in the existing Bill default weapon and Sophia legacy Classic gate; the follow-up commit restored those behaviors. Final GitHub Actions run `51809490221` passed: 39 Vitest files, 1,051 tests passed and 5 skipped; TypeScript and production build passed; Playwright passed all 11 browser smoke tests. Original ActionScript remains read-only; no original game assets were committed.
