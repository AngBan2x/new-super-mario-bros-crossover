# Brick break debris parity — 2026-12-06

## Original behavior

`Brick.breakBrick()` creates four `BrickPiece` projectiles. `BrickPiece.setDir()` places them at the four quarter points of the original block and sets:

- Top pieces: horizontal speed ±100px/s, vertical speed −600px/s.
- Bottom pieces: horizontal speed ±100px/s, vertical speed −300px/s.
- Gravity: 1600px/s².
- `destroyOffScreen = true`; pieces persist until they leave the level bounds.
- The source class does not rotate pieces; it advances their two-frame clip animation.

## Correction

The port previously spawned all four debris at the block center, used lower launch speeds, 980px/s² gravity, rotated each piece and removed them after 900ms. Updated positions and velocities to match `BrickPiece`, applied the original gravity, removed artificial rotation, and made debris lifetime end when it falls below the level rather than after a fixed short timeout. Also restored Sophia's `canGetAmmoFromBricks` drop path for empty Brick breaks, with the exact 6.25% chance (base 25% × Brick multiplier 0.25) and identical behavior for head-break and projectile-break paths.

## Regression coverage

A focused test asserts all four spawn coordinates and velocities, the 1600px/s² integration result, and the off-screen lifetime flag.

## Additional block-audit finding

`Brick.startBounce()` plays `SoundNames.SFX_GAME_HIT_CEILING` for both head and projectile-triggered block bounce. The port currently plays its synthesized `bump` cue. `SoundInfo.as` shows the original `GameHitCeilingSnd` embed as commented out, and neither the checked-in extracted SFX manifest nor the two user-provided offline archives contain that sound asset. No replacement waveform was fabricated; exact sound recovery remains open pending the original `SmbcSounds.swf` or source audio.

## Validation

- Focused physics collision suite: 205/205 passed.
- Full suite: 433/433 passed (9 test files).
- TypeScript lint (`npm run lint`): passed.
- Production build: passed; Vite retains the existing >500 kB main-chunk advisory.
- `git diff --check`: passed.
