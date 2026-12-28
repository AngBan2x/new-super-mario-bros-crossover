# Link Magic Boomerang and Magic Sword Survival Pickup Effects — 2026-12-22

Implemented two individually collectible Link upgrades whose runtime behavior already has corresponding port support:

- `UPG_magicBoomerang` records the canonical pickup and activates the existing magic-boomerang projectile profile even when Link's selected slot remains the ordinary boomerang.
- `UPG_magicSword` records the canonical pickup and activates the existing stronger Link melee damage path.
- Both are now eligible for direct Survival strengthening after their effects are applied.
- `UPG_redRing` remains excluded: the source also requires red tunic palette changes, sword-tier/damage changes and the airborne shooting-sword lifecycle, none of which is fully represented in the current runtime.

The original ActionScript behavior was checked in `src/com/smbc/characters/Link.as` (`updSubWeapons`, `setSwordType`, `checkAddShootingSword`, and `hitPickup`). Regression coverage verifies the allowlist and canonical recording. The runtime still does not claim full Link upgrade parity.
