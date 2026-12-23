# Link and Samus Survival pickup-effect gap — 2026-12-22

## Scope

Source-backed follow-up for the Survival direct-pickup allowlist. This record distinguishes implemented Link pickup wiring from the remaining gameplay-parity work, and defines the Samus implementation gates. It does not enable incomplete effects.

## Link — current implementation

The original `Link.as` declares tier-zero `UPG_magicBoomerang`, `UPG_bow`, `UPG_redRing`, and `UPG_magicSword`.

- `UPG_magicBoomerang` selects the magic boomerang path when active.
- `UPG_magicSword` changes the sword type/damage path.
- Both `UPG_magicBoomerang` and `UPG_magicSword` now have explicit pickup dispatcher cases that add their runtime aliases, and are included in the direct Survival allowlist.
- `UPG_bow`, `UPG_bombBag`, and `UPG_quiver` retain their explicit pickup effects and allowlist entries.
- `UPG_redRing` remains excluded. The source changes tunic color, sword type/damage, and shooting-sword projectile eligibility; a simple inventory alias would not reproduce those effects.

Implementation: `src/engine/combat.ts`, `src/engine/survivalUpgradeEffects.ts`, and `src/__tests__/survivalUpgradeEffects.test.ts`.

## Samus — verified source behavior and remaining work

The original `Samus.as` declares tier-zero `UPG_iceBeam`, `UPG_waveBeam`, `UPG_variaSuit`, and `UPG_screwAttack`; tier one contains `UPG_missileExpansion`.

- Ice Beam and Wave Beam are mutually exclusive single upgrades (`SINGLE_UPGRADES_ARR`). The existing primary-fire runtime already selects the Ice/Wave projectile behaviors; direct pickup dispatch now replaces the other beam alias and records the canonical source ID. The default full-power/Fire Flower path selects Wave Beam, matching `Samus.classicWeapon`'s source default. A user-selectable `GameSettings.samusWeapon` preference is still absent from the web settings model.
- Varia Suit is restorable and changes the character's appearance/palette. `currentSkinAppearanceNum` and `changeSuitColor()` choose Power Suit versus Varia Suit palettes, including separate missile-mode palette rows.
- Screw Attack is restorable. The web runtime already has an airborne spin hitbox; the pickup dispatcher now activates its `screwAttack` alias, and the hitbox excludes Bowser as the source does. The source's `flipStart()`/`flipEnd()` lifecycle also starts the screw-attack sound and palette replacement, so those presentation effects remain a parity gap.
- `UPG_missileExpansion` already has an explicit runtime pickup effect that raises missile capacity.
- `UPG_highJump` changes jump power in `setJumpPwr()`, but is not in the active obtainable tier declaration shown in this source.

The TypeScript pickup dispatcher now handles `UPG_iceBeam` and `UPG_waveBeam`, including source single-upgrade replacement; both are enabled in `DIRECT_SURVIVAL_UPGRADE_EFFECTS`. `UPG_screwAttack` now activates the existing airborne spin hitbox, with Bowser immunity, but remains excluded from Survival until source flip-lifecycle audio/palette behavior is reproduced. `UPG_variaSuit` remains excluded pending suit and missile-mode palette parity.

## Implementation gates

1. Add the missing selectable `GameSettings.samusWeapon` preference and wire it through settings persistence/UI; keep Wave Beam as the source default.
2. Implement Varia Suit appearance/palette state across normal and missile modes and character reconstruction.
3. Complete Screw Attack's flip-scoped sound/palette lifecycle and confirm hitbox timing against source animation events.
4. Add deterministic tests for each behavior before adding the corresponding canonical source ID to the Survival allowlist.

Do not promote an upgrade merely because a pickup can append an alias to `HeroEntity.upgrades`.

## Verification

- Read-only source inspected: `src/com/smbc/characters/Link.as`, `src/com/smbc/characters/Samus.as`, and `src/com/smbc/data/PickupInfo.as`.
- Runtime changed: `src/engine/combat.ts`; regression coverage added in `src/__tests__/physicsCollision.test.ts`. The test verifies Screw Attack pickup activation, its airborne hitbox, and Bowser immunity. The effect remains deliberately outside the Survival allowlist pending source presentation parity. CI for this commit is pending.
- Manual in-browser parity acceptance remains pending. No release or deployment is authorized.


## Follow-up implementation — 2026-12-23

- Added the persisted `GameSettings.samusWeapon` equivalent to web settings, defaulting to Wave Beam; General Options can select Ice/Wave Beam, and Classic Mode Fire Flower uses the selected preference.
- Added the source 60px Samus flip lifecycle, interruption handling, Star Power precedence, row-4 `paletteScrewAttack` flash mapping/cycle, and source `int.MAX_VALUE / 4` damage with Bowser exclusion.
- Varia Suit/FireBar runtime and its direct Survival allowlist entry are now implemented.
- Screw Attack remains excluded from direct Survival rewards because the supplied archives contain no verified `SamusScrewAttackSnd` resource. The original shared flash-counter phase can also differ at the start of a flip; manual in-browser comparison remains pending.
