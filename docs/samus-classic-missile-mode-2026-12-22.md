# Samus Classic Missile Mode — 2026-12-22

## Source contract

`Samus.as` toggles `missileMode` from both `pressSpcBtn()` and `pressSelBtn()` while Classic Mode is active. Primary attack fires a missile instead of `SamusShot` while missile mode is selected and the missile upgrade is active. The source also changes suit palette on each toggle; that presentation behavior is not included in this change.

## Web runtime

- Added transient `samusMissileMode` state to the hero.
- In Classic Mode, Special toggles missile mode only when missiles are unlocked; Select toggles it as the source does.
- Select no longer cycles the modern subweapon list for Samus in Classic Mode.
- Primary attack launches the existing Samus missile projectile while missile mode is active and Samus is not in Morph Ball; otherwise the existing beam/bomb path remains unchanged.
- Missile ammo is charged through the existing shared subweapon firing path.
- Routed the shared `UPG_bomb` pickup to Samus's existing Morph Ball bomb upgrade as well as Link's bomb; the source uses the same pickup ID for both characters.

## Verification

Regression coverage checks both toggle inputs, missile projectile identity/ammo use, return to beam fire, and Morph Ball's bomb precedence. It also verifies the shared bomb pickup is dispatched to Samus. Palette-row recoloring, non-Classic missile input parity, and manual gameplay acceptance remain separate work.
