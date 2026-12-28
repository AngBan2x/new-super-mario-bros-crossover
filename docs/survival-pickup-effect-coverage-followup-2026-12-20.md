# Survival pickup-effect coverage audit — 2026-12-20 (follow-up)

## Scope and method

Compared the active upgrade tiers in `src/engine/survivalUpgradeCatalog.ts` with:
- canonical pickup string declarations in `src/com/smbc/data/PickupInfo.as`;
- the TypeScript pickup switch in `applyPickupToHero` (`src/engine/combat.ts`);
- character-specific effects applied by the generic Mushroom and Fire Flower branches.

A pickup is marked **direct** only when `applyPickupToHero` has an explicit case for that canonical upgrade ID and applies the corresponding character effect. **Bundle** means the ability is granted as part of a generic Mushroom/Fire Flower effect, not by an independently selectable upgrade pickup. **Missing** means neither path currently provides a verified equivalent effect.

## Active obtainable tier coverage

| Character | Upgrade | Coverage | Evidence / limitation |
|---|---|---|---|
| Mario | Fire Flower | Direct + bundle | `UPG_fireFlower` dispatches the canonical pickup; the generic Fire Flower path remains supported. |
| Luigi | Fire Flower | Direct + bundle | `UPG_fireFlower` dispatches the canonical pickup; the generic Fire Flower path remains supported. |
| Link | Magic Boomerang | Direct | UPG_magicBoomerang has an explicit Link pickup case; Fire Flower also grants the weapon. |
| Link | Bow | Direct + bundle | `UPG_bow` unlocks bow; Fire Flower also unlocks it. |
| Link | Red Ring | Direct | `UPG_redRing` records the upgrade and selects source palette column 3 (red tunic). |
| Link | Magic Sword | Direct | UPG_magicSword has an explicit Link pickup case; Fire Flower also grants the weapon. |
| Link | Bomb Bag | Direct | `UPG_bombBag` raises bomb capacity. |
| Link | Quiver | Direct | `UPG_quiver` raises arrow capacity. |
| Mega Man / Bass | Super Arm | Direct | `UPG_superArm` adds upgrade and unlocks Super Arm. |
| Mega Man / Bass | Metal Blade | Direct | `UPG_metalBlade` adds the canonical upgrade and unlocks Metal Blade. |
| Mega Man / Bass | Hard Knuckle | Direct | `UPG_hardKnuckle` adds the canonical upgrade and unlocks Hard Knuckle. |
| Mega Man / Bass | Pharaoh Shot | Direct + bundle | `UPG_pharaohShot` unlocks Pharaoh Shot; Fire Flower also grants it. |
| Mega Man / Bass | Charge Kick | Direct | `UPG_chargeKick` adds upgrade and unlocks Charge Kick. |
| Mega Man / Bass | Flame Blast | Direct | `UPG_flameBlast` adds the canonical upgrade and unlocks Flame Blast. |
| Mega Man / Bass | Magma Bazooka | Direct | `UPG_magmaBazooka` adds the canonical upgrade and unlocks Magma Bazooka. |
| Mega Man / Bass | Water Shield | Direct + bundle | `UPG_waterShield` unlocks Water Shield; Fire Flower also grants it. |
| Mega Man / Bass | Screw Crusher | Direct + bundle | `UPG_screwCrusher` unlocks Screw Crusher; Fire Flower also grants it. |
| Mega Man / Bass | Energy Balancer | Direct replacement | `UPG_energyBalancer` enables least-filled unlocked weapon energy refill for both characters. |
| Samus | Ice Beam | Direct + bundle | UPG_iceBeam applies the beam preference-aware effect; Fire Flower also grants a beam. |
| Samus | Wave Beam | Direct + bundle | UPG_waveBeam applies the beam preference-aware effect; Fire Flower also grants a beam. |
| Samus | Varia Suit | Direct | UPG_variaSuit records the Varia Suit upgrade for Samus. |
| Samus | Screw Attack | Direct + bundle | UPG_screwAttack records the upgrade; Fire Flower also grants Screw Attack. |
| Samus | Missile Capacity | Direct | `UPG_missileExpansion` raises missile capacity. |
| Simon | Whip Level 3 | Direct + bundle | `UPG_whipLevel3` applies the whip-level flag; Mushroom/Fire Flower bundles also grant it. |
| Simon | Dagger | Direct + starting upgrade | `UPG_dagger` unlocks Dagger; Simon also starts with it per `START_WITH_UPGRADES`. |
| Simon | Holy Water | Direct + bundle | `UPG_holyWater` unlocks holy_water; Fire Flower also grants it. |
| Simon | Stopwatch | Direct + bundle | `UPG_stopWatch` unlocks stopwatch; Fire Flower also grants it. |
| Simon | Cross | Direct + bundle | `UPG_cross` unlocks cross; Fire Flower also grants it. |
| Simon | Axe | Direct + bundle | `UPG_axe` unlocks axe; Fire Flower also grants it. |
| Simon | Double | Direct | `UPG_double` enables two concurrent subweapon projectiles. |
| Bill | Laser | Direct | `UPG_laser` adds the canonical upgrade and unlocks Laser Gun. |
| Bill | Flare | Direct | `UPG_flare` adds the canonical upgrade and unlocks Flare Gun. |
| Bill | Machine | Direct + bundle | `UPG_machine` unlocks Machine Gun; Mushroom also equips it. |
| Bill | Spread | Direct + bundle | `UPG_spread` unlocks Spread Gun; Fire Flower also equips it. |
| Ryu | Sword Extension | Direct | `UPG_swordExtension` enables the source sword-wave attack rectangles and visual layer. |
| Ryu | Shuriken | Direct + start | Source `START_WITH_UPGRADES`; the port starts with Shuriken and dispatches its canonical pickup ID. |
| Ryu | Art of Fire Wheel | Direct | `UPG_artOfFireWheel` unlocks Fire Wheel and applies source weapon priority. |
| Ryu | Windmill Shuriken | Direct | `UPG_windmillShuriken` unlocks Windmill Shuriken and applies source weapon priority. |
| Ryu | Fire Dragon Ball | Direct | `UPG_fireDragonBall` unlocks Fire Dragon Ball and applies source weapon priority. |
| Ryu | Jump Slash | Direct | `UPG_jumpSlash` enables the jump-slash melee alias and source weapon priority. |
| Ryu | Scroll | Direct | `UPG_scroll` raises Ninjitsu capacity to 200. |
| Sophia | Hover | Direct | `UPG_hover` adds Hover. |
| Sophia | Crusher | Direct | `UPG_crusher` adds Crusher. |
| Sophia | Wall Climb | Direct | `UPG_wallClimb` adds Wall Climb. |

