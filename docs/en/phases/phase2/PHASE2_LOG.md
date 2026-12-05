# Phase 2: log of problems, causes and solutions

Chronological log (2D-2I) of what failed during Phase 2 testing, how it was diagnosed and how it was fixed. It serves to avoid repeating mistakes and to know what was ruled out. Each entry: **symptom**, **diagnosis**, **cause**, **solution**, **verification**, **files**. Constants and rules of the original cite their AS3 source (`src/`, files with CR line breaks: `tr '\r' '\n'`).

User observations: own videos and screenshots (Brave browser, Windows, screen scale ~1.25). My tests: Chromium + Playwright without GPU (does not reproduce everything; see "Lessons").

---

## P1. Mario blinks when walking/falling/crouching (skins 0, 1, 2, 4, 5, 8, 10, 12, 13, 15)
- **Symptom:** Mario disappears for some frames; on skin 6 he is only visible when big.
- **Diagnosis:** the user guessed "insufficient frames". Correct: frames that the skin does not draw were being requested (empty sheet in that region).
- **Cause:** the original decides per skin, with `frameIsEmpty`, how many frames it has: walk cycle of 3 frames if `walk-4_2` is empty (otherwise 4), fall frame only if `fallStart_2` has pixels, small crouch only if `crouch_1` has pixels (`MarioBase.setCurrentBmdSkin`). I always used 4 frames / fall / crouch.
- **Solution:** `MarioSprite.refresh()` computes `walkLen`, `hasFall`, `hasSmallCrouch` per skin; with `hasSmallCrouch=false` small Mario does not crouch (`Mario.canCrouchSmall`); without a fall frame it keeps the last ground frame (`heldFrame`/`leftByJump`).
- **Verification:** `tests/mario_states.ts`; visual review per skin.
- **Files:** `graphics/marioSprite.ts`, `graphics/atlas.ts` (`frameIsEmpty`), `entities/mario.ts`.

## P2. Feather on Mario (skins 2 and 14)
- **Symptom:** a feather/cape appears on Mario without having picked up anything.
- **Cause:** the frame has a 2nd layer (feather) that the original only draws with the fire flower.
- **Solution:** `atlas.sprite(clip, i, dropLayers)`; `MarioSprite.FEATHER_LAYER` is dropped except with `fire`.
- **Files:** `graphics/atlas.ts`, `graphics/marioSprite.ts`.

## P3. Misaligned flag
- **Symptom:** the flag hangs ~8-10 px (on screen) further right than it should.
- **Cause:** the original places the flag in `FlagPole.rcvFlag()`: `flag.x = nx - TILE` with `nx` = center of the pole's cell; I was drawing it over the cell.
- **Solution:** `levelView.ts`: flag at `x - TILE/2` relative to the cell.

## P4. Mario could not do a "crouch jump"
- **Solution:** in `entities/mario.ts` crouch jumping allowed (`want = down && (onGround || crouching)`), keeping the hitbox reduction; respects `canCrouchSmall` (P1). Tests in `tests/mario_states.ts`.

## P5. Skin and theme indices
- **Symptom:** skins 0-based but themes 1-based (confusion when reporting).
- **Decision/solution:** skins are shown and selected 0-based (like the `BmdInfo_*_NNN` files); themes 1-based like `ThemeGroup(theme, set)`. The debug HUD shows `skin N (Game)` and `theme NAME (theme,set)`. Skin 7 = **invisible** skin (no graphics): it is not an error.

