# AS3 Parity Audit & Remediation Plan

A side-by-side audit of the baseline `gemini/web-port` codebase (`c911ca7`) against the canonical ActionScript 3 source (`src/com/smbc/`) and original Flash SWF payload identified four critical defect clusters.

---

## 1. Sprite Extraction & Rendering Defects

### 1.1 Unpaired Alternative Masks in `scripts/extract_smbc_assets.py`
- **Symptom**: `Barrel`, `Beetle`, `CheepFast`, `CheepFlying`, `CheepSlow`, `Crab`, `FireEnemy`, `Fly`, and `Icicle` rendered the entire `501 × 332` `Enemy000` spritesheet at runtime (34 affected frames in `sprites-manifest.json`).
- **Root Cause**: The extractor paired a bitmap container (`ic in sprite_to_bitmap`) with a mask ONLY when `ordered[i + 1]["cid"] == cid_MASK` (`com.smbc.graphics.SkinMask`, CID 14). In the Flash SWF, several enemies use unnamed local `DefineSprite` / `DefineShape` masks (such as CID `171` scaled `40×40`, CID `273` for `Bloopa` `40×82`, and CID `156`). Meanwhile `CustomMovieClip.as` simply uses `currentFrameVec[j + 1]` as the mask `DisplayObject` and reads `skinMask.getBounds(bmp)`.
- **Fix**: Resolve finite local `DefineShape` bounds `(xmin, xmax, ymin, ymax)` for any display item following a bitmap container that is not an `HRect`/`ARect`/`MovieClipInfo_` clip or bitmap container, transform its 4 corners through `mmat` -> `inv_skin`, and derive exact `uv` + `(x, y)` offsets.

### 1.2 Skipped Direct-Embedded `DefineSprite` Symbols
- **Symptom**: `HammerBro`, `Lakitu`, `BulletBill`, `Bloopa`, `PitVacuum`, `Pipe`, `LevelExit`, `BrickPiece`, `SamusGuts`, `PullyRope`, `ExplodingRabbitLogo`, and animated `BackgroundInfo_*` sprites were absent from `sprites-manifest.json`, forcing `renderer.ts` to rely on an inaccurate `ENEMY_DIRECT_UV` fallback table (with wrong dimensions like hardcoded `48×48`).
- **Fix**: Extract all `DefineSprite` (`t == 39`) symbols in `com.smbc.enemies.*`, `com.smbc.ground.*`, `com.smbc.pickups.*`, `com.smbc.projectiles.*`, and `com.smbc.graphics.*` alongside `MovieClipInfo_*`, and rasterize/export `ExplodingRabbitLogo` (vector CID 134/132) for the authentic boot splash.

### 1.3 Ignored `CustomMovieClip.removeObjsFromFrames` Layer Rules in `renderer.ts`
- **Symptom**: Characters drew overlaid attack/upgrade layers on idle frames (e.g. Ryu drew `swordStg` and `swordWaveStg` while standing; Sophia drew static bitmap layers simultaneously on top of rotating wheel/base subClips on frame `main`; Bill could overlap `billFullBody` with `BillLegs`/`BillTorso`; Mario drew cape feather artifacts when not flying).
- **Root Cause**: `CustomMovieClip.as` executes per-frame `removeObjsFromFrames(...)` rules defined in `RyuSimpleGraphics.as`, `Sophia.as`, `BillSimpleGraphics.as`, `MarioBase.as`, `MegaManBase.as`, `Link.as`, and `Simon.as`.
- **Fix**: Encode deterministic, unit-tested layer & subClip visibility predicates matching AS3 frame rules inside `src/engine/assets.ts` / `renderer.ts`.

### 1.4 Flipped / Upside-Down Enemy Transform Anchor
- **Symptom**: Dead/upside-down enemies (`scaleY = -1`) pivot around bottom-center `en.y`, flipping downward *into* the floor instead of staying inside `[en.y - en.height, en.y]`.
- **Fix**: Match `Enemy.as` (`scaleY = -1; ny -= height;` or flip around vertical midpoint `en.y - en.height / 2`).

---

## 2. Collision Detection & Physics Defects

