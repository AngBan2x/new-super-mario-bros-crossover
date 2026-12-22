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

- Ice Beam and Wave Beam are mutually exclusive single upgrades (`SINGLE_UPGRADES_ARR`). The original classic pickup bundle uses `classicWeapon`, which resolves the configured beam. Porting them requires the actual beam-selection and projectile behavior, not merely adding strings to inventory.
- Varia Suit is restorable and changes the character's appearance/palette. `currentSkinAppearanceNum` and `changeSuitColor()` choose Power Suit versus Varia Suit palettes, including separate missile-mode palette rows.
- Screw Attack is restorable. `flipStart()` activates the attack only when the upgrade is active; `hitEnemy()` routes eligible hits through `landAttack()`, excluding Bowser, and `flipEnd()` terminates the attack/color replacement. Its state is tied to the flip lifecycle, not a permanent passive damage flag.
- `UPG_missileExpansion` already has an explicit runtime pickup effect that raises missile capacity.
- `UPG_highJump` changes jump power in `setJumpPwr()`, but is not in the active obtainable tier declaration shown in this source.

The TypeScript pickup dispatcher currently has no individual cases for the four tier-zero Samus IDs. They remain excluded from `DIRECT_SURVIVAL_UPGRADE_EFFECTS`.

## Implementation gates

1. Implement Ice/Wave Beam as mutually exclusive source upgrades, including the configured classic beam choice and the matching weapon behavior.
2. Implement Varia Suit appearance/palette state across normal and missile modes and character reconstruction.
3. Implement Screw Attack as a flip-scoped attack lifecycle with source hit eligibility and teardown.
4. Add deterministic tests for each behavior before adding the corresponding canonical source ID to the Survival allowlist.

Do not promote an upgrade merely because a pickup can append an alias to `HeroEntity.upgrades`.

## Verification

- Read-only source inspected: `src/com/smbc/characters/Link.as`, `src/com/smbc/characters/Samus.as`, and `src/com/smbc/data/PickupInfo.as`.
- Runtime inspected: `src/engine/combat.ts` and `src/engine/survivalUpgradeEffects.ts`.
- CI 1079 passed for Link's magic pickup wiring; CI 1080 passed for the follow-up test cleanup. Both runs include Vitest, type-check, build, and Playwright browser smoke tests.
- Manual in-browser parity acceptance remains pending. No release or deployment is authorized.
