# Link and Samus Survival pickup-effect gap — 2026-12-22

## Scope

Follow-up source audit for the next safe expansion of the Survival direct-pickup allowlist. This change is documentation-only; it does not enable incomplete upgrade effects.

## Verified Link source behavior

The original `Link.as` declares these tier-zero upgrades: `UPG_magicBoomerang`, `UPG_bow`, `UPG_redRing`, and `UPG_magicSword`.

- `UPG_magicBoomerang` changes the boomerang presentation/selection to the magic variant when active. The source checks `upgradeIsActive(LINK_MAGIC_BOOMERANG)` in `updSubWeapons()`.
- `UPG_redRing` changes tunic color, raises sword type/damage through `setSwordType()`, and permits the shooting-sword projectile in `checkAddShootingSword()`.
- `UPG_magicSword` changes sword type/damage through `setSwordType()`.
- `UPG_bow` is already represented by an explicit pickup effect that adds the runtime bow upgrade and unlocks the bow weapon.
- Tier one contains `UPG_bombBag` and `UPG_quiver`; their current effects update the respective ammo capacities.

The current TypeScript dispatcher has no direct cases for `UPG_magicBoomerang`, `UPG_redRing`, or `UPG_magicSword`. Existing `magicSword` inventory writes from Fire Flower are not evidence that standalone source pickups are fully implemented: the Link sword damage, tunic, and shooting-sword behavior must also be source-equivalent.

## Verified Samus source behavior

The original `Samus.as` declares tier-zero `UPG_iceBeam`, `UPG_waveBeam`, `UPG_variaSuit`, and `UPG_screwAttack`; tier one contains `UPG_missileExpansion`.

- `UPG_variaSuit` changes suit palette/appearance through `changeSuitColor()`.
- `UPG_screwAttack` activates the flip/screw-attack state, its attack behavior, and its source damage value.
- `UPG_iceBeam` and `UPG_waveBeam` are selectable classic weapons; the source's `classicWeapon` getter resolves the configured beam.
- `UPG_highJump` is a separate source upgrade that changes jump power, but it is not in the active obtainable tier declaration.
- `UPG_missileExpansion` is already represented by an explicit pickup effect that raises missile capacity.

The current TypeScript dispatcher has no direct cases for the four tier-zero Samus entries. Fire Flower's bundled aliases do not establish standalone pickup parity for their source IDs.

## Implementation gate

Do not add these IDs to `DIRECT_SURVIVAL_UPGRADE_EFFECTS` until the matching runtime behavior is implemented and tested. In particular, merely appending an alias to `HeroEntity.upgrades` would not implement Link's sword/boomerang behavior or Samus's beam, suit, and screw-attack behavior.

## Verification and scope

- Read-only source evidence: `src/com/smbc/characters/Link.as`, `src/com/smbc/characters/Samus.as`, and `src/com/smbc/data/PickupInfo.as`.
- Runtime evidence: `src/engine/combat.ts` and `src/engine/survivalUpgradeEffects.ts`.
- No gameplay behavior changed in this audit.
- CI 1077 completed successfully for commit `7d4c573dba18885044977004a1062f6f1e231040`.
- Manual parity acceptance remains pending; no release or deployment is authorized.
