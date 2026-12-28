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

## L5. No death sound on Blaster Master and Zelda II (2026-12-27)
- **Observation:** with those skins Mario died in silence.
- **Cause:** their games have no death song (`MusicType.DIE` is `null`): Sophia and Link die with their own sound effect (`SFX_SOPHIA_DIE`, `SFX_LINK_DIE`). In the original the death song comes from the **character's** game, and the port was picking by stage.
- **Fix:** if the skin's game has no death song, the one of that skin's Mario sheet plays (`MARIO_DIE`: Mario 006 -> Super Mario World, Mario 009 -> SMB3 SNES).

## L6. Effect balance and master volume (2026-12-27)
- **Cause:** `sfxGain` scaled the effects down against a music volume no longer used, and `MASTER_VOLUME` was missing.
- **Fix:** effects at `(level - 45) / 100`, everything goes through a gain node at 0.75. Overall a bit quieter, with effects a bit more present than before.

## L7. The game over song was cut off (2026-12-27)
- **Observation:** the screen lasted 4.5 s and several songs are longer (Atari, SMB SNES, Super Mario World; on Zelda II and Mario Land 2 they loop).
- **Fix (the original's, `InformativeBlackScreen`):** "GAME OVER" for 4.5 s, then "CONTINUE? YES / NO" without touching the music (`core/continueScreen.ts`). Up/down switches, jump, Enter or pause confirms. **YES** goes back to the first level of the world (`changeToFirstWorldLevel`); **NO** goes to the title screen in the original and to 1-1 here until phase 6. The HUD keeps score and coins while choosing.
- **Cursor:** `MushroomSelectorMc` from the skin's interface sheet (`BmdInfo_Interface0NN`), 4 frames on the slow timer.

## L8. Score pop-ups: font and position (2026-12-27)
- **Observation:** at the flag the score did not have the original's look or position.
- **Cause:** the digits are on the interface sheet (`FontCharScoreMc`), which the port did not load (pop-ups were invisible until L7 loaded it). Once visible: digits 12 px apart and the text centred over the pole.
- **Fix:** as in `FontChar.calcPos`, each digit starts after the main color of the previous one, so the outlines overlap (`core/scoreFont.ts`); colors from the skin's interface palette. The flag text is anchored at its top left, right of the pole (`FlagPole`), and rises from the base to the flag's starting height. The other pop-ups stay fixed on screen, like `ScorePop` (it lives on the HUD).

## L9. A kicked shell stayed stuck to platforms (2026-12-27)
- **Observation:** in 1-2 the shell slid off a rising platform, stayed at its height and went up with it until it vanished.
- **Cause:** enemies and pickups remembered the platform (`standingOn`) and stayed glued to its surface without checking they were still over it.
- **Fix:** like the original (`AnimatedObject` clears `onPlatform` every frame), the reference is dropped each step and only the landing test, which needs horizontal overlap, restores it. An object is no longer carried into a tile either.
- **Review of the rest:** Mario already behaved. Fireballs went through platforms; now, like `MarioFireBall.hitGround`, they bounce on top and blow up against a side or from below. Tests: `tests/platformObjects.ts`.

## L10. Platforms had no side walls (2026-12-27)
- **Observation:** in the original, platforms have small vertical walls at their sides; in the port bodies went through them.
- **Cause:** the port treated them as one-way surfaces. In the original `Platform` is a `Ground` and `HitTester.groundHitTest` resolves them like any block.
- **Fix:** the sides stop Mario and turn enemies and pickups around (a horizontal platform also pushes), and the underside is a ceiling, with the original's corner rounding (9 px). Bowser ignores them, like `Bowser.as`. A body is never pushed into a tile.
- **Normal blocks (later):** the original applies the same rounding to every block; the port now does too (`Mario.roundCorner`): a head clipping the end of a row by less than 9 px is pushed aside and keeps rising without bumping. Tests: `tests/cornerRounding.ts`.
