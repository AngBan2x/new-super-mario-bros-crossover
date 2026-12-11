# Phase 2: Graphics (subphases and tasks)

## Findings that support the plan
- For each object type the SWF stores a `MovieClipInfo_*Mc` clip with **frame labels** (e.g. `GroundThemeMc`: 106, `MarioMc`: 83, `SceneryMc`: 98, `SimpleGroundMc`: 20).
- Each label carries a placement whose translation is the **(negative) position of the graphic within the sheet**, and a mask (`SkinMask`) whose scale is the **crop size**. E.g.: `groundBlock` = 32x32 crop at (2, 184) of the theme sheet.
- The clips also include **per-frame collision boxes** (`HRect`, `SecondaryHRect`, `ARect`).
- The sheets are already at 2x (32 px tiles, 2 px spacing).
- Themes, palettes and skins are resolved at runtime (`BmdInfo`, `Palette`, `PaletteSheet`); palette rows are marked with colored pixels in the sheets (`Info Files/Palette Key.txt`).
- Sheet names follow `BmdInfo_theme_NNN`, `BackgroundInfo_bg_www_xx_yy_zz` (skin, theme, set, layer; see `Info Files/bgNamingConventions.txt`).
- The choice of label for the ground depends on the neighbors (`groundNormalTopMid`, `MidLft`, `BotRht`, `Cor*` corners...). That logic lives in `ground/SimpleGround.as`.

## Subphase 2A: Atlas and real tiles in 1-1
**Goal:** 1-1 with real graphics (default palette) and a base reusable by all the other phases.
- [x] 2A.1 Clip parser (`DefineSprite`, `FrameLabel`, `PlaceObject2/3` with matrix and Flash display list). **Done differently from planned:** it lives in its own script, `tools/extract_atlas.py` (reuses `load_swf`/`tags` from `extract_swf.py`), not inside `extract_swf.py`.
- [x] 2A.2 `atlas.json` per clip and label. **Actual format:** per frame `layers[{srcX, srcY, w, h, offX, offY}]` and `boxes[{kind, x, y, w, h}]` (kind = HRect/SecondaryHRect/ARect); the "anchor" is `offX/offY` per layer, not an `anchorX/anchorY` pair.
- [x] 2A.3 Sheet of each clip: `SHEETS` table in `graphics/atlas.ts` (ids of the SWF "containers" -> theme, map, Mario, enemies...), plus the per-theme shift (`themeShift`).
- [x] 2A.4 Atlas loader (`graphics/atlas.ts`): 1x sheets scaled to 2x into canvas textures (`sheet2x:<sheet>`), frames cropped by region; `sprite(clip, index, layersToDrop)`.
- [x] 2A.5 Ground label choice by neighbors (`SimpleGround.as`) -> `graphics/groundLabels.ts`, with tests in `tests/graphics.ts`.
- [x] 2A.6 1-1 tile rendering: ground, blocks, bricks, item blocks, pipes, bill blasters, coins (`graphics/levelView.ts`).
- [x] 2A.7 Scenery rendering: clouds, hills, bushes, flag, castle (any `SceneryMc` label). Some decorations only exist in theme 1 or are `bg_*` backgrounds (see 2C.4, deferred).
- [x] 2A.8 Theme of each level and skin: done in subphase 2E (`tools/extract_themes.py`, `core/themes.ts`) instead of a manual table.
- [x] 2A.9 Tests: ground and pipes of **all** levels resolve to a frame (`tests/graphics.ts`); visual screenshots with Chromium during development.
**Acceptance criterion:** 1-1 looks like it has real tiles, no color rectangles, and `npm test` validates that no label is missing.

## Subphase 2B: Mario (sprites, animation and hitboxes)
**Goal:** Mario with appearance and collision faithful to the original.
- [x] 2B.1 `MarioMc` in the atlas, with `HRect` per frame and `_1` small / `_2` big appearances.
- [x] 2B.2 Hitbox: 26x30 small and crouching, 26x56 big (`DEFAULT_HITBOXES`, taken from the `HRect` of `stand_1`/`stand_2`/`crouch_2`), instead of the approximate 24x32.
- [x] 2B.3 Animation state machine: stand, walk (3 or 4 frames depending on the skin, period depending on |vx|), skid, jump, fall, crouch (2D, 2F, `marioSprite.ts`).
- [~] 2B.4 Oriented sprite (`facing`, images per orientation) and anchoring at the feet: done. **Render interpolation between simulation steps: not implemented** (the last step is drawn; noticeable with low fps caps). Deferred to Phase 8 (modernization).
- [x] 2B.5 Small/big transitions (grow 13 frames, damage 18 frames, invulnerability 1.25 s) and death (frozen 250 ms, impulse, fall, respawn at 3 s).
- [x] 2B.6 Tests: hitboxes per state, transitions, crouch/crouch jump, death and number of grow/damage frames (`tests/mario_states.ts`); the Phase 1 physics tests still pass.
**Acceptance criterion:** Mario looks and animates like the original; physics and existing tests do not change.