### 2.1 Hitbox (`hRect`) Mismatches in `catalog.ts` & `levels.ts`
Measured directly from SWF `HRect` bounds at 2× Flash stage scale:

| Entity | Old Web Port (`W × H`) | Authentic SWF `hRect` (`W × H`) |
| --- | --- | --- |
| Mario / Luigi | `24 × 30` (tall `58`) | `26 × 30` (tall `56`) |
| Link | `24 × 32` | `27 × 30` |
| Mega Man / Bass | `26 × 44` | `27 × 48` (slide `27 × 30`) |
| Samus Aran | `24 × 48` | `27 × 62` (jump `50`, crouch `31`, ball `26`) |
| Simon Belmont | `24 × 48` | `27 × 60` (crouch `31.5`) |
| Bill Rizer | `22 × 50` | `27 × 63` (crouch/prone `30`) |
| Ryu Hayabusa | `24 × 46` | `27 × 54` (crouch `31.5`) |
| Sophia III | `36 × 30` | `38 × 31` |
| Goomba | `26 × 28` | `28 × 30` |
| Koopa / Shell | `26 × 44` | `28 × 28` (`hRect`) |
| Bowser | `56 × 60` | `29 × 48` (`hRect` body box) |
| Piranha Plant | `26 × 44` | `28 × 38` |
| Beetle / SpikeTop / Spiny | `26 × 28` | `27–28 × 31.9` |

