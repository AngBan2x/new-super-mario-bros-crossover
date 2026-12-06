# Sophia missile-ammo pickup fix — 2026-12-06

## Missile-ammo pickup progression


The source `Sophia.hitPickup()` handles `HOMING_MISSILE_AMMO` and `MISSILE_AMMO` by adding the corresponding weapon upgrade, refreshing the selected subweapon, and increasing its reserve by 2 homing or 6 standard missiles. The port previously only incremented the reserve, so an ammo pickup could leave the weapon unavailable/unselected and the HUD would not show the newly acquired ammunition.

`REG_homingMissileAmmo` and `REG_missileAmmo` now unlock the corresponding Sophia weapon and select it before adding the ammo, respecting the existing 20/60 caps. Regression coverage verifies both independent reserves and weapon unlocks. The selected HUD count still intentionally displays only the currently selected missile family, matching the original subweapon HUD behavior.