## Subphase 2C: Palettes, themes, skins and backgrounds
**Goal:** correct colors per world and skin, and layered backgrounds.
- [x] 2C.1 Document and port the format (`core/paletteSheet.ts`, 2E) of palette rows (`Palette Key`: base, new, extended, flash, frame delay).
- [x] 2C.2 Palette replacement engine (texture pre-render) for theme and map sheets. Character/enemy palettes: deferred (2C.6, Phase 4). No cache per (skin,group): it is recomputed when changing theme/skin (acceptable for now; optimize if it bothers).
- [x] 2C.3 Theme and set per level and skin: tables extracted from the AS3 (`tools/extract_themes.py` -> `web/src/data/themeTables.json`), lookup like `Themes.determineTheme`. Theme change between areas: pending (Phase 3, once there are pipes).
- [~] 2C.4 `bg_*` / `fg_*` backgrounds in layers with parallax according to the naming convention. **Deferred to Phase 3** (when there are areas and per-area theme change); the sky is still a provisional color by group name.
- [x] 2C.5 Skins (`BmdInfo` sheets): hot selection with N (debug), on-demand loading. The Enemy sheet will be used in Phase 4.
- [~] 2C.6 Palette effects: star blinking, flash on power pickup and character/enemy palettes. **Deferred to Phase 4** (pickups/enemies); it needs the entities that use them.
- [x] 2C.7 Tests: theme/set tables (`tests/palette.ts`), PNG decoder (`tests/png.ts`), timings (`tests/timing.ts`) and the user's visual review skin by skin and theme by theme (videos 2G-2I).
**Acceptance criterion:** any level of `Smb.xml` shows the correct theme; Mario's skins change without reloading.

## Order and dependencies
2A -> 2B -> 2C. 2B depends on 2A's atlas loader. 2C can overlap with 2B once 2A has fixed the sheet path. Phases 3 (objects) and 4 (enemies) reuse 2A's atlas: they can start after 2A if reordering is needed.

## Risks
- Some labels depend on several layers/masks (multiple `SkinMask` in a single frame): validate with screenshots.
- The palette format is the biggest unknown; 2C includes an initial task of documenting it before implementing.
- Assets are not redistributed: visual tests must use the local assets and be skipped if they are missing.

## Status at the close of Phase 2
**PHASE 2 CLOSED (2026-12-01)**, with the deferred items below. The detailed history of problems, causes and solutions is in [`PHASE2_LOG.md`](PHASE2_LOG.md); sections 2D-2I of this file are the original journal (some hypotheses there were superseded: what is current is `PHASE2_LOG.md`).

Deferred (with destination):
- `bg_*`/`fg_*` backgrounds and per-area theme -> Phase 3.
- Mario palettes (fire/star), enemies and palette effects -> Phase 4 (and Phase 7 for characters).
- Odd respawns (P14), not reproduced -> reviewed with the debug HUD if it happens again.
- Checkpoints, flag, pipes -> Phase 3.

- 2A and 2B complete (atlas, real sprites, hitboxes 26x30 / 26x56, grow 13 frames, damage 18 frames, invulnerability, death, state tests).
- 2F: speed fixed, animations with the original's timings and HUD adjusted (see below).
- 2C: skins, themes and palette engine for theme and map sheets (see 2E); deferred `bg_*` backgrounds (2C.4), character palettes and palette effects (2C.6).
- Findings: levels come with difficulty variants (filtered, normal by default); the PNG sheets are at 1x and the atlas at 2x (scaled on load); some decorations (clouds, hills) only exist in the theme 1 block, so they disappear when cycling themes until per-level tables exist.

