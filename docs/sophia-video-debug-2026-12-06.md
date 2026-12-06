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