## P6. Wrong colors from palette (`?` blocks, fixed sky-blue backgrounds, inverted bushes, etc.)
- **Symptom:** `?` blocks with the wrong palette in some themes; pipes, castle and cloud-ground with fixed sky-blue/green/red in dark themes; bushes with inverted or missing colors.
- **Cause:** the palette engine was missing: the sheets carry the colors of theme 1/set 1 and the game recolors at runtime.
- **Solution (2E):** `core/paletteSheet.ts` (format of the `BmdInfo_palette_NNN` sheet), `core/themes.ts` + `tools/extract_themes.py` (theme tables per skin/game/level, like `Themes.determineTheme`), `graphics/recolor.ts` (replacement by exact ARGB equality inside each item's rectangles, like `BitmapData.threshold("==")`). Detail in `PHASE2.md` (2E).
- **Pending:** `bg_*` backgrounds, character palettes (see "Phase 2 closed").

## P7. Missing tiles in some skins (themes > 9 of skin 3; "skin 7 without tiles")
- **Cause:** the `sheet2x:<sheet>` texture was created with the size of the first skin's sheet; when switching to a larger sheet it was cropped.
- **Solution:** `Atlas.scaleSource` recreates the texture if the size changes. (Skin 7 without tiles is actually the invisible skin, P5.)

## P8. The game runs too fast
- **Symptom:** speed well above the original's.
- **Diagnosis:** simulated vs. real time was measured with Playwright (`window.__smbc.sim`): 1.8x.
- **Cause:** Phaser with `fps.limit` hands an inflated `delta` to `update`; the fixed-step simulation accumulated too much.
- **Solution:** `PlayScene.update` computes `delta` with `performance.now()`. With the original: `Level.LOOP_TMR` loop of 1000/60, real `dt` capped at `DT_MAX=.045`, stage at 30 fps by default (`GameSettings.FRAME_RATE_LOCKED=30`).
- **Verification:** sim/real = 1.00 with frameskip ON and OFF. With frameskip OFF and no cap the simulation slows down on purpose (0.70x measured).
- **User options (kept):** selectable max FPS (<=60, keys `[` `]`), frameskip (F).

## P9. Animations (blocks, coins, flag, bushes, walking) too fast
- **Diagnosis:** the original uses `CustomTimer` (Flash Timer, real time) which only fires on player frame boundaries; at 30 fps the effective period is `ceil(delay/33.33)*33.33` ms.
- **Delays (`AnimationTimers`):** FAST 33.3, MIN_FAST 50, MODERATE 75, SLOW 100, VERY_SLOW 115, SLOWEST 130, SUPER_SLOWEST 280. Mario's walk according to |vx|: <=50 VERY_SLOW, <=100 SLOW, <=165 MODERATE, <=220 MIN_FAST, >220 FAST (skins 4 and 5: one step slower). Blocks/bricks/coins/flag: SLOWEST; bushes: SUPER_SLOWEST.
- **Held first frame:** `?`, coin and brick hold frame 1 for `animStartFrameDelay` extra ticks; it comes from the turquoise row ("frame delay") of the palette sheet: `GraphicsManager.getFrameDelay` -> `paletteSheet.frameDelay()`.
- **Solution:** `core/animTiming.ts` (`ANIM_FRAME_MS`, `timerPeriod`, `cycleFrame`, `tickAt`), `LevelView.update(timeMs)` by ticks, `marioSprite.walkFrameTime`. `ANIM_FRAME_MS` is a constant: if the 60 fps pace is wanted, just change it (open decision with the user).
- **Verification:** `tests/timing.ts`; the user confirmed that the `?` cycle is correct.

## P10. Cut-off HUD
- **Cause:** long text on one line. **Solution:** 12 px font + `wordWrap` (`useAdvancedWrap`) to the view width; in debug, skin, theme, x, camera and deaths are shown.

## P11. Blocks and bricks blink in most skins
- **Diagnosis:** the frame sequence was not cyclic: it included empty frames or frames of another animation.
- **Cause:** `Brick/ItemBlock/Coin` animate only `NUM_ANIM_FRAMES = 4` frames from the initial one and trim the empty ones at the end (`frameIsEmpty`); I was iterating up to the `end` label.
- **Solution:** `LevelView.animate` uses 4 trimmed frames; bushes and flag keep `<label>`..`<label>End`. Each frame is its own image that is shown/hidden (the texture of a live image is not changed).
- **Verification:** regular sequences per skin in Chromium (`0123...`).

## P12. Vertical bar to the left of Mario (1+ frames)  [fixed]
- **Symptom:** a thin column (Mario's colors, taller than his frame) appears to the left of Mario, especially when braking and turning; at any size and skin.
- **Ruled out:** padding/border of Mario's frame (114 frames of skin 0 with no pixels on the edges or stray columns); layer composites (none in Mario); texture swap of the live image (P11, the change of technique did not fix it). It was not reproduced in GPU-less Chromium (~2000 screenshots).
- **Cause:** the camera (`cameraX = x - 256`) and Mario (`m.x`) have decimals; with NEAREST sampling the quad edge falls between texels and the neighboring frame's column in the sheet is sampled.
- **Solution:** `cameras.main.scrollX = Math.round(...)` and Mario's position rounded (`Math.round` in `marioSprite.update`). Confirmed by the user. If it returns: extrude a 1 px border per frame in `sheet2x`.
- **Debug aids created:** key V (sprite frame and camera edge), key I (input screen) -> `RUNNING.md`.

## P13. Stray/blinking dots in bushes, pipes and clouds (skins 0, 3, 5, 6, 8, 10, 11, 12, 14, 15)
- **Symptom:** pixels with the original color inside shapes recolored to black; they blink with the animation. Unimplemented sprites/backgrounds were suspected.
- **Diagnosis:** they did not appear in Chromium with the same build; the user uses Brave. An altered `getImageData` was simulated (1 bit in ~1/150 pixels) and the previous build showed exactly the dots from the video.
- **Cause:** Brave alters ("farbling") pixels read from a canvas. The recoloring compares exact ARGB, so some pixels stopped matching and were left unrecolored. It also affected `frameIsEmpty`.
- **Solution:** `core/png.ts` decodes PNGs without a canvas (`DecompressionStream` + un-filtering); `PlayScene` also loads the PNGs as binaries (`bin:src:*`) and recolors over those pixels; `Atlas.raws`/`frameIsEmpty` use the exact data. Canvases only write.
- **Verification:** with the simulated alteration, new build clean and without it identical to the previous one (difference 0); `tests/png.ts` (5 PNG filters). Confirmed by the user.
- **Rule:** never read a canvas for logic (`getImageData`/`toDataURL`).

## P14. Respawns in odd places / "I appear inside blocks" (**not reproduced**)
- **User observation:** on dying he respawns in different places, sometimes inside blocks; once, on completing the level, he appeared in an empty spot.
- **Investigation:** 1-1 has a single `playerStart`; in automated tests (~400 jumps, ~10 deaths, and Mario falling at the end of the level at x~2836) he always respawns at the start with the camera at 0. There are no checkpoints (XML `LOCKED_CP` field, Phase 3), nor flag/pipes yet.
- **Instrumentation:** debug HUD with deaths and cause/position of the last one, and `[smbc] muerte #N` log in the console.
- **Status:** open; reopen if the user sees it again (ask for the debug HUD text at that moment).

---

## Lessons
1. **The user's browser matters:** Brave alters canvas; a GPU-less Chromium does not reproduce everything. For environment suspicions, simulate the difference (like the altered `getImageData`) instead of guessing.
2. **Do not read canvas pixels for logic.**
3. **Integer positions on screen:** camera and sprites at integer px.
4. **Do not change the texture of live images** if it can be avoided: one image per frame.
5. **Port the original's real timings** (Flash timers at 30 fps) and measure sim/real with `window.__smbc` instead of estimating.
6. **Instrument before guessing:** the debug HUD, the V/I keys and `window.__smbc` came out of non-reproducible problems.
7. **User reports:** videos with the debug HUD visible sped up all the diagnoses.
