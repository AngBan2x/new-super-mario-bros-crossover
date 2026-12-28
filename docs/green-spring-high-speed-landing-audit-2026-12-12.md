# Green-spring high-speed landing audit ? 2026-12-12

## Evidence from the two user recordings

Both recordings show Simon in The Lost Levels 2-1 (area A), with the debug HUD enabled.

In the first recording, the HUD captures a descending state at approximately 26 s with `VY=2000`, `GROUND=false`, followed around 28 s by `Y=765.75`, `VY=820.9`, `GROUND=false`, and `dead=true`. The player has passed below the visible island/platform without a grounded state being recorded.

In the frame-stepped recording, the HUD shows the boosted launch at `VY=-4250` and the subsequent fall reaching the `2000` fall-speed cap. This confirms that the test exercises the high-speed vertical path rather than an ordinary jump.

The video evidence is consistent with a missed landing; the exact contact frame is not visible in the live recording, so the code path was inspected to establish the cause.

## Confirmed code defect

In `src/engine/physics.ts`, the normal downward tile collision path previously calculated only `footRow = floor(p.y / TILE_SIZE)` after integrating the complete vertical displacement. It tested solid tiles in that final row only. It did not inspect rows between `prevY` and the new `p.y`.

At `2000 px/s`, a 50 ms update moves the player 100 px, crossing more than six 16 px tile rows. A thin solid row between the previous and final positions could therefore be skipped. This is a tunneling defect in collision detection, not evidence that the spring impulse should be reduced.

## Correction

The downward tile solver now scans crossed foot rows from the previous Y row through the final Y row and resolves against the first solid row encountered. It retains the existing horizontal column overlap and existing ceiling-jump resolution. Moving-platform landing remains on its separate existing path.

A regression test uses Simon with `launchedFromGreenSpring=true`, `VY=2000`, a 50 ms update, and a single solid tile between the start and end positions. It asserts that Simon snaps to the tile top, stops vertically, and is grounded.

## Validation boundaries

Automated regression tests validate the tile-crossing defect. The user should repeat the same in-game spring test to verify the specific TLL 2-1 island/platform contact. No claim is made that all high-speed collisions against every platform/hazard type are now proven equivalent to the original game.
