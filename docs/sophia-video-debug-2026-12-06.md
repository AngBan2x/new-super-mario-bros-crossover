# Sophia wall and hover follow-up — 2026-12-06

## User recording review

Reviewed `comportamiento sophia paredes.mp4` (30.65 s, 1280x720, 60 fps) and extracted its mono audio for signal inspection. The recording shows Sophia attached to vertical surfaces and subsequent movement away from those surfaces. The HUD discrepancy is reproducible from the renderer's frame-index contract.

## Confirmed HUD defect

`SophiaHoverBar.as` calls `gotoAndStop(hoverRemaining + 1)`, which is a one-based Flash frame number. The web renderer's `drawClipFrame()` numeric argument is a zero-based manifest index. `getSophiaHoverBarFrame()` was returning the Flash frame number directly, causing zero fuel to select manifest frame index 1 (the next frame), not index 0. It now returns the zero-based index while preserving the original one-based meaning. Regression tests cover 0, fractional values, intermediate units, and max fuel.

## Wall movement investigation

Compared `Sophia.as` `pressUpBtn`/`pressDwnBtn`/`pressLftBtn`/`pressRhtBtn` remapping with `mapSophiaDirectionalInput()` and the movement integrator. On both vertical walls, physical Up/Down become Sophia's tangential left/right controls; physical Left/Right become aim up/down. The code currently derives this remapping from `sophiaOrientation`. The facing update additionally blocked the local tangent direction whose sign happened to match the attached side (`left` on a left wall, `right` on a right wall). That gate was incorrect: after the physical controls are remapped, these local directions mean travel along the wall, not movement into it. The regression had encoded the same incorrect assumption.

The user supplied symmetric reproductions: on a left wall, physical Up plus Right aim must update facing; on a right wall, physical Down plus Left aim must update facing. Removed the side-wall gate from the held-tangent facing update and replaced the misleading regression with both exact input combinations. Movement acceleration, friction, and wall collision constraints are unchanged.

## Hover audio investigation

The original `LoopingSoundEffect` restarts its Sound on `soundComplete`; the web implementation uses one `AudioBufferSourceNode` with native looping and a preprocessed equal-power overlap. The recording's audio autocorrelation contains a strong repeated component around 1.24 s, close to the recovered 1.30 s cue after overlap preparation. Signal inspection alone cannot establish whether the perceived cut is an audible waveform seam or a state-driven stop/restart. The recovered cue still comes from the 1.2.03 archive; equivalence to 3.1.21 remains unproven. No arbitrary sound edit was made in this follow-up.

## In-game validation reported by the user

After commit `fd9766d`, the user confirmed that Sophia now faces correctly on both side-wall cases. The user also confirmed that the hover loop no longer has perceptible cuts after the overlap was increased to 160 ms. These two observations are now validated in the running game; do not reopen either change without a reproducible regression. The recovered hover cue still originates from archive 1.2.03, so its equivalence to later original releases remains unproven.

## Follow-up source audit

Continued comparing `Sophia.as`, `SophiaBullet.as`, and the TypeScript movement/combat paths. The reviewed movement, jump/hover timers, standard cannon, triple missiles, and homing-missile limits/trajectory constants have corresponding implementations in the port. This pass did not establish a new concrete mismatch, so no speculative behavior change was made. Further parity work should continue from targeted source-to-port comparisons and reproducible cases.

## Validation

- Focused tests after the HUD correction: 329 passed in 2 files.
- Focused wall and Sophia tests after the facing correction: 328 passed in 2 files.
- Full suite, TypeScript check, and production build: passed (389 tests across 9 files; build retains the existing large-chunk warning).


## Damage during a wall transition — source parity correction

The follow-up comparison found one concrete state mismatch. In `Sophia.as`, `wallTransStart()` places the character in `ST_WALL_TRANS`; `takeDamageStart()` then calls `detachFromWall()` for that state. The original detach routine sets `onGround = (cState == ST_CLIMB)`, so damage during an unfinished wall transfer must leave Sophia airborne (`onGround=false`, floor support cleared), even when the transfer began on the floor.

The port's `cancelSophiaWallTransition()` previously restored floor support and `onGround=true` when the transition's source orientation was floor, contradicting that source sequence. Cancellation now returns to floor orientation with no support and airborne state; cancellation from a wall/ceiling also explicitly detaches airborne. The damage regression now asserts both `sophiaSupport === 'none'` and `onGround === false`. Ordinary completed wall detachment remains unchanged.

## Enemy ammo drops and weapon HUD follow-up

The HUD was displaying the generic `player.ammo` field for Sophia even though her weapon logic consumes the independent `sophiaMissileAmmo` and `sophiaHomingMissileAmmo` reserves. The HUD now displays the reserve for the currently selected Sophia missile weapon (`MSL` or `HOM`) alongside HP; other characters retain their existing generic ammo display.

Enemy-generated Sophia ammo pickups were initialized with the same 0.36-second emergence timer and 32px lower start position used by block pickups. This caused the renderer to replay the block's bottom-to-top emergence animation after an enemy drop. Enemy drops now start at their actual spawn position without block emergence; the existing delayed reveal after Sophia's enemy-death effect remains unchanged.

## Wall-climb upgrade loss on damage — original behavior distinction

The original source explicitly lists `SOPHIA_WALL_CLIMB` and `SOPHIA_CEILING_CLIMB` in `Sophia.classicLoseFireFlowerUpgrades()`, while missile upgrades are in `NEVER_LOSE_UPGRADES`. Therefore, losing wall/ceiling climb after damage while using the classic Fire Flower upgrade path is consistent with the original game; it should not be “fixed” by preserving those upgrades globally. If the loss is happening outside that classic damage path, it needs a separate reproduction/settings check.

## Wall jump onto platforms — audit status

The source `Sophia.jump()` applies a horizontal impulse when attached to a vertical wall and clears `attachedToPlatform`/`onPlatform` when the jump starts. The port mirrors the wall-normal impulse and releases its platform support at takeoff. The landing code supports one-way moving-platform tops, but the current test coverage does not yet reproduce the reported wall-jump-to-platform anomaly. No speculative collision change was made; this needs a concrete sequence (wall side, platform type/position, input direction, and whether the anomaly occurs at takeoff, mid-flight, or landing).


## Wall-jump landing on platforms

The reported anomaly occurs at landing. The source `Sophia.groundBelow()` has a dedicated vertical-orientation branch: it snaps the chassis registration point to `platform.hTop - hRectMainWidth / 2` and stops vertical velocity. The port's side-wall collision branch previously handled only solid tile contacts and bypassed the moving-platform top-landing path used by floor-oriented characters. Added equivalent platform-top detection for a vertically oriented Sophia, preserving her wall orientation and recording the platform support. A regression covers the rotated HRect contact and expected 19px registration offset (the extracted main HRect width is 38px).

## Sophia collected-upgrade HUD

The original `TopScreenText.updateUpgIcons()` iterates `Sophia.ICON_ORDER_ARR` and creates icons only for entries in the obtained-upgrades dictionary. The port now draws the corresponding extracted `SophiaIcon` frames in that same order, filtered by `player.upgrades`: missile, homing missile, crusher, hover, wall climb, and ceiling climb. The inventory remains separate from current weapon selection and ammunition counts.

Validation for this follow-up: full suite 391/391, TypeScript check, and production build pass. The bundle-size warning remains (main JS chunk just over 500kB).
