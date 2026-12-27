# Phase 5: problem log

## L1. The engine did not load in the browser (2026-12-25)
- **Symptom:** total silence, although the Node tests passed.
- **Cause:** the CSP of `web/index.html` (`script-src 'self'`) blocks compiling WebAssembly.
- **Fix:** added `'wasm-unsafe-eval'`, which allows WebAssembly but not JavaScript `eval`.
- **Verification:** in Chromium (dev and build) the output has signal while playing, goes silent on death and returns on respawn.

## L2. Feedback from testing 5B (2026-12-26)
- **Block bump on fireball kills:** the fireball always sounded when exploding. The original does it only on walls, ceilings and armored enemies (`MarioFireBall.attackObjNonPiercing`): `Fireball.hitEnemy(armored)`. With the star both the original and the port only play the kick (covered by a test).
- **Piranha plant killed by the hammer was silent:** its own `die` did not record `kickShell`.
- **Head against ground was silent:** `Character.groundAbove` sounds on any ground (`MarioBase` stays quiet while crouching).
- **Debug key G:** now sounds like picking up a mushroom.
- **Music at the axe:** it went silent as soon as the bridge started breaking. The level song now goes on until Mario takes the axe, then `SngBeatWorld` plays (`Character.getAxe`).
- **Music during game over:** `musicFor` silences it (`gameOver`).

## L3. Stage skins and character skins (2026-12-26)
- **Finding:** the original keeps separate lists of stage and character skins, numbered differently, and by default the music follows the character. The port's N key pairs stage `n` with Mario sheet `n` (hence SMW showing Toad).
- **Decision:** the music follows the stage, which is what the selector shows. Revisit once there is a character selection.

## L4. Blaster Master music by zone (2026-12-27)
- **Observation:** the Blaster Master skin played one song per world; in the original the music changes with the zone.
- **Cause:** `GameBlasterMaster` has two lists: by area type (`addToTypePlayList`) and by theme/level (`addToThemePlayList`, one song per world). `changeMusic` only uses the second one when the music game and the map game match (Blaster Master map and character). Playing Sophia on another map, the area type list is heard. Also checked in the released SWF bytecode.
- **Decision:** the Blaster Master skin uses the area type list (`BY_ZONE_ONLY` in `core/music.ts`). Other games are unchanged.