### 2.2 Gameplay Collision Bugs
1. **Uncrouch Ceiling Trap (`physics.ts`)**: Releasing `down` restores tall hitbox height immediately without testing solid overhead tiles, trapping tall characters inside 1-tile ceiling passages. Must keep crouch / morph ball until headroom is clear.
2. **Overhead Block Bump & Corner Rounding (`physics.ts`)**: Jumping beneath a block corner stops dead instead of applying AS3 `CORNER_ROUNDING_AMOUNT` (9 px nudge around a single isolated block), and bumps multiple adjacent blocks simultaneously instead of selecting the block closest to `p.x` (except Sophia's multi-brick ability).
3. **Enemy Single-Row Wall Check (`enemies.ts`)**: Horizontal collision tests only `en.y - en.height * 0.5`, allowing tall enemies (Bowser, Hammer Bro) to clip walls near their feet or head. Must check all rows in `[topRow..botRow]`.
4. **`TileData.bumpVel` Timer Abuse (`enemies.ts`)**: Bullet Bill blasters hijack `tile.bumpVel` as a cooldown accumulator, colliding with tile bump physics.
5. **Koopa Red Ledge Detection (`enemies.ts`)**: Probes ahead of `wallCol` rather than checking solid support directly ahead beneath feet (`HitTester.checkNextTile`), causing premature or missed turns.
6. **Stomp Detection & Kicked Shells (`enemies.ts`)**: Missing AS3 `STOMP_PADDING` downward forgiveness and kicked shell horizontal brick destruction (`KoopaGreen.as`).
7. **Projectile & Melee World Checks (`combat.ts`)**: Projectiles check a single center point instead of AABB; Link sword / Simon whip / Ryu sword do not test bricks (`brick` break/bump via `ahRect`).

---

## 3. UI Structure, Boot Flow & Grouped In-Game Menus

### 3.1 Outer Page Clutter (`src/App.tsx`)
- Current `App.tsx` wraps the `512 × 480` game screen in outer sidebars containing Difficulty buttons, Map/Enemy skin `<select>`s, checkboxes, audio sliders, hero stats cards, and controls hints.
- Per AS3 design and user mandate, **all gameplay options, skin selection, controls configuration, campaign selection, pause menus, and boot screens belong inside the `512 × 480` game screen**—never scattered in an external dashboard sidebar.

### 3.2 Missing Original Boot & Screen Progression
Target state machine matching `SuperMarioBrosCrossover.as` & `ScreenManager.as`:
1. `boot_logo`: Exploding Rabbit logo (`ExplodingRabbitLogo`) fade/scale splash on `#000000`.
2. `disclaimer`: `DisclaimerMessageBox` non-profit retro tribute notice (press any key / click or auto-continue after 4s once loaded).
3. `title`: Live `TitleLevel` auto-scrolling `1-1a` demo featuring `TitleBmp` logo, `Ver 3.1.21`, blinking `"Click screen or press any key to begin"`, transitioning into `StartMenu` (`New Game`, `Load Game`, `Options`, `Links`).
4. **Grouped In-Game Menus** (inside `512 × 480`, keyboard + gamepad + mouse navigable):
   - `New Game` (`NewGameOptionsMenu`): `Map Set`, `Map Difficulty`, `Game Mode`, `Powerup Mode`, `Customize Weapons`, `More Settings`, `Fullscreen`, `Start Game`.
   - `Options` (`OptionsMenu`): `Buttons` (in-game remapper), `General`, `Sound`, `Skins`, `Cheats`, `Back`.
   - `Skins` (`GraphicsOptions`): `Change Character Skin`, `Change Map Skin`, `Hide/Show Skins`, `Random Map Skin`, `Enemy Skin`, `Interface Skin`.
   - `Sound` (`SoundOptions`): `SFX`, `Music`, `Music Console`, `Music Set`, `Coin Sound`, volume adjustment.
5. `char_select`: Authentic `CharacterSelect` (`9-1a` stage backdrop, 2×6 portrait grid with `*Icon` + `PortraitSelector`, Map Skin & Random slots, character preview sprite walking in center).
6. `pre_level` / `time_up` / `game_over`: `InformativeBlackScreen` (`WORLD 1-1`, hero sprite `× 05`, `TIME UP`, `GAME OVER` with `CONTINUE` / `END`).
7. `playing` + in-game `PauseMenu` (`Resume Game`, `Options`, `Change Character`, `Restart Level`, `Quit Game`).

---

## 4. Critical Runtime, Atlas Bleed & Multi-Symbol SWF Fixes (Verified)

### 4.1 Title Demo Leak into Active Gameplay (`src/components/GameCanvas.tsx`, `src/engine/renderer.ts`)
- **Symptom**: Launching World `1-1` showed the 9 `TitleLevel` attract-mode guest heroes (Mega Man hovering in the sky, Bass, Samus, Sophia, Bill frozen in place) and prevented Mario from taking enemy damage (`invulnTimer = 999`).
- **Root Cause**:
  1. `App.tsx` maps `route === 'pre_level'` to `canvasMode = 'title'`. `GameCanvas.tsx`'s level-build effect checked `modeRef.current === 'title' && level.id === '1-1'` (without excluding `pre_level` or including title-demo state in its dependency array), so it built `TitleDemoGameState` instead of the real run and later mutated `st.mode = 'playing'` without rebuilding.
  2. The 60Hz loop also fell through to `createTitleDemoRuntime(st, ...)` whenever `st.mode === 'title'`, mutating real level state during `pre_level`.
- **Fix**: Introduced a single `wantTitleDemo` guard excluding `BLACK_ONLY_ROUTES` (`boot_logo`, `disclaimer`, `pre_level`, `time_up`, `game_over`, `credits`) and character-select/skin routes; included `wantTitleDemo` in the build effect dependency array; cleared `titleDemoRuntimeRef` and `st.attractHeroes` whenever `!wantTitleDemo`; guarded the frame-loop title demo step behind `!BLACK_ONLY_ROUTES.has(activeRoute) && level?.id === '1-1'`; and guarded `state.attractHeroes` rendering in `renderer.ts` strictly to `state.mode === 'title'`.

### 4.2 Purple `#6F3198` Corners & Font Halos (`src/engine/as3Menus.ts`, `src/engine/bitmapUi.ts`, `src/engine/bitmapFont.ts`)
- **Symptom**: Translucent purple bars extended from all 4 corners/edges of the `disclaimer` `MessageBoxBackground`, and purple halos surrounded every bitmap font character.
- **Root Cause**: In `bmd_Interface000.png`..`016.png`, every `MessageBoxBackground` 9-slice piece and `FontChar*` glyph is surrounded by a 1px `#6F3198` (`rgb(111, 49, 152)`, `Palette.COLOR_FRAME`) grid divider. On `BLACK_ONLY_ROUTES` (like `disclaimer`), `renderAs3ScreenOrMenu` ran without `renderGame` having set `imageSmoothingEnabled = false`, causing bilinear filtering and sub-pixel scale animations to sample adjacent `#6F3198` divider pixels.
- **Fix**:
  1. Set `ctx2d.imageSmoothingEnabled = false` at the top of `renderAs3ScreenOrMenu`, `drawMessageBox9Slice`, and `drawBitmapTextLayout`.
  2. Stripped `#6F3198` (`rgb(111, 49, 152)`) grid divider pixels in `bitmapFont.ts` (`getFontSheet`).
  3. Isolated each `MessageBoxBackground` 9-slice rect into its own cached offscreen canvas (`sliceCanvasCache`) in `bitmapUi.ts` so fractional grow/shrink scales can never bleed adjacent atlas pixels.

### 4.3 Multi-Symbol `SymbolClass` (Tag 76) Overwrites in `scripts/extract_smbc_assets.py`
- **Symptom**: World `1-1` SMB SNES (`mapSkin=1`) rendered without parallax sky/clouds/hills (`bg_001_01_01_00..02` missing), and 243 of 529 `backgroundMetadata.json` keys were absent from `assets-manifest.json`.
- **Root Cause**: Flash deduplicates identical embedded bitmaps, sprites, and binaries by assigning multiple `SymbolClass` (Tag 76) names to the same `cid`. `parse_swf_sections` stored `sym_map[cid] = name` as a single string, silently overwriting earlier aliases.
- **Fix**: Added `parse_swf_symbol_aliases(swf)` returning `cid -> list[str]` and iterated every symbol alias during image, background, `BmdInfo`, `MovieClip`, and music extraction.
- **Verified Extraction Delta**:
  - `backgrounds`: `289` -> `535` (`0` of `529` `backgroundMetadata.json` keys missing, including `bg_001_01_01_00..02`)
  - `bmd`: `267` -> `268` (`BmdInfo_Enemy011` restored)
  - `sprites-manifest.json` clips: `189` -> `212` (`SimpleGround`, `Ground`, `MessageBoxBackground`, `TopScreenText`, `LevelExit`, `FlyingCoin`, `VineSegment`, `PullyRope`, `BrickPiece`, etc. restored)
  - `music`: `436` -> `441` (all 5 shared-CID aliases restored)
  - `HammerBro` frames verified to have `0` `skinMask*` layers in `sprites-manifest.json`.

### 4.4 Additional Parity Fixes & Verification
- **Rising `CastleFlag` (`src/engine/renderer.ts`)**: Showed the rising `state.castleFlag` during `goalState.phase === 'celebrating' || 'done'` in addition to `level_clear`/`victory`.
- **`GridMenuBox` Cell Preview Z-Order (`src/engine/bitmapUi.ts`)**: Drawn `staticBorder` before `drawGridCellPreview` so all 16 character/map skin sprites remain visible inside skin selection grids.
- **Regression Tests (`src/__tests__/waveParityVerification.test.ts`)**: Fixed `sprites-manifest.json` path (was `sprites.json`), verified `bg_001_01_01_00..02` + `Enemy011` + `resolveAreaVisualLayers` for `mapSkin=1, 1-1`, and verified `renderAs3ScreenOrMenu` sets `imageSmoothingEnabled = false` on `disclaimer`.
- **Automated Verification**: `npm run extract && npm run extract:check` passed; `npm run test -- --run` passed (`16/16` files, `503/503` tests); `npm run build` passed.
- **Playwright Visual Verification**: Inspected PNG screenshots of `disclaimer` (zero purple corners or letter halos), `title_demo`, `start_menu`, `new_game`, `char_select`, Mario skin select grid (all 16 skins visible), World `1-1` NES (zero stray heroes, Mario dies properly on Goomba collision), World `1-1` SNES pre-level (`WORLD 1-1`, `Mario × 3`), and World `1-1` SNES active play (authentic parallax sky, smiling clouds, hills, bushes, grass ground, `?` block, zero stray heroes).

