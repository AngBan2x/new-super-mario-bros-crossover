# Web port architecture

## Stack
- **TypeScript (strict) + Phaser 4 + Vite.** Logical resolution 512x480 with `pixelArt` and FIT scaling.
- No backend: the game is 100 % static (it can be served from any CDN). Minimal attack surface.
- Security: strict CSP in `index.html`, no `eval`, no runtime dependencies besides Phaser.

## Asset pipeline
`python3 tools/extract_swf.py <supermariobroscrossover.exe> web/public/assets`
Parses the embedded SWF (executes nothing) and produces:
- `images/` 573 PNGs (tilesets `BmdInfo_theme_*`, backgrounds `BackgroundInfo_bg_*`, sprites `id###`)
- `level/` 3 level XMLs (identical to `assets/documents/`)
- `music/` 436 console files (SNES/SPC, NSF, GBS, SAP...)
- `sounds/` 13 effects (ADPCM/MP3/f3)
- `manifest.json`
`web/public/assets/` is in `.gitignore`: these are third-party copyrighted assets and must not be pushed to the repo.

## AS3 -> TS map (by systems, not file by file)
| AS3 (`src/com/...`) | TS target |
|---|---|
| `smbc/level`, `data/HRect`, `ground` | `core/level` (XML loading, per-tile collisions) |
| `smbc/characters` (~20 characters) | `entities/characters` (one class per character on top of `CharacterBase`) |
| `smbc/enemies`, `pickups`, `projectiles` | `entities/*` |
| `smbc/managers` | `systems/*` (state, sound, input, messages) |
| `smbc/messageBoxes` | `ui/*` |
| `explodingRabbit/cross/games`, `smbc/sound` | `audio/*` |

## Decisions made
0. **Process**: documentation is updated in the same commit as the change (`../process/DEVELOPMENT.md`).
1. **Music**: game-music-emu (libgme) compiled to WASM + AudioWorklet. The 436 console files are loaded as-is.
2. **Time and frames**: fixed-step simulation at 60 Hz (`core/fixedStep.ts`), decoupled from rendering.
   - The original is *time-based* (speeds in px/s, friction with `pow(f, dt)`), so the "game feel" is preserved by porting the constants as-is.
   - Real time is measured with `performance.now()` (Phaser's `delta` is inflated by `fps.limit`). Animations use `core/animTiming.ts` (period = the original's delay rounded to multiples of 1000/30 ms).
   - Pixels: PNGs are decoded without a canvas (`core/png.ts`); a canvas is never read for logic (some browsers alter `getImageData`).
   - Drawing: the texture of live images is not changed; Mario and animated objects use one image per frame (shown/hidden).
   - Selectable max FPS (15/20/30/45/60, cap 60). **Frameskip ON**: if rendering runs late, several steps are simulated and real speed is maintained. **OFF**: at most 1 step per frame (the game slows down, as in Flash).
3. **Resolution**: 512x480 logical, 32 px tiles (16 px native x2), same as the original.
4. **Licenses**: third-party assets are not redistributed; each user extracts them from their own copy.
5. **Languages** (decided 2026-12-01, see [`I18N.md`](I18N.md)): documentation in Spanish as canonical and an English mirror `docs/en/` generated at the close of Phase 3; game texts in a strings module (`web/src/i18n/`, `t('key')`, English by default) from now on, with a language selector in the pause menu (6A; original fonts in `core/bitmapFont.ts` and `graphics/bitmapText.ts`, HUD in `graphics/hud.ts`) and Spanish as the second language; **new code comments and commit messages in English**.
6. **Display (pending implementation)**: today the canvas scales with `Phaser.Scale.FIT` and `pixelArt: true` (no smoothing, nearest neighbor). Display options (smoothing/antialiasing, integer scaling, filters) are in the backlog and Phase 8.

## Phase 1 status
**Closed.** Full detail in [`PHASE1.md`](../phases/phase1/PHASE1.md). Done: XML level parser (33+52+32 levels parsed), fixed-step loop, Mario physics (walk/run/skid/variable jump) and tile collision, camera, level 1-1 with placeholders. `npm test` in `web/` runs the smoke tests.
Pending fidelity: the original's collision rules (`LevObj`/`Ground`) -> Phase 3 (the exact hitbox per appearance was resolved in Phase 2).

## Phase 2 status
**Closed (2026-12-01).** 2A (atlas/tiles), 2B (Mario), 2C (palettes/themes/skins), 2D-2I (test rounds: speed, animations, HUD, vertical bar, dots from canvas reads) complete. Deferred: `bg_*` backgrounds and per-area theme (Phase 3), character/enemy palettes and palette effects (Phase 4/7). Detailed history of problems and solutions in [`PHASE2_LOG.md`](../phases/phase2/PHASE2_LOG.md); findings and tasks in [`PHASE2.md`](../phases/phase2/PHASE2.md). Process rules in [`DEVELOPMENT.md`](../process/DEVELOPMENT.md); controls and running in [`RUNNING.md`](../guide/RUNNING.md).

Phase 1 documentation: [`PHASE1.md`](../phases/phase1/PHASE1.md). Phase 3 plan: [`PHASE3.md`](../phases/phase3/PHASE3.md). Language decisions: [`I18N.md`](I18N.md). General index: [`../README.md`](../README.md).

