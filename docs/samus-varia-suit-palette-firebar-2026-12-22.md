# Samus Varia Suit palette and FireBar — 2026-12-22

## Original source contract

- `Samus.as` selects Power Suit palette columns 1/2 and Varia Suit columns 3/4, with the second column in each pair used while missile mode is active.
- `changeSuitColor()` selects Varia Suit for the Varia pickup and, in Classic Mode, Fire Flower.
- `Samus.hitProj()` skips FireBar damage while `SAMUS_VARIA_SUIT` is active.

## Web runtime

- Added the `UPG_variaSuit` pickup dispatcher and direct Survival pickup registration.
- Samus now selects palette columns 1–4 from suit ownership and Classic missile mode. Classic Fire Flower uses the Varia palette, matching the source appearance condition.
- FireBars now advance by their configured angular speed and collide with the hero using the rendered FireBarChild 12px hitbox. Varia Suit suppresses only this FireBar damage; other damage sources remain unchanged.

## Verification

Regression tests cover Varia pickup ownership, FireBar rotation, Varia immunity, and normal Samus damage on contact. Palette columns are mapped from the source's `palCol` argument in `GraphicsManager.recolorItems()`; manual visual comparison remains pending.