## Corrections after the first test (2D)
- Per-skin rules ported from `MarioBase.setCurrentBmdSkin`: walk cycle of 3 or 4 frames (depending on `walk-4_2` being empty), `hasFallFrame` (depending on `fallStart_2`), `hasSmallCrouchFrame` (depending on `crouch_1`). An empty frame in the sheet no longer leaves Mario invisible.
- Feather (`featherStg`, 2nd layer of the big frames): only with the fire flower (`Mario.fire`, activated in Phase 3).
- Crouch jump: the posture is kept in the air while down is still pressed. Small Mario only crouches if the skin has `crouch_1`.
- Flag: `flag.x = nx - TILE` with `nx = cell + TILE/2` (FlagPole.rcvFlag) => shifted 16 px to the left.
- Numbering: skins and themes are shown starting from 0 (the internal theme index is still 1..16 like `GraphicsManager`).
- Debug: `?debug&col=N` places Mario at column N.
- Pending (2C, see above): palette engine (sky-blue/green/red backgrounds in pipes, castle and cloud-ground, `?` block palette), per-level theme/set tables (bushes, clouds, castle), real `?` block animation.

## Subphase 2E: palette engine and theme tables (done)
Findings (AS3 source):
- `ThemeGroup(theme, set)`: `theme` = block (1..16) of the theme sheet **and** column of the palette sheet; `set` = row of the palette sheet. Each skin's game has its own table (`Game*.as`, `setUpLevelThemes`); lookup key: full id (`1-1a`), world+type (`1normal`), type (`normal`), first in the active map pack and then in the general one. SMB: underground = theme 1 set 6 (the same theme block recolored, not a different block).
- Palette sheet `BmdInfo_palette_NNN` (per skin): per theme column, 3 types (map/enemies/interface) of 21 px; row y = item number + 100*set. First color of a row = indicator (Palette Key). It is only recolored if the output row starts with yellow or red.
- Items < 40 belong to the theme sheet (input = set 0 of the theme, output = the group's set); items >= 40 to the map sheet (input = set 0 theme 0). Rectangles per item: `GraphicsManager.MAP_INFO_ARR` -> `web/src/data/mapItems.json`.
- Replacement = `BitmapData.threshold("==")` over the full ARGB, item by item, only inside its rectangles. A missing output color is treated as 0 (transparent), same as `uint(undefined)`.
- Own bug fixed: a sheet's 2x texture was created with the size of the first skin; when switching to a sheet of another size it was cropped (explained missing tiles, e.g. skin 7). It is now recreated when the size changes.
Implementation: `core/paletteSheet.ts`, `core/themes.ts`, `graphics/recolor.ts`, `PlayScene.useSkin/applyGroup`. Tests: `tests/palette.ts`.
Behavior: when changing skin (N) the theme that game assigns to the level is chosen; T cycles through all the theme groups of the skin's game (the HUD shows game, name and (theme,set)).
Pending (see "Status at the close of Phase 2"): `bg_*` backgrounds (the sky is still a provisional color according to the group name; hills/clouds that in some skins are backgrounds do not appear), Mario palettes (fire/star) and per-area theme when changing area (Phase 3). The real `?` block animation cycle was done in 2F/2G.

## Second test round (2F): speed, animations and HUD
**Speed.** Cause: with `fps.limit`, Phaser's `delta` arrives inflated (measured: the simulation ran up to 1.8x real time). Now `PlayScene.update` measures time with `performance.now()`. Verified in Chromium: sim/real = 1.00 with frameskip ON and OFF (with frameskip OFF and no rAF cap it drops to 0.70 on purpose: the game slows down).

**Animation cycles (original).** They use `CustomTimer` (Flash Timer, real ms) which only fires on player frame boundaries; the original runs at 30 fps (`FRAME_RATE_LOCKED = 30`, 60 unlocked), so the effective period is `ceil(delay / 33.33) * 33.33` (except delays that are an exact multiple of 2+ frames, e.g. 100 ms -> 4 frames; see PHASE4_LOG L3) (`core/animTiming.ts`, constant `ANIM_FRAME_MS`; if the 60 fps behavior is preferred, just change it).
| Timer | Delay (ms) | Effective period | Use |
|---|---|---|---|
| FAST | 33.3 | 33 | walking >220 px/s |
| MIN_FAST | 50 | 67 | walking 165-220 |
| MODERATE | 75 | 100 | walking 100-165 |
| SLOW | 100 | 100 | walking 50-100 |
| VERY_SLOW | 115 | 133 | walking <=50 |
| SLOWEST | 130 | 133 | ? blocks, bricks, coins, flag |
| SUPER_SLOWEST | 280 | 300 | bushes |
Skins 4 and 5 use a slower walk scale (one step per range). The first frame of `?`, coin and brick is held N extra ticks, where N comes from the turquoise row (frame delay) of the skin's palette sheet (`frameDelay`). Before, everything ran at ~60 fps. Tests: `tests/timing.ts`.

**HUD.** 12 px font with line wrapping (`wordWrap`), fits in 512 px; skin and theme were added in debug mode.

**Respawn.** In 1-1 there is only one `playerStart`; in automated tests (400 jumps, ~10 deaths) Mario always respawns at the start with the camera at 0. The report of respawns in other places **could not be reproduced**: the death counter/cause was added to the debug HUD to capture it. There are no checkpoints or flag/pipes yet (Phase 3); upon passing the end of the level Mario falls at x~2836 and dies.

**Vertical bar to the left of Mario.** (Superseded: fixed in 2H, see `PHASE2_LOG.md` P12.) State at the time: unresolved. It does not appear in ~2000 screenshots (1x and 1.25x, small/big Mario); Mario's frames have no pixels on the edges or stray columns (114 MarioMc frames of skin 0). In the user's screenshot the bar is ~34 px to the left of Mario (matching the left edge of the sprite frame, which is 68 px). Key V (debug) draws the frame to help locate it.

## Third test round (2G)
- **Blinking of blocks/bricks/coins (cause found).** The original animates only `NUM_ANIM_FRAMES = 4` frames from the initial one and trims the empty ones at the end (`frameIsEmpty`, in `Brick/ItemBlock/Coin.changeMapSkinHandler`). I was iterating up to the `end` label, including empty frames or frames of another animation. Now `LevelView.animate` uses 4 trimmed frames. Bushes and flag still use their `<label>`..`<label>End` labels. Verified in Chromium: the frame sequence of skins 0-4 is cyclic and regular.
- **Change of drawing technique (hypothesis for the bar).** The texture of a live image is no longer changed (`setTexture`): each animation frame and each (frame, orientation) of Mario has its own image that is shown/hidden. The vertical bar (a 1 px column with Mario's colors, ~150 px tall, seen in the video to the left of Mario when braking and turning) looks like stale UVs when changing frames in WebGL; it is not reproduced in the GPU-less Chromium of the tests, so it **remains to be confirmed on the user's machine**.
- **Skin 7**: it is the invisible skin (no graphics); it is not an error.
- **Skin 3 (odd dots in level and pipes)**: (superseded: cause in 2I / `PHASE2_LOG.md` P13) at the time undiagnosed; pending for the user to indicate a specific theme (it may be a palette effect/decoration not yet implemented, 2C.6).

## Fourth round (2H): vertical bar and skin 3 dots
- The bar kept appearing after 2G, so the change to one image per frame was not the cause. New hypothesis (stronger): **fractional positions**. The camera (`cameraX = x - 256`) and Mario (`m.x`) have decimals; with NEAREST sampling the quad edge falls between texels and the neighboring frame's column in the sheet is read (colors of Mario/other objects, as tall as the frame). The stray green dots of skin 3 appear in the video only with Mario running (vx 270-300, camera moving) and on bush/pipe frames: same mechanism (edges of neighboring frames), not an incomplete palette (they do not reproduce with the camera still).
- Fix: `scrollX` rounded and Mario's position rounded to the pixel. **Not reproducible in the GPU-less Chromium of the tests**; pending confirmation on the user's machine. If it persists, the next step is to extrude a 1 px border (gutter) on each frame of the `sheet2x` sheets.
- New input screen (debug, key I): arrows, JUMP and RUN lit according to what the simulation reads.

## Fifth round (2I): stray dots = canvas read altered by the browser
- **Vertical bar: fixed** (confirmed by the user after 2H: integer camera and Mario positions). Marked as closed for now.
- **Stray / blinking dots (skins 0, 3, 5, 6, 8, 10, 11, 12, 14, 15, in bushes, pipes and clouds):** cause found and reproduced. The user's browser (Brave) slightly alters the pixels returned by `getImageData` (anti-fingerprinting "farbling"). The palette recoloring compares exact ARGB colors, so some pixels stopped matching and were left unrecolored (dots of the original color inside shapes that should be black); when bushes/pipes animated they blinked. They were not unimplemented sprites or backgrounds.
- Reproduction: Chromium with a `getImageData` that changes 1 bit in ~1 of every 150 pixels; the previous build shows the green dots inside bushes and pipes of the `TG_OVERWORLD_NIGHT` theme of skin 3, just like in the video.
- Fix: `core/png.ts` decodes the PNGs without a canvas (`DecompressionStream`); the palette, the recoloring and `Atlas.frameIsEmpty` work on those exact pixels (`Atlas.raws`). Canvases are only used for writing (`putImageData`/`drawImage`), which is not altered. With the simulated alteration the new build looks clean; without it the render is identical to the previous one (zero difference). Test: `tests/png.ts`.
- **Rule**: do not read canvas pixels for game logic (`getImageData`/`toDataURL`); always use decoded data.
