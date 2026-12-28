# Hero Reconstruction Carry Contract — 2026-12-20

## Finding

`GameCanvas.tsx` reconstructed heroes on area changes and same-campaign rebuilds using a hand-built `carryPlayer` projection. `createHeroEntity()` only restores character-specific state when `prev.type === charId`, but both projections omitted `type`. As a result, the constructor treated the prior hero as a different/unknown character and reset fields guarded by that identity check. The area-transition projection also omitted several character-specific ammunition/resource fields, and both projections omitted the Mega Man/Bass Classic Mode control preferences.

## Correction

- Added `getHeroReconstructionCarry()` in `engine/levels.ts` as the shared, explicit projection for rebuilding the same hero.
- The projection includes `type`, power/subweapon progression, weapon unlocks and energy, refill state, upgrades, character-specific ammunition/resources (including Link, Samus, Simon and Ryu), HP, and Mega Man/Bass control preferences.
- It intentionally excludes transient movement/combat state such as Charge Kick slide lifecycle and Super Arm carried-brick state.
- Both the same-campaign rebuild effect and the area-change callback now use this helper, removing duplicated projections that could drift apart.

## Regression coverage

- Mega Man and Bass preserve Attack/Special swap and Charge Kick secondary selection through reconstruction.
- Link bomb/arrow ammo, Samus missile ammo, Simon hearts and Ryu ninjitsu ammo survive reconstruction.
- Existing tests continue to verify that Charge Kick slide transients and the carried Super Arm brick do not transfer to a new hero.

## Verification boundary

This audit corrects the web port's hero-reconstruction data contract. It does not assert that every field should survive death/respawn; those semantics remain a separate source-parity question. Full Flash comparison remains pending. No release or deployment is authorized.