## Consequences for Survival integration

1. Catalog presence alone is not sufficient to offer an upgrade.
2. Bundle-only effects cannot safely be presented as an independently selectable pickup without an explicit, tested effect mapping.
3. Missing effects must remain ineligible for revival strengthening until implemented.
4. At audit time, replacement upgrades needed separate effect validation. Subsequent work wired Energy Balancer, Simon Triple and Sophia Ceiling Climb; Bill Rapid 1/2 remain excluded because no independent selectable weapon effect is verified.
5. This audit does not change gameplay behavior. It defines the verified boundary for the next integration step.

## Catalog corrections made during this audit

- Corrected Link's Bomb Bag identifier to canonical `UPG_bombBag`.
- Removed Rush Coil from Mega Man's replacement map. Source declares it as starting/never-lose, while the replacement array contains only the nine obtainable weapons.
- Verified Bass has no starting upgrades and its replacement array contains the same nine weapon-to-Energy-Balancer pairs.

## Validation performed

- Catalog/progression targeted Vitest: 2 files, 11 tests passed.
- Full Vitest suite: 36 files, 902 tests passed.
- TypeScript lint (`bun run lint`): passed.
- Playwright Survival E2E: passed (1/1). Two initial attempts timed out while navigating to the app before the Vite page had loaded; after starting Vite separately and confirming an HTTP 200 response, the same E2E test passed. The temporary dev server was stopped afterward.
- `git diff --check`: run before commit.


## Runtime effect reconciliation — 2026-12-24

