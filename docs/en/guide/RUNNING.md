# How to run and test

## Prepare assets (once; assets are not versioned)
```
python3 tools/extract_swf.py original/supermariobroscrossover.exe web/public/assets
python3 tools/extract_atlas.py original/supermariobroscrossover.exe web/public/assets/atlas.json   # rerun when the extractor changes (e.g. it now includes the animated water backgrounds)
cd web && npm install
```
Without `atlas.json` the game does not start. The theme tables (`web/src/data/themeTables.json`, `mapItems.json`) are versioned; they are regenerated with `python3 tools/extract_themes.py` if the AS3 changes. The game also needs `BmdInfo_palette_NNN.png` (extracted by `extract_swf.py`). `web/src/data/musicTables.json` (music per game and skin) is regenerated with `python3 tools/extract_music.py`. `web/src/data/backgrounds.json` (background layers) is regenerated with `python3 tools/extract_backgrounds.py <swf>`. (A single setup script is in the backlog of `ARCHITECTURE.md`.)

## Run
`cd web && npm run dev` and open the URL shown. Tests: `npm test`, `npx tsc --noEmit`.

## Controls
| Key | Action |
|---|---|
| ← → | move |
| ↓ | crouch (big; small only if the skin has a `crouch_1` frame); held while jumping = crouch jump |
| ↑ | look up (standing still), climb a vine |
| Z / Space | jump (Z is the original's) |
| X / Shift | run and fire (X is the original's) |
| Esc / P | pause menu (arrows; jump or Enter chooses, left/right changes a value, X/Shift goes back). Options > General: full screen, FPS, frameskip, language. Options > Sound: effects, music, coin sound. Options > Skins: character, map, hide/show, random map skin, enemies, interface (in the grids: C = random). Options > Cheats (classic screen scroll is there). Locked ones show as ? ? ?; code that unlocks everything: on "Enter Code", up up down down left right left right, X, Z. "Level select" appears in the pause menu once unlocked |

- Title screen: any key or a click opens the menu; up/down, jump (Z / Space / Enter) to choose, left/right to change a value, X/Shift to go back. "new game" opens the game options and "Start Game" begins.
- Game over: answer "CONTINUE?" with up/down and jump (Z / Space), Enter or Esc.

## Debug (only in `npm run dev` or with `?debug` in the URL)
| Key / parameter | Action |
|---|---|
| G / H / K | grow / take a hit / die |
| O | drops the next pickup next to Mario (mushroom, flower, star, 1UP, poison, clock, atom, bee, hammer, wing, rabbit) to test them without hunting for blocks |
| N | next map skin (0..16); picks the theme its game assigns to the level |
| T | next theme group of the skin's game (HUD: name and (theme,set)) |
| I | shows/hides the input screen (the four arrows, JUMP and RUN, in the chosen language) at the bottom left; turns on when a key is pressed |
| U | toggles between the simple HUD and the debug HUD (with `?debug`); the simple HUD (points, coins, lives, world, time) is always visible |
| D | cycles the difficulty (easy/normal/hard) and reloads the level; saved between sessions. Affects time (+100 on easy), `HideOnDifficulties` objects, and whether the halfway point counts in levels with `LOCKED_CP` |
| V | draws Mario's sprite frame (magenta) and the camera's left edge (cyan); useful for reporting the vertical bar |
| `?debug&pack=LostLevels` or `?debug&pack=Special` | loads another level collection (debug only; the real selector is Phase 9). Combinable with `level=` and `col=` |
| `?debug&level=`, `col=` or `pack=` | skip the title screen and go straight to the level |
| `?debug&col=N` (starting column) and `?debug&level=2-1` (level) | places Mario on the floor at column N, or the nearest one without pits, walls or enemies (e.g. `col=192` next to the flag) |

The debug HUD (in the chosen language) shows Mario's x, camera, death count and the cause of the last one (also in the console as `[smbc] muerte #N`). In the console, `window.__smbc` exposes `{x, y, vx, world, sim, cam, power, phase, atlas, state, game}`.

If the keys do not respond, click on the game to give it focus.

## Sound
Music and effects start with the first key press or click (browser autoplay policy). They use the extracted files in `web/public/assets/music/` and `sounds/`. The engine (`web/public/gme/gme.wasm`) is committed prebuilt; only to rebuild it: `sh tools/gme/build.sh` (git, cmake and Emscripten).
