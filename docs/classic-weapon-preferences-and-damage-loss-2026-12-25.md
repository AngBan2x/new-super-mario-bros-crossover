# Classic weapon preferences and damage-loss runtime — 2026-12-25

## Source contract

The read-only ActionScript sources establish the following:

- `GameSettings.resetClassicSettings()` initializes `classicDamageResponse` to `LoseEverything`, `linkWeapon` to `Bomb`, `billFirstWeapon` to `MachineGun`, and `billSecondWeapon` to `Spread`. Although the static field declaration initializes `classicDamageResponse` to `LoseCurrent`, the default-settings initialization calls `resetClassicSettings()` and overwrites it.
- `LinkWeapon.as` offers Bomb and Bow and Arrow. `Link.as` uses the selected preference for the Classic Mushroom weapon; its loss override removes Blue Ring only from the Mushroom group and Red Ring, Magic Boomerang and Magic Sword from the Fire Flower group.
- `BillWeapon.as` offers Flare, Laser, Machine Gun and Spread. `Bill.as` uses the first and second preferences for Mushroom and Fire Flower respectively, but sets `canGetMushroom = false`; normal damage is fatal before the nonfatal upgrade-loss branch.
- `Character.takeDamage()` kills immediately when the character cannot get a Mushroom, lacks the Mushroom power state, or Classic Damage Response is Instant Death. Otherwise it removes Fire Flower and its loss list first. It removes Mushroom and its loss list only for Lose Everything or when Fire Flower was not active.
- Character-specific loss lists follow the source getters: Link keeps its selected Bomb/Bow; Samus loses its configured Ice/Wave Beam and Screw Attack but not Missile Capacity; Simon inherits loss of Whip Level 2/Double and Whip Level 3/Triple; Mega Man/Bass inherit loss of Charge Shot and their configured Classic weapon; Ryu explicitly keeps Scroll; Sophia loses Hyper/Hover on Mushroom loss and Crusher/Wall Climb/Ceiling Climb on Fire Flower loss, but keeps its configured missile.

## Port implementation

Commits:

- `79441264b5d6ec4a9640043d1b191365e4c713dd` — adds typed Link/Bill preferences, default values, General Options controls, and preference-driven Classic pickup effects.
- `92cea7b7d317fe297a69734e60fb113b2274c396` — connects Classic damage loss to the real `damagePlayer` path and adds character-specific regression coverage.
- `938df109e27dd285af2ad12909dee1f7ddcf2b0b` — corrects the default response to the value assigned by `resetClassicSettings()`: Lose Everything.
- `b8d0d18b4aca5618e188792f4470d930f5705f13` — enforces the source Mushroom-state prerequisite for surviving Classic damage.
- `246b061456a790a6b9283582ee12bd5a8864d915` — extends regression coverage to Bill's first-weapon mapping, Ryu, Sophia, Mega Man Mushroom loss, and Bass's configured weapon loss.

Settings are part of `GameSettingsState` and use the existing settings persistence path. The General Options panel scrolls to keep the additional controls usable on short viewports.

At runtime, loss removes both canonical pickup IDs and their runtime aliases. It also synchronizes dependent state: Mario/Luigi's Fire Flower weapon is unequipped when lost; Mega Man/Bass lose the configured Classic weapon from the unlocked set and return to the base weapon selection; Simon's projectile count returns from Triple to Double or Single according to the remaining upgrade. Link's selected Bomb/Bow remains because the source loss override does not include it.

Modern damage behavior remains on its existing path. Classic-only handling applies the three source responses; Bill remains fatal in Classic because its source class cannot obtain Mushroom. The Bill first-weapon preference is preserved and mapped for the otherwise unreachable generic Mushroom pickup path.

## Regression coverage

- Settings defaults are checked against the values assigned by `resetClassicSettings()`.
- Link's selected Classic Mushroom weapon and Bill's selected Classic Fire Flower weapon are exercised through real pickup dispatch.
- Damage tests cover Link's Previous State and Lose Everything lists, Samus's selected beam/Screw Attack loss with Missile Capacity retained, Simon's Triple-to-Double downgrade, Mega Man's configured weapon removal, Instant Death, and Bill's fatal Classic damage rule.
- Existing Modern/Sophia damage behavior remains covered by the pre-existing physics regression suite.

## Verification

GitHub Actions run `51813361237` passed: all 39 Vitest files, 1,067 tests passed and 5 skipped; TypeScript check and production build passed; all 11 Playwright browser smoke tests passed.

Original ActionScript files remain read-only. No original game assets were added or modified.
