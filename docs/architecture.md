# Web Port Architecture

## High-Level Pipeline

```text
  Original Flash (.swf / .exe / .zip) + assets/documents/*.xml
                          │
                          ▼
        scripts/extract_smbc_assets.py
     (Decompresses SWF, decodes lossless bitmaps & ADPCM/MP3,
      resolves SkinMask UV rects & HRect/ARect bounds,
      sanitizes campaign XMLs -> public/assets/extracted/)
                          │
                          ▼
  src/engine/assets.ts (AssetRegistry)
     • Loads manifests + spritesheets on demand
     • Applies AS3 palette_NNN & <char>_palette color tables
     • Applies Game Boy 4-shade post-filter
     • Draws layered MovieClip + SubClip frames with AS3 visibility rules
                          │
        ┌─────────────────┴─────────────────┐
        ▼                                   ▼
  Simulation (60Hz fixed/bounded dt)   Renderer (Canvas 512×480)
   • src/engine/levelData.ts            • src/engine/renderer.ts
   • src/engine/levels.ts               • Parallax Bg / Scenery / Tiles
   • src/engine/physics.ts              • Character & Enemy MovieClips
   • src/engine/combat.ts               • HUD (Score, Coins, World, Time)
   • src/engine/enemies.ts              • Authentic In-Viewport Screens
   • src/engine/effects.ts
```

## Directory Responsibilities

| Path | Purpose |
| --- | --- |
| `scripts/extract_smbc_assets.py` | Offline Python 3 extractor verifying SMBC Flash signatures (`HRect`, `SkinMask`, `BmdInfo_*`), exporting PNG sheets, Tag 14 WAV/MP3 SFX, Tag 87 console music binaries (`SPC`/`NSF`/`NSFE`/`GBS`/`SAP`/`KSS`), JSON clip/frame/hitbox manifests, and sanitized campaign XMLs. |
| `scripts/generate_as3_tables.py` | Parses canonical AS3 files (`GraphicsManager.as`, `MapInfo.as`, `EnemyInfo.as`, `InterfaceInfo.as`, `characters/*.as`, `Game*.as`) into `src/data/recolorRects.json` and `src/data/themeTables.json`. |
| `src/types.ts` | Canonical TypeScript interfaces for levels, tiles, heroes, enemies, projectiles, pickups, settings, and screen states. |
| `src/data/catalog.ts` | Static game metadata (`512×480` native stage constants, `32px` tile grid, `2×` bitmap scale, 10 hero stats & skins, 17 map skin sets, AS3 theme resolver). |
| `src/data/recolorRects.json` & `themeTables.json` | Exact AS3 `GraphicsManager` rect-scoped recolor bounds and `Games`/`Game*.as` per-map-skin area palette & music-type overrides. |
| `src/engine/assets.ts` | Browser asset loader, AS3 palette swapper (`Palette.as` color markers), Game Boy filter, and hierarchical MovieClip drawer. |
| `src/engine/levelData.ts` | Parses SMB / Lost Levels / Special XML files (`&&` modifiers, `()` stacked cell tokens), computes 8-neighbor auto-tile variants (`SimpleGround.as`), and manages custom level serialization. |
| `src/engine/levels.ts` | Instantiates playable `GameState` from a `ParsedLevel`, handling difficulty/trait token filtering (`WideCharacter`, `BadSwimmer`, `charHorz`, `charVert`, `HideOnDifficulties`). |
| `src/engine/physics.ts` | Hero movement, jumping, swimming, morph-ball, crouching, corner rounding, tile bumping, pipe warps, checkpoints, and flagpole/axe goals. |
| `src/engine/combat.ts` | Primary/sub-weapon execution for all 10 heroes, melee hitboxes, projectile movement, item drops, and powerup collection. |
| `src/engine/enemies.ts` | Enemy AI, Koopa shell mechanics, Hammer Bros, Bowser, Bloopers, Cheep Cheeps, Bullet Bill blasters, Lakitu/Cheep spawners, fire bars, and moving platforms. |
| `src/engine/renderer.ts` | Canvas 2D renderer at native `512×480` with `imageSmoothingEnabled = false`. |
| `src/utils/audio.ts` | Web Audio API mixer playing extracted SWF sound buffers with oscillator chiptune synthesis fallback and looped BGM per area type. |
| `src/engine/menuState.ts` | Pure state helpers for `ScreenRoute` progression, 2×6 `CharacterSelect` navigation, Konami code/action detection, `Options` return stack, `TitleLevel` camera loop, and `smbc_saved_run_v3` `localStorage` persistence. |
| `src/components/GameCanvas.tsx` | Hosts the `512×480` `<canvas>`, runs the live `TitleLevel` auto-demo and active 60Hz game loop, binds keyboard/gamepad inputs, and syncs live HUD + `activeCheats`. |
| `src/components/InGameMenus.tsx` | All in-viewport overlays strictly inside `512×480` (Exploding Rabbit splash, Disclaimer, Title prompt, StartMenu, NewGame options, grouped Options/Skins/Cheats/Buttons, Level Select, 2×6 Character Select, PreLevel black screen, PauseMenu, Level Clear, Game Over). |
| `src/components/LevelEditor.tsx` | Grid-based stage editor and XML exporter/playtester. |
| `src/App.tsx` | Minimal single-row arcade top bar (`Game Screen`, `Level Editor`, `Fullscreen`), centered responsive `aspect-[16/15]` stage shell, in-stage Bowser HP bar, and persistent settings/save orchestration. |

## Stage & Coordinate Conventions

- **Virtual Viewport**: `512 × 480` pixels (`16 × 15` tiles at `TILE_SIZE = 32`).
- **Bitmap Upscale Factor**: `BMD_SCALE = 2` (native `16px` tiles map to `32px`; `1px` spritesheet pixel = `2px` stage pixel).
- **Entity Anchor**: Heroes and ground enemies use **bottom-center** `(x, y)` coordinates where `y` rests directly on the floor surface, matching AS3 Flash `CustomMovieClip` origin registration (`nx, ny`).
