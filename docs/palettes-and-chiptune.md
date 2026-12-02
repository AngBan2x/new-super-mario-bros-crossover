# Palettes, Theme Resolution & Chiptune Extraction

## 1. Tag 87 Chiptune & Embedded Sound Extraction (`scripts/extract_smbc_assets.py`)
Flash SWF Tag `87` (`DefineBinaryData`) holds **436** original console chiptune payloads alongside **12** native Tag `14` (`DefineSound`) WAV/MP3 sound effects:
- Supported formats auto-detected by header magic bytes:
  - `SNES-SPC` (`.spc`)
  - `NESM\x1a` (`.nsf`)
  - `NSFE` (`.nsfe`)
  - `GBS` (`.gbs`)
  - `SAP` (`.sap`)
  - `KSCC` / `KSSX` (`.kss`)
- Internal Alchemy metadata blobs (`sample.*`) and `<LEVELDA...` XML stubs are skipped.
- All outputs extract into `public/assets/extracted/music/` with an index at `public/assets/extracted/music-manifest.json`, validated via `npm run extract:check`.

## 2. Static AS3 Lookup Tables (`scripts/generate_as3_tables.py`)
`scripts/generate_as3_tables.py` parses the canonical AS3 sources in `src/com/` directly into static JSON tables:
- `src/data/recolorRects.json`:
  - `themeRects` (`16` rectangles from `GraphicsManager.THEME_RECT_VEC` defining crop bounds per `theme` inside `theme_NNN.png`).
  - `map` (`60` items), `enemy` (`29` items), `interface` (`8` items), and `character` (`10` heroes including `Bass.SuitColors` rects `[[37,7,287,107],[73,115,179,35],[289,115,35,143]]`).
- `src/data/themeTables.json`:
  - All `17` map skins (`0..16`) extracted from `Game*.as`, encoding `default` palette set and per-campaign `packs` (`smb`, `special`, `lostLevels`) area overrides, world-level overrides, area-type mappings, and `musicType` (`MT_DARK_EPIC`) overrides.