## Phase 3 status
**Closed (2026-12-04), with deferred items.** Done: 3A (entities), 3B (blocks/bricks and their animations), 3C (state, clock, lives, HUD), 3D (mushroom/1UP/flower), 3E (flag, castle, time to points), 3F.1-3F.2 (pipes and area change), 3G (halfway point, difficulty, teleporters), 3I.1 (per-area theme) and 3H.1 (moving platforms, pulleys, springs: `core/platforms.ts`; teleporters: `core/teleporters.ts`). Deferred: vines 3F.3 and cannons 3H.2 -> Phase 4; parallax backgrounds 3I.2 -> Phase 7; fireworks 3E.3. Detail in [`PHASE3.md`](../phases/phase3/PHASE3.md) and problems in [`PHASE3_LOG.md`](../phases/phase3/PHASE3_LOG.md).

## Phase 4 status
**In progress (2026-12-09).** Plan and findings in [`PHASE4.md`](../phases/phase4/PHASE4.md); problems in [`PHASE4_LOG.md`](../phases/phase4/PHASE4_LOG.md). 4A (`Enemy` base and Goomba: `core/enemies.ts`) 4B (Koopas: `core/koopas.ts`, `core/enemyFactory.ts`) 4C (`core/piranha.ts`, `core/hazards.ts`, Beetle in `koopas.ts`) 4D (`core/swimmers.ts`, `core/spawners.ts`, `core/lakitu.ts`) and 4E (`core/hammerBro.ts`: Hammer Bro, hammer, Bullet Bill and its spawner) are done.

## Next phases (to be discussed)
3. **Level objects** (plan agreed in [`PHASE3.md`](../phases/phase3/PHASE3.md)): item blocks and bricks (hit from below), coins, pipes/transport between areas, flags, moving platforms, **checkpoints** (XML `LOCKED_CP` field; done in 3G.1).
4. **Enemies and pickups**: enemy AI, stomps, mushroom/flower/star, projectiles, damage and death.
5. **Audio**: libgme WASM, SFX, per-level music and music effects. Closed: [`PHASE5.md`](../phases/phase5/PHASE5.md).
6. **UI and flow**: title, character select, HUD, menus, worlds, game over, saving. In progress: [`PHASE6.md`](../phases/phase6/PHASE6.md).
7. **Characters**: Luigi and then the ~20 crossover characters (Mega Man, Simon, Samus, Link, Ryu, Bill, Pit, ...), each with its own physics and weapons.
8. **Modernization**: gamepad, fullscreen, **image options (smoothing/antialiasing, integer scaling, filters)**, key remapping, PWA/offline, level editor; render interpolation (2B.4 deferred).
9. **Level collections** (see [`PHASE9.md`](../phases/phase9/PHASE9.md)): Lost Levels and Special besides Smb; depends on the Phase 6 selector. Numbered 9 to avoid renumbering the references to phases 5-8.
10. **Backgrounds and ambience**: parallax layers (previously in phase 7, 3I.2), animated layers, the bobbing of the water haze, the shifting water background (`WaterShiftingBg`) and rising water or lava (`RisingWater`). Can be brought forward after phase 4. Already done (L35): parallax and animated layers in water areas.

## Notes for character selection (phases 6 and 7)
- **Music:** the original picks it by **character and character skin** (`Character.getGamesFromSkin`, default `MusicSets.CHARACTER`), not by stage. The port uses the stage's game today because only Mario exists; once selection exists, switch to character + skin and offer "by map" as an option. This includes death: `MARIO_DIE` (`core/music.ts`) becomes unnecessary.
- **Blaster Master:** with Sophia on another map the music follows the area type; the per-theme list (one song per world) only applies when both map and character are Blaster Master.
- **Own death sounds:** Sophia (`SFX_SOPHIA_DIE`) and Link (`SFX_LINK_DIE`) have no death song, they use sound effects.

## Invisible left wall (done)
The camera's left edge as a limit for Mario (ON by default, like the NES). It only applies where the camera advances only to the right. If something pushes him against the wall and a solid at the same time, he is crushed (`Mario.crushed`, today he respawns at the start). The `W` key is **temporary**: when the Pause menu exists, the option will move there and the key will be removed. To review in areas with free scroll or a fixed camera (bosses).

## Backlog (documented for later)
### Image options: smoothing / antialiasing (not implemented)
User idea (mentioned in Phase 2, never implemented or documented; **not** the deferred 2B.4 of Phase 8, which is render interpolation). Today everything is drawn without smoothing (`pixelArt: true`, `roundPixels: true`, x2 sheets without `imageSmoothing`). Proposal: a `settings` option with *Sharp* (current), *Integer scaling* (no distortion, with black borders) and *Smoothing* (linear filter over the final canvas, not over the textures, to avoid the texel bleeding already fixed in P5). Suggested place: Phase 6 options panel, with the fullscreen/scaling part in Phase 8.

### "New" on the title logo (deferred, 2026-12-31)
The user wants "New" added to the logo later; it must apply to every skin. Recommendation: draw our own "NEW" in the logo's style (not a romhack's art nor Nintendo's New Super Mario Bros.) and show a capture for approval first.

### Launcher / initialization script
A single command (e.g. `python3 tools/setup.py` or `npm run setup` + `npm run play`) that leaves the project playable from scratch:
1. Create `original/` if it does not exist and look there for the `.exe` (or a `.zip` containing it, unzipping it).
2. If the file is missing: a clear message with instructions (where to put it, expected name) and a non-zero exit code; do not continue.
3. Check requirements (Node >= 22, Python 3 + Pillow) and warn about anything missing.
4. Run `tools/extract_swf.py original/supermariobroscrossover.exe web/public/assets`, with error handling (corrupt file, projector trailer not found, disk full).
5. Run `npm install` in `web/` if `node_modules/` is missing.
6. Skip steps already done (idempotent) and offer `--force` to re-extract.
7. Start `npm run dev` (optional: open the browser).
Considerations: validate the `.exe` (known size/hash) to detect different versions; never execute the binary, only parse it.
