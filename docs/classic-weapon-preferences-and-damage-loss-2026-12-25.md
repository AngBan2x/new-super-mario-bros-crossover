# Classic weapon preferences and damage-loss runtime — 2026-12-25

## Source contract

The read-only ActionScript sources establish the following:

- `GameSettings.resetClassicSettings()` initializes `classicDamageResponse` to `LoseEverything`, `linkWeapon` to `Bomb`, `billFirstWeapon` to `MachineGun`, and `billSecondWeapon` to `Spread`. Although the static field declaration initializes `classicDamageResponse` to `LoseCurrent`, the default-settings initialization calls `resetClassicSettings()` and overwrites it.
- `LinkWeapon.as` offers Bomb and Bow and Arrow. `Link.as` uses the selected preference for the Classic Mushroom weapon; its loss override removes Blue Ring only from the Mushroom group and Red Ring, Magic Boomerang and Magic Sword from the Fire Flower group.
- `BillWeapon.as` offers Flare, Laser, Machine Gun and Spread. `Bill.as` uses the configured second weapon as primary and the first as secondary while Fire Flower is active. Although `canGetMushroom = false` prevents normal Mushroom acquisition, the first preference remains usable as Bill's secondary attack. Classic Select toggles which configured weapon is primary/secondary; it does not swap the physical buttons. Normal damage is fatal before the nonfatal upgrade-loss branch.
- `GameSettings.resetClassicSettings()` defaults Ryu to Shuriken / Windmill Shuriken and Simon to Axe / Cross. `RyuSpecialWeapon.as` and `SimonSpecialWeapon.as` define the corresponding five choices each.
- `Ryu.startAndDamageFcts(true)` grants the configured start weapon, then selects by source priority: Art of Fire Wheel, Fire Dragon Ball, Jump Slash, Shuriken, Windmill Shuriken. `Ryu.pressSelBtn()` uses the configured extra weapon only with Fire Flower; Jump Slash is an airborne action, and the ammo table charges 3 for Shuriken and 5 for each other Ryu special.
- `Simon.startAndDamageFcts(true)` grants the configured start weapon and selects by priority: Axe, Cross, Dagger, Holy Water, Stopwatch. `Simon.pressSelBtn()` uses the configured extra weapon only with Fire Flower; Stopwatch is a direct activation, while thrown weapons consume 1 heart except Cross, which consumes 2. Double/Triple controls the active projectile limit.
- `GameSettings.NextClassicWeapons()` advances the current character's Classic weapon preference when Fire Flower is active; for Ryu and Simon it advances the start preference, not the extra-weapon preference.
- `Ryu.pressAtkBtn()` and `Simon.pressAtkBtn()` intercept Up+Attack only when `GameSettings.classicSpecialInput` is enabled, then call the same special-weapon action as the Special button. With the option disabled, Up+Attack remains the normal sword/whip attack.
- `Link.pressSelBtn()` in Classic calls `setBombIfPossible()` or `shootArrowIfPossible()` from `GameSettings.linkWeapon`; it does not cycle the subweapon. The configured upgrade must be active, bomb count is capped at three, and first acquisition initializes three bombs or five arrows. `pressSpcBtn()` remains tied to Link's currently selected subweapon.
- `Character.takeDamage()` kills immediately when the character cannot get a Mushroom, lacks the Mushroom power state, or Classic Damage Response is Instant Death. Otherwise it removes Fire Flower and its loss list first. It removes Mushroom and its loss list only for Lose Everything or when Fire Flower was not active.
- Character-specific loss lists follow the source getters: Link keeps its selected Bomb/Bow; Samus loses its configured Ice/Wave Beam and Screw Attack but not Missile Capacity; Simon inherits loss of Whip Level 2/Double and Whip Level 3/Triple; Mega Man/Bass inherit loss of Charge Shot and their configured Classic weapon; Ryu explicitly keeps Scroll; Sophia loses Hyper/Hover on Mushroom loss and Crusher/Wall Climb/Ceiling Climb on Fire Flower loss, but keeps its configured missile.