The table above was stale relative to the current applyPickupToHero switch and the direct-effect allowlist. Rechecking the actual dispatcher confirms these individual effects:

- Link: Magic Boomerang and Magic Sword have explicit character-matched pickup cases (in addition to Bow, Bomb Bag and Quiver).
- Samus: Ice Beam, Wave Beam, Varia Suit and Screw Attack have explicit character-matched cases; Missile Expansion is also supported.
- Mega Man/Bass, Ryu and Sophia remain limited to the direct entries in survivalUpgradeEffects.ts.

The direct-effect allowlist omitted Samus's already-implemented UPG_screwAttack. It is now included, and regression tests assert that it is accepted and recorded only for Samus. Simon's five weapon pickups, Whip Level 3, Double and Triple now have character-matched dispatcher effects; the source Dagger starting upgrade and Axe > Cross > Dagger > Holy Water > Stopwatch selection priority are preserved. Double/Triple now limit concurrent player projectiles to two/three, and Triple replaces Double. These effects are covered by pickup and combat regressions; revival strengthening remains gated.


## Simon direct pickup integration — 2026-12-24

- Implemented all five canonical Simon weapon pickup IDs (`UPG_dagger`, `UPG_holyWater`, `UPG_stopWatch`, `UPG_cross`, `UPG_axe`) as individual upgrades, unlocking their corresponding runtime subweapons.
- Restored the source `START_WITH_UPGRADES` Dagger default in hero initialization.
- Implemented Whip Level 3 and Double/Triple pickups. Triple replaces Double; concurrent player projectile limits are one, two or three according to the active upgrade.
- Preserved `Simon.setCurSubWeapon()` selection priority: Axe, Cross, Dagger, Holy Water, Stopwatch.
- Added canonical Survival obtained-ID recording only after the matching Simon effect dispatcher runs. The allowlist is not an enablement switch for the unfinished two-pick UI.
- Regression coverage: initial Dagger, each individual weapon pickup, selection priority, whip/double/triple effects, projectile caps and cross-character rejection.

- Implementation commit: `1f87c12ff5df124aa782eadf90fba160baf2feb8` (`feat: wire Simon direct Survival pickup effects`). Current cumulative CI run `51809490221` verifies the Simon and subsequent runtime changes: 39 Vitest files, 1,051 passed, 5 skipped, TypeScript/build passed, and 11 Playwright smoke tests passed.

## Verification follow-up — 2026-12-24

The first CI pass for the Simon integration ran 39 test files: 981 passed and 2 failed. Both failures were stale test assumptions exposed by restoring Simon's source Dagger default and one-projectile cap: the generic default-loadout assertion still expected Simon to have no subweapon, and the shared-ammo test attempted to fire Stopwatch while its prior Cross projectile was still active. Updated those assertions to match the source behavior. A fresh CI run is required before treating the implementation as verified.


## Mega Man/Bass individual weapon pickup integration — 2026-12-25

The original `MegaMan.as` and `Bass.as` declare the same nine obtainable weapon upgrades, in this order: Super Arm, Metal Blade, Hard Knuckle, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Water Shield and Screw Crusher. `MegaManBase.hitPickup()` delegates upgrade recording to `Character.hitPickup()` and then calls `updateWeaponsVec()`; that method adds owned weapons to the selectable vector but does not automatically select a newly acquired weapon. The port now implements the seven missing individual dispatcher cases (Metal Blade, Hard Knuckle, Pharaoh Shot, Flame Blast, Magma Bazooka, Water Shield and Screw Crusher) for both Mega Man and Bass. Each records the canonical source ID and unlocks the existing runtime weapon without changing the currently selected weapon. Existing Super Arm and Charge Kick behavior is retained.

- `UPG_energyBalancer` is not in either character's `OBTAINABLE_UPGRADES_ARR`; it is a replacement target in `REPLACEABLE_UPGRADES_ARR`. Its direct effect is now wired for both characters without treating it as an ordinary obtainable tier.
- Regression coverage checks every newly wired pickup for both characters, the nine obtainable weapon IDs plus the Energy Balancer replacement and unchanged weapon selection.
- Implementation commits: `f9dc0c24f9bb9a7981be53060cc24973b8e4f5cd` (weapon effects) and `5659daad4712480fc249be4bdefa26cc4f83be27` (Energy Balancer replacement).


