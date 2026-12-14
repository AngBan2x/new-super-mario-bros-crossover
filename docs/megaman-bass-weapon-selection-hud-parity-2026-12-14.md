# Mega Man / Bass weapon selection and HUD parity — 2026-12-14

## Original source contract

Reference source revision: `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`.

- `MegaManBase.WEAPON_VEC_DEF` defines the primary weapon order: Mega Buster, Super Arm, Metal Blade, Hard Knuckle, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Water Shield, Screw Crusher, Rush Coil.
- `MegaManBase.pressSelBtn()` calls `updateWeaponsVec(-1)` outside classic mode. Selection therefore moves backward through the unlocked weapon vector and wraps.
- `Bass.pressSelBtn()` inherits that selection behavior; Bass's own available upgrades omit Rush Coil and Rush Jet.
- `MegaManBase.updateDisplay()` updates the selected weapon icon and energy bar.
- `MegaManEnergyBar`: position (32,70), 29 frames including empty (28 filled segments), 4 energy units per bar segment. `update(value)` uses `int(value / 4)`; the bar is visible when primary or secondary weapon uses energy.
- `MegaManIcon` contains the original named weapon icon frames.
- `MegaManEnergyBar.checkYPos()` offsets the bar down by 8 px for Mega Man skins [1,4,7,9,11,17,21,22] and Bass skins [1,4,6,8,11,14].
- `TopScreenText.UpdAmmoIcon()` positions the weapon icon at x=10, y=70.

## Implemented

- Added a canonical selection helper based on `WEAPON_VEC_DEF`, filtering out weapons whose complete firing behavior is not implemented in the web port. The default Buster remains the `none` selection; supported weapons follow original relative order.
- Select cycles backward and wraps. Mega Man/Bass now fire the selected supported primary weapon with Attack; the default selection continues to use the Mega Buster/Bass Buster. Run is no longer treated as a generic secondary-weapon trigger for these two characters.
- Switching away from the Mega Buster clears its charge timer/loop.
- The selected weapon's independent energy pool is used for refill priority. Selecting a weapon also updates the primary-energy reference; the Fire Flower weapon assignment updates it as well.
- Rendered the original `MegaManIcon` weapon frame and `MegaManEnergyBar` frame from the extracted sprite manifest. Energy bar frame is `floor(energy / 4)`; its skin-specific vertical offset matches the original source lists.
- Carried weapon-energy pools, active refill timer/queue and primary-energy selection through both campaign-level construction and pipe-area reconstruction.
- Added deterministic selection/order, Bass exclusion, icon mapping and skin-offset tests.

## Deliberately not expanded

This change does not add Super Arm, Charge Kick, Magma Bazooka, Rush Jet, Rush Marine or other unsupported firing behavior. They are intentionally not offered by the selector until their original behavior is ported and tested. Energy Balancer pickup/acquisition and the original full-level freeze during energy refill also remain open.

## Verification

- Targeted tests: `bun run test -- src/__tests__/megaManWeapons.test.ts src/__tests__/megaManEnergy.test.ts` (11 passed).
- Full Vitest suite: `bun run test` (580 passed across 18 files).
- TypeScript/lint: `bun run lint` (passed).
- Production bundle: `bun run build` (passed; existing >500 kB chunk-size warning remains).
- Playwright smoke suite: `bun run test:e2e` (3 passed, including Mega Man launch + Select/Attack input; this is not a pixel-parity assertion).
- Manual in-browser comparison against the original Flash HUD and control flow has not yet been performed; no full 1:1 parity claim is made.