## Port implementation

Commits:

- `79441264b5d6ec4a9640043d1b191365e4c713dd` — adds typed Link/Bill preferences, default values, General Options controls, and preference-driven Classic pickup effects.
- `92cea7b7d317fe297a69734e60fb113b2274c396` — connects Classic damage loss to the real `damagePlayer` path and adds character-specific regression coverage.
- `938df109e27dd285af2ad12909dee1f7ddcf2b0b` — corrects the default response to the value assigned by `resetClassicSettings()`: Lose Everything.
- `b8d0d18b4aca5618e188792f4470d930f5705f13` — enforces the source Mushroom-state prerequisite for surviving Classic damage.
- `246b061456a790a6b9283582ee12bd5a8864d915` — extends regression coverage to Bill's first-weapon mapping, Ryu, Sophia, Mega Man Mushroom loss, and Bass's configured weapon loss.
- `00744923d9b08ff41ab3d690db57733c5b099698` — adds persisted Ryu/Simon start and extra weapon preferences, General Options controls, source start-up grants/priority, and Select-button extra attacks.
- `ef2a447865ad6dc8277fab55731d29b0d6ef72a4` — adds Classic Ryu/Simon weapon regression tests.
- `7bdf252ce198ca3d99a0787c9097865c77fd02a5` — keeps Ryu's Select-triggered extra weapon behind its source ammo requirement and applies the throw animation lock only when the weapon can fire.
- `a77cc42dcd12276de11629f863316b8a97fa549e` — honors the Classic Special Input setting for Ryu and Simon and removes Simon's unconditional Up+Attack subweapon shortcut.
- `3d0844db980abb9d33af323337e3e1d91e370065` — adds regression coverage for enabled/disabled Up+Attack behavior.
- `230ebbca03c726a96f1b4bedacaa134454e6897c` — wires Bill's Classic primary/secondary attack preferences and Select swap.
- `dc5f779a3a99c2de47aaf253eed2ae30fe7ca198` — corrects Bill's swap to exchange weapon roles without remapping the physical Attack/Special buttons.
- `2ba18211a8e2cddb3b75b3a2382e76ce6a51b75a` — preserves Bill's existing Modern default shot path.
- `67b5606830a328107d1111665684867c6cf13f06` — isolates the Bill secondary-weapon regression from the shared projectile-cap state.
- `6088b41d29a4a79b98618125b51467857f08f9b2` — ports Link Classic Select to fire the configured Bomb/Bow, initializes the source ammo reserve, and enforces the three-bomb cap.
- `376b6c3f731c0029fa0448ec5d5f2099eed281df` — adds regression tests for Link's configured weapon, ammo initialization, and projectile cap.

Settings are part of `GameSettingsState` and use the existing settings persistence path. The General Options panel scrolls to keep the additional controls usable on short viewports.

At runtime, loss removes both canonical pickup IDs and their runtime aliases. It also synchronizes dependent state: Mario/Luigi's Fire Flower weapon is unequipped when lost; Mega Man/Bass lose the configured Classic weapon from the unlocked set and return to the base weapon selection; Simon's projectile count returns from Triple to Double or Single according to the remaining upgrade. Link's selected Bomb/Bow remains because the source loss override does not include it.

Modern damage behavior remains on its existing path. Classic-only handling applies the three source responses; Bill remains fatal in Classic because its source class cannot obtain Mushroom. Bill's first preference is wired as the secondary attack while Fire Flower is active, despite Bill's source restriction against Mushroom pickups; the second preference is the primary attack. Classic Select swaps those weapon roles, not the Attack/Special buttons, and the first Fire Flower pickup resets the swap state.