## Bill individual weapon pickup integration — 2026-12-25

The source `Bill.as` declares four obtainable weapon upgrades: Laser, Flare, Machine and Spread. Its non-Classic `getBulletTypeFromUpgrades()` priority is Machine > Spread > Laser > Flare. The port now dispatches all four canonical pickup IDs for Bill, records each upgrade, unlocks the corresponding runtime weapon, and applies that same priority while preserving Machine Gun or Spread Gun when those are already active through the Mushroom/Fire Flower bundle. The replacement IDs Rapid 1 and Rapid 2 remain excluded: the source lists them as never-lose/replacement entries, but they are not in `OBTAINABLE_UPGRADES_ARR` and no independent weapon-selection effect has been verified.

- Regression coverage: each direct pickup, source priority, bundle weapon precedence, and exclusion of Rapid 1/2 from the direct allowlist.
- Implementation commit: `9687f229b3b5f6760624c6af0c7686a87c8ad4f5`.


## Ryu Sword Extension direct pickup — 2026-12-25

The source `Ryu.as` places Sword Extension in the first obtainable tier and handles its pickup by refreshing sword visibility. While the upgrade is active, the attack rectangles change from 48×13 (standing) / 48×15 (crouching) to 75×32 / 79×32, with source offsets of (16, −50) and (16, −38). The port now records `UPG_swordExtension`, adds the runtime `swordExtension` alias and applies those attack rectangles to Ryu's melee hit test. It does not alter subweapon selection or Ninjitsu capacity. The same source audit also corrected Ryu's starting loadout: `START_WITH_UPGRADES` contains Shuriken and `setCurSubWeapon()` selects it, so the port now starts with `UPG_shuriken` unlocked and selected.

- Regression coverage: canonical ID and alias, unchanged Shuriken selection/ammo maximum, baseline-versus-extended reach and crouching sword-wave dimensions.
- The existing renderer/assets visibility resolver already displays `swordWaveStg` and the extended sword frames when the `swordExtension` alias is active. Source `hitDistOver` handling still needs a separate collision audit; no claim of complete parity is made here.
- Implementation commit: `d955937bd273c78fca8a3009667ccccb6646f217`.
- Ryu starting-loadout correction commit: `e7683855e039b19f4b463dc2575a8b32fa529033`.


## Link Red Ring direct pickup and tunic palette — 2026-12-25

The source `Link.as` lists Red Ring in the first obtainable tier. Its pickup handler refreshes tunic color and sword type; `changeTunicColor()` gives Red Ring priority over Blue Ring, selecting source palette value 3 (red), then 2 (blue), otherwise 1 (green). `setSwordType()` does not use Red Ring to increase sword level; it uses Magic Sword and Mushroom. The port now records `UPG_redRing`, retains the runtime alias, and resolves the same palette-column priority in the renderer. Red Ring does not alter the selected subweapon or sword tier.

- Regression coverage: direct Survival allowlist/recording, unchanged weapon selection, and green/blue/red palette priority.
- Implementation commit: `93250143956843f10f0b17d49fff52a0a3e4d3fe`.


## Ryu full obtainable weapon pickup dispatch — 2026-12-25

The source `Ryu.as` has two obtainable tiers: Sword Extension, then Shuriken, Art of Fire Wheel, Windmill Shuriken, Fire Dragon Ball, Jump Slash and Scroll. Its `setCurSubWeapon()` priority is Fire Wheel > Fire Dragon Ball > Jump Slash > Shuriken > Windmill Shuriken. The port now dispatches the four weapon pickups beyond the original Fire Dragon Ball case, includes Jump Slash's runtime alias, and applies the same selection order. Shuriken is also part of the source start-with list and is initialized as Ryu's default weapon. Scroll raises Ninjitsu capacity from 99 to 200.

- Regression coverage: direct IDs, unlock state, source weapon priority, Jump Slash alias, default Shuriken and Scroll capacity.
- Implementation commit: `23940278fc865c4777eebc114c1208e365bb6940`.


