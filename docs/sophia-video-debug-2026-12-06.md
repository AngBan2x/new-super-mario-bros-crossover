# Sophia wall and hover follow-up — 2026-12-06

## User recording review

Reviewed `comportamiento sophia paredes.mp4` (30.65 s, 1280x720, 60 fps) and extracted its mono audio for signal inspection. The recording shows Sophia attached to vertical surfaces and subsequent movement away from those surfaces. The HUD discrepancy is reproducible from the renderer's frame-index contract.

## Confirmed HUD defect

`SophiaHoverBar.as` calls `gotoAndStop(hoverRemaining + 1)`, which is a one-based Flash frame number. The web renderer's `drawClipFrame()` numeric argument is a zero-based manifest index. `getSophiaHoverBarFrame()` was returning the Flash frame number directly, causing zero fuel to select manifest frame index 1 (the next frame), not index 0. It now returns the zero-based index while preserving the original one-based meaning. Regression tests cover 0, fractional values, intermediate units, and max fuel.

## Wall movement investigation

Compared `Sophia.as` `pressUpBtn`/`pressDwnBtn`/`pressLftBtn`/`pressRhtBtn` remapping with `mapSophiaDirectionalInput()` and the movement integrator. On both vertical walls, physical Up/Down become Sophia's tangential left/right controls; physical Left/Right become aim up/down. The code currently derives this remapping from `sophiaOrientation`. The facing update additionally blocks the local direction toward the attached side, matching the existing regression `updates held facing while attached to a wall, but not into the wall itself`.

An attempted relaxation of this facing gate failed that existing regression and was reverted. No unsupported physics change is retained. The next wall investigation must capture the exact input direction and whether the reported reverse is chassis motion or only facing/orientation, then trace `vy` and `sophiaScaleX` through the wall attach/detach transition. Do not alter original acceleration/friction without that evidence.

## Hover audio investigation

The original `LoopingSoundEffect` restarts its Sound on `soundComplete`; the web implementation uses one `AudioBufferSourceNode` with native looping and a preprocessed equal-power overlap. The recording's audio autocorrelation contains a strong repeated component around 1.24 s, close to the recovered 1.30 s cue after overlap preparation. Signal inspection alone cannot establish whether the perceived cut is an audible waveform seam or a state-driven stop/restart. The recovered cue still comes from the 1.2.03 archive; equivalence to 3.1.21 remains unproven. No arbitrary sound edit was made in this follow-up.

## Validation

- Focused tests after the HUD correction: 329 passed in 2 files.
- Full suite/build/lint and browser listening test: pending.