Ryu and Simon preferences are merged into the existing settings persistence path. Classic level construction grants each configured start upgrade and reconstructs the active subweapon using the original character priority lists; it does not silently replace source-owned starting upgrades. Select triggers the configured extra weapon only while Fire Flower is active, and generic Select cycling is disabled for these two characters in Classic. Ryu's extra Jump Slash uses the existing Ryu slash hitbox while airborne and consumes five Ninjitsu ammo unless Infinite Jump Slash is active. Simon's extra Stopwatch consumes five hearts and does not enter the throw animation; other extra weapons use the source heart costs and Double/Triple projectile cap.

Ryu's source `jumpSlashStart()` only activates in `ST_JUMP` with Jump Slash selected and five Ninjitsu ammo (unless Infinite Jump Slash is active). It starts the flip if needed, jumps to the `jumpSlashStart` timeline frame, and `checkFrame()` loops `jumpSlashStart` through `jumpSlashEnd` while airborne. Contact with an enemy or attackable ground calls `landAttack`; landing or attaching to a wall clears the active state. The port currently applies one 0.2-second melee hitbox at activation rather than maintaining the source's contact-driven loop and timeline pose, so Jump Slash still has a gameplay/animation parity gap. The source names a distinct `SFX_RYU_JUMP_SLASH`, but the checked extracted SFX manifest contains no Ryu sound exports; no substitute sound is fabricated.

The `classicSpecialInput` option now gates Up+Attack for Ryu and Simon exactly as the source does. When disabled, Simon performs the whip and Ryu performs the sword attack; when enabled, the same input activates their currently selected special weapon. The dedicated Special/Run button continues to work independently of this option.

Link's Classic Select action now reads the configured `linkWeapon` rather than cycling the unlocked list. It launches the selected Bomb or Bow even when another subweapon (for example, Magic Boomerang) is currently selected, provided the configured upgrade is owned and its reserve is available. Bombs are capped at three active projectiles. The first Classic Mushroom acquisition sets the source reserve to three bombs or five arrows; subsequent pickups do not reset an existing reserve.

Bill's Classic controls use the configured Fire Flower weapon as primary on Attack and the configured Mushroom weapon as secondary on Special. Select toggles the source `attacksAreSwapped` state: the configured weapons exchange primary/secondary roles, but the physical Attack/Special buttons do not move. The first Fire Flower pickup resets this state. Both attack buttons are blocked while climbing a vine, matching the source state guard.

## Regression coverage

- Settings defaults are checked against the values assigned by `resetClassicSettings()`.
- Link's selected Classic Mushroom weapon and Bill's selected Classic Fire Flower weapon are exercised through real pickup dispatch.
- Damage tests cover Link's Previous State and Lose Everything lists, Samus's selected beam/Screw Attack loss with Missile Capacity retained, Simon's Triple-to-Double downgrade, Mega Man's configured weapon removal, Instant Death, and Bill's fatal Classic damage rule.
- Existing Modern/Sophia damage behavior remains covered by the pre-existing physics regression suite.
- `classicRyuSimonWeapons.test.ts` covers all four defaults, configured start-up grants, source weapon priority, Ryu Windmill ammo cost, airborne Jump Slash cost, Simon Cross and Stopwatch extra attacks, and no Select cycling before Fire Flower.
- The same suite covers Ryu and Simon Up+Attack with Classic Special Input both enabled and disabled.
- The suite also covers Link Bomb/Bow Select dispatch independent of current subweapon, first-acquisition ammo values, no-fire before the upgrade, and the three-active-bomb limit.
- `classicBillControls.test.ts` covers first/second weapon dispatch, Select role toggling, first Fire Flower reset, and vine attack blocking. The secondary weapon test clears the prior Laser projectiles before testing Flare, preserving the source shared-projectile-cap behavior.

## Verification

GitHub Actions run `51818317222` passed: 41 Vitest files, 1,088 tests passed and 5 skipped; TypeScript check, production build, and all 11 Playwright browser smoke tests passed.

Original ActionScript files remain read-only. No original game assets were added or modified.