## Mario/Luigi Fire Flower direct Survival pickup — 2026-12-25

The active Survival catalog has one obtainable upgrade for each character: `UPG_fireFlower`. The runtime already handled generic `fireFlower` pickups, but did not accept the canonical Survival upgrade ID. The port now routes `UPG_fireFlower` through that existing Fire Flower effect for Mario and Luigi, records both the canonical ID and runtime alias, equips/unlocks Fire Flower, and rejects the character-specific ID for unrelated characters.

- Regression coverage: both characters' direct pickup, canonical/alias state, power tier, weapon unlock and cross-character rejection.
- Implementation commit: `de8bda3a6d5c1cab82d00f4d33759d0884e7775b`.


## Link Blue Ring Mushroom bundle correction — 2026-12-25

The source `Link.as` declares `MUSHROOM_UPGRADES = [LINK_BLUE_RING]`; `LINK_MAGIC_SHIELD` is a separate shield upgrade and is not part of that bundle. The TypeScript Mushroom branch incorrectly granted the Magic Shield alias. It now grants canonical `UPG_blueRing` plus the runtime `blueRing` alias, which the Link palette resolver maps to source palette column 2. This is a generic Mushroom effect, not an independent Survival tier pickup.

- Regression coverage: Link Mushroom grants Blue Ring and does not grant Magic Shield.
- Implementation commit: `d8d116c8097f31514b3dcf51831eb80a5a344f84`.


## Ryu Classic power-up bundle runtime correction — 2026-12-25

The source Ryu.as declares classicGetMushroomUpgrades() as Sword Extension and classicGetFireFlowerUpgrades() as Scroll. Its Modern MUSHROOM_UPGRADES list is empty. The generic TypeScript Mushroom path had instead granted Jump Slash in every mode, while Classic Fire Flower incorrectly unlocked Fire Wheel and Windmill Shuriken. The port now grants Sword Extension only for Classic Mushroom, Scroll and the 200-unit Ninjitsu capacity for Classic Fire Flower, and leaves Modern Mushroom without a tier upgrade.

- Regression coverage: Classic Mushroom canonical/runtime IDs, exclusion of Jump Slash, Classic Fire Flower Scroll/capacity, unchanged Shuriken selection, no extra weapon unlocks, and Modern Mushroom exclusion.
- Source: src/com/smbc/characters/Ryu.as.
- Implementation commits: `46ba3833eceb12d7273c3cfbe12dbe0eb7bb6ead` and `684d8e71882d4f02e9ccad725a4f6dec4eaebcdc`.


## Full Classic Mushroom / Fire Flower bundle runtime — 2026-12-25

Commits `2a11713305e0cd5d7a2fdcf38bcf533be2818cad` and compatibility follow-up `180942f4a4cc191e1f80dd3eb91b912c1240cb73` connect the source-declared per-character bundles in `applyPickupToHero`:

- Link: Blue Ring + default Bomb on Mushroom; Red Ring, Magic Boomerang, Magic Sword, Bomb Bag and Quiver on Classic Fire Flower.
- Mega Man/Bass: Charge Shot on Classic Mushroom; the configured special weapon on Classic Fire Flower.
- Samus: Long Beam + Missile on Classic Mushroom; configured Ice/Wave Beam, Screw Attack and Missile Expansion on Classic Fire Flower.
- Simon: Whip Level 2 + Double on Classic Mushroom; Whip Level 3 + Triple on Classic Fire Flower. The second tier replaces Double; subweapon selection is not overwritten.
- Bill: source-default Machine Gun then Spread.
- Ryu: Sword Extension then Scroll (Ninjitsu capacity 200).
- Sophia: Hyper + Hover then Crusher, Wall Climb, Ceiling Climb and the configured missile.

Modern Mushroom grants remain source-specific; Classic-only bonuses are gated by `powerupMode`, not the legacy `classicUpgrades` display flag. Bill/Link weapon preference controls remain unported, so their exact source defaults are used. Regression tests cover the bundle effects and the Modern/Classic boundary. GitHub Actions run `51809490221` passed: 1,051 tests passed, 5 skipped, TypeScript, build and all 11 Playwright smoke tests.
