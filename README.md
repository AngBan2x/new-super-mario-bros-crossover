# Super Mario Bros. Crossover — Web Port

A browser-based React, TypeScript, and HTML5 Canvas port of **Super Mario Bros. Crossover (v3.1.21)**, bringing Jay Pavlina's classic crossover platformer natively to modern web browsers with zero Flash dependencies.

> **Original Creator Credit:** *Super Mario Bros. Crossover* was created by **Jay Pavlina** (**Exploding Rabbit**), with v3.1.21 released on December 27, 2013. The original ActionScript 3 source code in `src/com/` and XML campaign data in `assets/documents/` are preserved under the repository's MIT `LICENSE`.

---

## Features

- **10 Playable Retro Heroes** with authentic movement, hitboxes, skins, upgrades, and sub-weapons:
  - **Mario** & **Luigi** (Super/Fire/Hammer transformations, Luigi's higher jump & lower friction)
  - **Link** (Sword slash, up/down thrust, full-HP Sword Beam, Boomerang, Bombs, Bow, Magic Shield)
  - **Mega Man** & **Bass** (Slide/dash, Charge Shot, Bass 8-way rapid buster, Metal Blade, Pharaoh Shot, Water Shield, Screw Crusher, Rush Coil)
  - **Samus Aran** (Morph Ball, Bombs, Long/Ice/Wave Beams, Missiles, Screw Attack)
  - **Simon Belmont** (3-tier whip swing animation, double jump, Dagger, Axe, Cross, Holy Water, Stopwatch)
  - **Bill Rizer** (8-way aiming, prone crouch, Machine Gun, Spread Gun, Laser, Flare)
  - **Ryu Hayabusa** (Wall cling & wall jump, katana slash, Jump Slash, Shuriken, Windmill Shuriken, Art of the Fire Wheel)
  - **Sophia III** (*Blaster Master* hover tank with regenerating thruster fuel, Hyper Beam, and Homing Missiles)
- **3 Complete Campaigns (117 Official Stages):**
  - *Super Mario Bros.* (33 levels, 62 areas)
  - *Super Mario Bros.: The Lost Levels* (52 levels, 110 areas)
  - *Super Mario Bros. Special* (32 levels, 74 areas)
  - Includes Pipe Warps (vertical & horizontal), cross-level **Warp Zones**, hidden blocks, checkpoints, vines, moving platforms, and Bowser castle bridges/axes.
- **Dynamic Spawners & Enemy AI:** Goombas, Koopas, Parakoopas, Buzzy Beetles, Spike Tops, Spinies, Piranha Plants, Bloopers, Cheep-Cheeps (including Flying Cheep zones), Hammer Bros, Bullet Bill Blasters & Barrages, Lakitu Spiny droppers, Podoboos, Fire Bars, and Bowser encounters.
- **17 Visual Skin Packs & Filters:** Full sprite-sheet & palette-table recoloring (`Palette.as` translation), per-hero character skins (including Proto Man shield deflection, Game Boy skins, Lance Bean, etc.), independent Enemy Graphics pack selector, **Game Boy 4-Shade** palette filter, and toggleable **CRT Scanlines**.
- **Built-in 2D Level Editor:** Paint terrain, pipes, warp destinations, `?`/hidden blocks with custom `ContainedItem` modifiers, enemies, hazards, and multiple areas per level, plus SMBC XML import/export and instant **Test Stage** playtesting saved to `localStorage`.
- **Input & Audio:** Customizable keyboard mappings, live **Gamepad API** controller support + button remapper, and hybrid Web Audio API synthesizer + Flash-extracted `.wav`/`.mp3` SFX playback.

---

## Tech Stack

- **Frontend Framework:** React 19 + TypeScript 5.8
- **Build & Dev Server:** Vite 6
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Rendering Engine:** HTML5 Canvas 2D (`512x480` native stage, integer/pixelated scaling)
- **Audio Engine:** Web Audio API (`AudioContext` SFX buffers + chiptune BGM sequencer)
- **Asset Pipeline:** Python 3 standard-library SWF/EXE extractor (`scripts/extract_smbc_assets.py`)
- **Icons:** `lucide-react`

---

## Architecture

```text
.
├── scripts/
│   └── extract_smbc_assets.py   # Validates & extracts sprites, manifests, SFX, and sanitized XMLs
├── assets/documents/            # Original SMBC XML level packs (SMB, Lost Levels, Special)
├── src/
│   ├── App.tsx                  # Shell UI, campaign/hero/skin selectors, overlays, missing-asset prompt
│   ├── types.ts                 # Shared entity, tile, physics, level, and settings TypeScript models
│   ├── data/
│   │   └── catalog.ts           # Hero physics/meta constants, 17 map skin sets, area themes
│   ├── engine/
│   │   ├── assets.ts            # Manifest loader, MovieClip renderer, AS3 palette-swap engine
│   │   ├── levelData.ts         # SMBC XML parser, modifier filters, 8-way ground auto-tiler
│   │   ├── levels.ts            # Builds playable GameState from parsed XML areas
│   │   ├── physics.ts           # Player movement, collisions, block bumps, pipes, warps, goals
│   │   ├── combat.ts            # Hero weapons, sub-weapons, projectiles, shield reflection, pickups
│   │   ├── enemies.ts           # Enemy AI, stomps/shells, and XML spawner zones
│   │   ├── effects.ts           # Floating scores, coin pops, brick debris, explosions
│   │   ├── renderer.ts          # Layered parallax, tiles, scenery, sprites, HUD, CRT filter
│   │   ├── input.ts             # Unified keyboard + gamepad snapshot polling
│   │   └── state.ts             # Master per-frame simulation step coordinator
│   ├── components/
│   │   ├── GameCanvas.tsx       # 60Hz RAF game loop & React HUD synchronization
│   │   ├── CharacterStats.tsx   # Fighter attributes, meters, abilities & skin selector
│   │   ├── GamepadMapper.tsx    # Interactive keyboard & controller remapping modal
│   │   ├── LevelEditor.tsx      # Tile/entity palette editor with XML import/export
│   │   └── PixelSpritePreview.tsx # Live animated MovieClip canvas thumbnails
│   ├── utils/
│   │   ├── audio.ts             # Extracted SFX decoder + Web Audio chiptune fallback & BGM
│   │   └── gamepad.ts           # HTML5 Gamepad API polling
│   └── com/smbc/                # Original ActionScript 3 source reference (Jay Pavlina)
└── public/assets/extracted/     # Gitignored output generated locally by `npm run extract`
```

---

## Copyrighted Assets Notice

No copyrighted sprite sheets, backgrounds, sound files, SWF binaries, or `.exe` projectors are tracked in this repository (`public/assets/`, `*.swf`, `*.exe`, and `public/*.zip` are excluded in `.gitignore`).

To boot the game with official sprites, tilesets, and extracted sound effects, you must supply your own legal copy of **Super Mario Bros. Crossover v3.1.x** (`.swf`, Windows `.exe` Flash projector, or `.zip` containing one) and run the built-in extraction script.

---

## Requirements & Setup

### Prerequisites
- **Node.js** `>= 18` and **npm**
- **Python** `>= 3.10` (uses standard library only — no `pip install` needed)
- An authentic **Super Mario Bros. Crossover (v3.1.x)** `.swf`, `.exe`, or `.zip` file

### 1. Install Dependencies
```bash
npm install
```

### 2. Extract Game Assets
Pass the path to your SMBC `.swf`, `.exe`, or `.zip` file (or place it inside `original/` or `public/` for auto-discovery):

```bash
npm run extract -- /path/to/supermariobroscrossover.swf
```

You can verify that all manifests, sprites, sounds, and XML campaign files are intact at any time:

```bash
npm run extract:check
```

### 3. Run the Application
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### Build & Type-Check
```bash
npm run lint     # Run TypeScript check (tsc --noEmit)
npm run build    # Production Vite build into dist/
```

---

## Default Controls

| Action | Keyboard | Standard Gamepad |
| :--- | :--- | :--- |
| Move Left / Right | `ArrowLeft` / `ArrowRight` | D-Pad Left/Right or Left Stick |
| Aim Up / Duck / Enter Pipe | `ArrowUp` / `ArrowDown` | D-Pad Up/Down or Left Stick |
| Jump / Swim / Hover | `X` (`KeyX`) | A / South (`0`) |
| Primary Attack | `Z` (`KeyZ`) | X / West (`2`) |
| Run / Fire Sub-Weapon | `Left Shift` (`ShiftLeft`) | B / East (`1`) |
| Cycle Unlocked Sub-Weapons | `Tab` | Select (`8`) |
| Pause / Resume | `Enter` | Start (`9`) |

*All keyboard and gamepad bindings can be customized live from the **Controls** menu and are persisted in `localStorage`.*

---

## License & Credits

- **Original Game & ActionScript 3 Source:** © 2010–2013 **Jay Pavlina** ([Exploding Rabbit](https://explodingrabbit.com/)) — licensed under the MIT License (`LICENSE`).
- **Character & Franchise IP:** Mario, Luigi, Link, and Samus (Nintendo); Mega Man and Bass (Capcom); Simon Belmont and Bill Rizer (Konami); Ryu Hayabusa (Koei Tecmo); Sophia III (Sunsoft). All rights belong to their respective owners.
- **Web Port:** Built as a React/TypeScript/Canvas re-architecture on branch `gemini/web-port`.
