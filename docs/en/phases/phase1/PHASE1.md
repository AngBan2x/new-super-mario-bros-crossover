# Phase 1: playable base (simulation, levels and Mario physics)

**Status: closed.** Commits: `e888967` (scaffolding and asset extractor), `ea197d5` (Phase 1), `a0a9ebc` (left wall), `ac0a8a3` (launcher backlog), `def9e15` (ignore `original/`). This document was written afterwards (2026-12-01) to leave a complete record; the sources are the code and the current tests.

## Goal
A real level (1-1) playable in the browser with the original's Mario physics, without final graphics (placeholders), to set the technical base on which the other phases are built.

## What was done

### 1. Scaffolding and stack decisions
- Web project in `web/`: **TypeScript (strict) + Phaser 4 + Vite**, 100 % static, no backend; strict CSP in `index.html`; no runtime dependencies besides Phaser. Detail and reasons in [`ARCHITECTURE.md`](../../architecture/ARCHITECTURE.md).
- Logical resolution **512x480** with `pixelArt`, `roundPixels` and `FIT` scaling; 32 px tiles (16 px native x2), same as the original. (An early version of the doc said 256x224; it was a wording error, corrected.)
- The original (`src/`, AS3) is kept as a reference; the files use CR line breaks (`tr '\r' '\n'`).
- User decisions recorded: web (TS + Phaser), all characters as a goal, assets supplied by the user (never versioned), same repo/fork, game-music-emu (WASM) for music later, variable frame rates with a 60 cap and frameskip.

### 2. Asset pipeline (`tools/extract_swf.py`)
- Parses the `.exe` (Flash projector) or a `.swf` **without executing it**: stdlib + Pillow only.
- Produces `web/public/assets/`: `images/` (573 PNGs: theme sheets `BmdInfo_theme_*`, backgrounds `BackgroundInfo_bg_*`, sprites), `level/` (3 level XMLs), `music/` (436 SNES/NSF/GBS/SAP... console files), `sounds/` (13 effects) and `manifest.json`.
- `web/public/assets/` and `original/` are in `.gitignore`: they are third-party copyrighted content; each user extracts them from their own copy.

### 3. Level parser (`web/src/core/levelParser.ts`)
- Reads the level XML (no DOM, runs in browser and Node). Cells separated by `,`; several objects in one cell with `()`; properties with `&&key=value`.
- Filters difficulty variants (`HideOnDifficulties`; *normal* by default). The 3 collections parse completely (`Smb`, `LostLevels`, `Special`; see `tests/smoke.ts`).
- Each level exposes `time`, `mainArea` and its areas (`Area`: `cols`, `rows`, `cells`). 1-1 measures 224x15.
- **Known limitations (to resolve in Phase 3):** properties such as `shiftRight`/`shiftUp`/`pTransDest`/`ContainedItem`/`Invisible`/`type`/`width` are read but not yet used; the level attributes `HW_AREA` and `LOCKED_CP` are not exposed.

### 4. Simulation loop (`web/src/core/fixedStep.ts`)
- **Fixed step at 60 Hz** (`SIM_DT = 1/60`) decoupled from rendering. The original is *time-based* (px/s, friction with `pow(f, dt)`), so porting the constants as-is preserves the "game feel".
- **Frameskip ON** (default): if rendering runs late, several steps are simulated (up to 5) and real speed is maintained. **OFF**: at most one step per frame, the game slows down like Flash. Maximum lag per frame 250 ms (avoids the death spiral).
- Persistent settings in `localStorage` (`core/settings.ts`): FPS cap (15/20/30/45/60, max 60), frameskip and left wall.
- Later fix (Phase 2, P8): real time is measured with `performance.now()`.

### 4b. Mario physics (`web/src/entities/mario.ts`)
Ported from `Mario.as`/`MarioBase.as` with original units (px and px/s, `x` = horizontal center, `y` = feet, Y axis pointing down):
| Constant | Value |
|---|---|
| Gravity | 1500 |
| Acceleration | 350 |
| Max speed walking / running | 175 / 300 |
| Minimum walking speed | 40 |
| Friction walk / skid / run->walk | 0.075 / 0.03 / 0.02 |
| Max fall speed | 600 |
| Normal jump (initial speed, height) | 400, 84 px |
| Running jump (|vx| >= 175) | 420, 112 px |
| Minimum jump height (releasing the button) | 38 px |
Includes walking, running, skidding, **variable jump** (hold = higher) and tile collision. The grow/damage/death states and the per-frame hitbox were added in Phase 2.

### 5. Collision and camera
- `core/tiles.ts`: `TILE = 32`; `isSolid(cell)` is a **Phase 1 approximation**: any `ground*`, `brick` or `itemBlock` object is solid. The original's per-ground-type rules (`LevObj`/`Ground`, pass-through, platforms, etc.) **are still pending** (Phase 3).
- Camera that follows Mario to the right (`cameraX = max(cameraX, x - 256)`), limited to the area width.
- **Invisible left wall** (camera edge): ON by default as on the NES (user decision); only where the camera advances only to the right; if something pushes Mario against the wall and a solid at the same time, he is crushed (`Mario.crushed`). `W` key **temporary** until the Pause menu exists.
- Level 1-1 with color placeholders (rectangles); respawn at `playerStart` on death or being crushed.

### 6. Tests (`npm test`, `web/tests/smoke.ts`)
Parsing of the 3 level collections; 1-1 of 224x15; Mario lands and stays on the ground; full jump height (~4 tiles), higher when running, tap between 38 and ~60 px; with frameskip real speed is maintained at 60 and 15 fps and the same trajectory; without frameskip at 15 fps the game slows down; basic `isSolid`; left wall respected, without the wall Mario moves backward, crushing with a solid behind.

### 7. Backlog documented in this phase
- **Launcher / initialization script** (`tools/setup.py` or `npm run setup`): create `original/`, look for the `.exe`/`.zip`, check requirements, extract, `npm install`, idempotent, `--force`, start `npm run dev`. It is in [`ARCHITECTURE.md`](../../architecture/ARCHITECTURE.md) (Backlog section).

## Pending fidelity left by Phase 1
| Topic | Status today |
|---|---|
| Exact hitbox per appearance | Resolved in Phase 2 (2B) |
| Original's collision rules per ground type | Pending (Phase 3) |
| Water, vines, trampolines, platforms | Pending (Phase 3/4) |
| Left wall in areas with free scroll/fixed camera (bosses) | To review |
