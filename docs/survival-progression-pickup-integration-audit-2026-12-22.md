# Survival progression pickup integration audit — 2026-12-22

## Runtime ownership verified

- `collectPickups` in `src/engine/combat.ts` is the shared collection path for ordinary contact pickups and boomerang-captured pickups. Both call `applyPickupToHero(state, kind)`.
- `applyPickupToHero` is the authoritative gameplay effect dispatcher. Its local `addUpgrade` helper currently writes only to `HeroEntity.upgrades`; it does not update `SurvivalUpgradeProgress`.
- Block reveal is a separate earlier event: `resolveBlockPickupKind` may choose and mark a Sophia upgrade as viewed before the pickup is collected. That viewed state currently lives in `sophiaViewedUpgrades`.
- `damagePlayer` remains the single shared damage entry point, but it only applies the current power-tier/HP behavior and one Classic Sophia special case.

## Why a direct bridge is not yet correct

The existing progression catalog uses source pickup identifiers such as `UPG_redRing`, `UPG_magicBoomerang`, and `UPG_missileExpansion`. The live hero inventory often stores gameplay aliases instead (for example `magicShield`, `magicSword`, `missileExpansion`, `bomb`, or `iceBeam`). Some source pickups also grant multiple runtime effects, unlock weapons, alter ammo capacities, or are bundled into Mushroom/Fire Flower handling.

The current direct-effect allowlist in `survivalUpgradeEffects.ts` intentionally covers only a subset of catalog entries. Treating every catalog entry as an ordinary `addUpgrade` call would therefore claim acquisition for pickups whose runtime effects are not implemented, while deriving progression from `HeroEntity.upgrades` would lose the original source IDs and replacement semantics.

## Minimal safe next slice

Before wiring damage loss, add one explicit mapping at the pickup-effect boundary from each implemented source upgrade pickup to:
1. the source catalog upgrade ID recorded as obtained;
2. the runtime inventory/effect change already performed by `applyPickupToHero`.

Keep non-upgrade items and unimplemented/bundle-only catalog entries out of that mapping. Preserve viewed-on-reveal separately from obtained-on-collection. Then seed and carry the progression snapshot through hero reconstruction and only afterwards apply Modern damage responses.

## Verification and scope

This audit changes no runtime behavior. The latest branch CI run for `3319a9b907f4bb89ba85813f94fba5753cfd68a9` completed successfully. Gameplay parity remains unverified until the pickup mapping and damage integration are implemented and tested; manual comparison remains pending. No release or deployment is authorized.
