# Progress report — 2026-12-06

## Sophia walls, hover audio and fuel HUD

Reviewed the new 30.65-second wall recording and confirmed a one-based Flash vs zero-based web frame indexing error in the Sophia hover meter: zero fuel now renders manifest frame 0, not frame 1. Added regressions.

The user's precise symmetric wall repros exposed an incorrect facing gate: after remapping, physical Up on a left wall and physical Down on a right wall are tangent movement, not movement into the wall. Removed that gate from held-facing updates and replaced the old misleading test with both repro combinations. No acceleration, friction, or collision constants changed.

The user has now confirmed in-game that the hover loop has no perceptible cuts after the overlap was lengthened from 80 ms to 160 ms. The user has also confirmed that the two side-wall facing cases now behave correctly. Both fixes are considered validated; do not modify them absent a regression. The recovered hover cue still comes from archive 1.2.03, and equivalence to 3.1.21 remains unproven. A further source-to-port review of movement, jump/hover, and projectile behavior did not yet establish another concrete mismatch. Details: `docs/sophia-video-debug-2026-12-06.md`.

## Validation

- Full Vitest suite: 389 passed across 9 files.
- TypeScript lint (`tsc --noEmit`): passed.
- Production build: passed; existing Vite warning remains for the 505.97 kB main JS chunk.
- `git diff --check`: passed.


### Sophia damage during wall transition

- Source comparison against `Sophia.takeDamageStart()` and `detachFromWall()` found that cancelling `ST_WALL_TRANS` must leave Sophia airborne: original detach sets `onGround` only when the prior state is `ST_CLIMB`.
- Corrected `cancelSophiaWallTransition()` to clear floor support and retain airborne state for both floor-origin and wall/ceiling-origin interrupted transfers. Regression coverage asserts `sophiaSupport='none'` and `onGround=false` after damage interrupts a transfer.
- See `docs/sophia-video-debug-2026-12-06.md` for the source-level reasoning.

### Sophia ammo HUD and enemy-drop presentation

- Corrected Sophia's HUD to read the currently selected missile reserve (`sophiaMissileAmmo` or `sophiaHomingMissileAmmo`) rather than the unused generic `ammo` field.
- Removed block-style upward emergence from enemy-dropped ammo pickups. Delayed reveal after Sophia's enemy-death effect is preserved.
- Added a regression asserting enemy drops have no emergence timer/offset; focused drop tests pass (11/11).
- Source audit confirms classic Fire Flower damage intentionally removes wall/ceiling-climb upgrades (`Sophia.classicLoseFireFlowerUpgrades()`); do not treat this as a regression without checking the active damage/powerup mode.
- Wall-jump-to-platform behavior remains under investigation; existing source/port paths align at takeoff, but a targeted in-game reproduction is still needed to isolate the reported anomaly.


### Sophia wall-platform landing and upgrade inventory HUD

- Fixed vertical-orientation Sophia landing on moving-platform tops: collision now uses the rotated HRect and the original `hRectMainWidth / 2` registration offset, records platform support, and stops vertical velocity. Regression added for the wall-jump landing case.
- Restored the original collected-upgrade HUD visualization using `Sophia.ICON_ORDER_ARR` and the extracted `SophiaIcon` frames. It displays only owned upgrades in original order; it is independent of selected weapon/ammo.
- Full validation: 391 tests passed, TypeScript check passed, production build passed (existing >500kB chunk warning).
