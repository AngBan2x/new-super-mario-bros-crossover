# Super Mario Bros. Crossover — Web Port

A browser-based React, TypeScript, and HTML5 Canvas port of **Super Mario Bros. Crossover (v3.1.21)**, faithfully recreating Jay Pavlina's classic crossover platformer natively in modern web browsers with zero Flash dependencies.

> **Original Creator Credit:** *Super Mario Bros. Crossover* was created by **Jay Pavlina** (**Exploding Rabbit**), with v3.1.21 released on December 27, 2013. The original ActionScript 3 source code in `src/com/` and XML campaign data in `assets/documents/` are preserved under the repository's MIT `LICENSE`.

---

## Features

- **Authentic In-Stage Boot & Menu Flow (`512×480`):**
  - **Exploding Rabbit Boot Splash** (`exploding_rabbit_logo.png`) and **Disclaimer** screen flowing directly into a **Live `TitleLevel` Auto-Demo** panning across World `1-1a` with autonomous Mario gameplay and `TitleBmp` (`Ver 3.1.21`).
  - **Start Menu** with `New Game`, `Load Game` (persistent `localStorage` run state), grouped `Options`, unlockable `Level Select`, and `Links & Credits`.
  - **2×6 Character Select Grid** matching `CharacterSelectBox.as` (`Mario`, `Luigi`, `Link`, `Samus`, `Simon`, `Map Skin`, `Mega Man`, `Bass`, `Bill`, `Ryu`, `Sophia`, `Random`) with live animated sprite previews, per-hero skin cycling, and upgrade/sub-weapon switching.
  - **Grouped In-Game Options:** Organized inside the stage into `Buttons` (tabbed Keyboard & Gamepad remapping), `General` (Fullscreen, Game Boy 4-Shade filter, CRT scanlines, Tutorials), `Sound` (SFX/BGM mute toggles and volume sliders), `Skins` (per-hero skin selector & 17 map/enemy/interface packs), and `Cheats` (Konami code unlock + 8 gameplay modifiers).
- **10 Playable Retro Heroes** with authentic movement, Flash `hRect` hitboxes, skins, upgrades, and sub-weapons:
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
- **AS3-Faithful Physics, Collision & Enemy AI:**
  - `9px` overhead tile corner rounding, crouch headroom checks (preventing uncrouching into solid ceilings), single-block overhead priority, multi-row enemy wall checks, Koopa ledge checks, kicked-shell brick breaking, AABB projectile collision, and pixel-accurate `MovieClip` layer visibility (`CustomMovieClip.removeObjsFromFrames`).
  - Dynamic spawners and enemies: Goombas, Koopas, Parakoopas, Buzzy Beetles, Spike Tops, Spinies, Piranha Plants, Bloopers, Cheep-Cheeps (including Flying Cheep zones), Hammer Bros, Bullet Bill Blasters & Barrages, Lakitu Spiny droppers, Podoboos, Fire Bars, and Bowser encounters.
- **Built-in 2D Level Editor:** Paint terrain, pipes, warp destinations, `?`/hidden blocks with custom `ContainedItem` modifiers, enemies, hazards, and multiple areas per level, plus SMBC XML import/export and instant **Test Stage** playtesting saved to `localStorage`.

---

## Tech Stack

- **Frontend Framework:** React 19 + TypeScript 5.8
- **Build & Dev Server:** Vite 6
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Rendering Engine:** HTML5 Canvas 2D (`512×480` native stage, integer/pixelated scaling, AS3 `Palette.as` recoloring, Game Boy & CRT filters)
- **Audio Engine:** Web Audio API (`AudioContext` SWF-decoded SFX buffers + chiptune BGM sequencer)
- **Asset Pipeline:** Python 3 standard-library SWF/EXE extractor (`scripts/extract_smbc_assets.py`)
- **Testing:** Vitest + `jsdom` (`src/__tests__/*.test.ts`)
- **Icons:** `lucide-react`

---

## Architecture

Further engineering notes, AS3 parity audits, and verification logs live in [`docs/`](./docs/README.md).

```text
.
├── docs/                        # Architecture, AS3 parity audit, physics/sprite/menu & testing docs
├── scripts/
│   └── extract_smbc_assets.py   # Validates & extracts SWF sprites, SkinMask UVs, SFX, and XMLs
├── assets/documents/            # Original SMBC XML level packs (SMB, Lost Levels, Special)
├── src/
│   ├── App.tsx                  # Top bar, responsive 512×480 stage host, Bowser HP bar, Level Editor switch
│   ├── types.ts                 # Shared entity, tile, physics, level, cheat, and settings models
│   ├── data/
│   │   └── catalog.ts           # Hero physics/hitboxes/meta, 2×6 select grid, 17 map skin sets, themes
│   ├── engine/
│   │   ├── assets.ts            # Manifest loader, AS3 MovieClip subClip drawer, palette-swap engine
│   │   ├── levelData.ts         # SMBC XML parser, modifier filters, 8-way ground auto-tiler
│   │   ├── levels.ts            # Builds playable GameState & entity hitboxes from parsed XML areas
│   │   ├── menuState.ts         # Pure ScreenRoute state machine, Konami detector, grid nav, save/load
│   │   ├── physics.ts           # Movement, corner rounding, crouch lock, blocks, pipes, warps, goals
│   │   ├── combat.ts            # Hero weapons, sub-weapons, projectiles, shield reflection, cheats
│   │   ├── enemies.ts           # Enemy AI, shell brick-breaking, spawner zones, stomp/invincible rules
│   │   ├── effects.ts           # Floating scores, coin pops, brick debris, explosions
│   │   ├── renderer.ts          # Layered parallax, tiles, scenery, MovieClip sprites, HUD, CRT filter
│   │   ├── input.ts             # Unified keyboard + gamepad snapshot polling
│   │   └── state.ts             # Master per-frame simulation coordinator
│   ├── components/
│   │   ├── GameCanvas.tsx       # 60Hz RAF loop (TitleLevel auto-demo + gameplay) & HUD bridge
│   │   ├── InGameMenus.tsx      # All in-stage overlays (Splash, Title, Options, CharSelect, Pause, etc.)
│   │   ├── LevelEditor.tsx      # Tile/entity palette editor with XML import/export
│   │   └── PixelSpritePreview.tsx # Live animated MovieClip canvas thumbnails
│   ├── utils/
│   │   ├── audio.ts             # Extracted SFX decoder + Web Audio chiptune fallback & BGM
│   │   └── gamepad.ts           # HTML5 Gamepad API polling
│   ├── __tests__/               # Automated Vitest unit & physics/menu integration suites
│   └── com/smbc/                # Original ActionScript 3 source reference (Jay Pavlina)
└── public/assets/extracted/     # Gitignored output generated locally by `bun run extract`
```

---

## Copyrighted Assets Notice

No copyrighted sprite sheets, backgrounds, sound files, SWF binaries, or `.exe` projectors are tracked in this repository (`public/assets/`, `*.swf`, `*.exe`, and `*.zip` are excluded in `.gitignore`).

To boot the game with official sprites, tilesets, boot splash art, and extracted sound effects, you must supply your own legal copy of **Super Mario Bros. Crossover v3.1.x** (`.swf`, Windows `.exe` Flash projector, or `.zip` containing one) and run the built-in extraction script.

---

## Requirements & Setup

### Prerequisites
- **Bun** (gestor de dependencias y runtime)
- **Python** `>= 3.10` (uses standard library only — no `pip install` required)
- An authentic **Super Mario Bros. Crossover (v3.1.x)** `.swf`, `.exe`, or `.zip` file

### 1. Install Dependencies
```bash
bun install
```

### 2. Extract Game Assets
Pass the path to your SMBC `.swf`, `.exe`, or `.zip` file (or place it inside `original/` or `public/` for auto-discovery):

```bash
bun run extract -- /path/to/supermariobroscrossover.swf
```

You can verify that all manifests, sprites, sounds, and XML campaign files are intact at any time:

```bash
bun run extract:check
```

### 3. Run the Application
```bash
bun run dev
```
Open `http://localhost:3000` in your browser.

### Testing, Type-Check & Build
```bash
bun run test         # Run all unit/integration tests via Vitest + jsdom
bun run lint     # Run TypeScript check (tsc --noEmit)
bun run build    # Production Vite build into dist/
```

---

## Default Controls & Secrets

| Action | Keyboard | Standard Gamepad |
| :--- | :--- | :--- |
| Move Left / Right | `ArrowLeft` / `ArrowRight` | D-Pad Left/Right or Left Stick |
| Aim Up / Duck / Enter Pipe | `ArrowUp` / `ArrowDown` | D-Pad Up/Down or Left Stick |
| Jump / Swim / Hover | `X` (`KeyX`) | A / South (`0`) |
| Primary Attack | `Z` (`KeyZ`) | X / West (`2`) |
| Run / Fire Sub-Weapon | `Left Shift` (`ShiftLeft`) | B / East (`1`) |
| Cycle Unlocked Sub-Weapons | `Tab` | Select (`8`) |
| Pause / Confirm | `Enter` | Start (`9`) |
| Back / Cancel in Menus | `Escape` | B / Cancel |

- **Remapping:** All keyboard and gamepad bindings can be customized inside **Options → Buttons** directly on the game screen and persist to `localStorage`.
- **Konami Cheat Code:** Open **Options → Cheats**, click **Enter Cheat Code**, and press `Up Up Down Down Left Right Left Right B A` (or the equivalent mapped directional + Attack + Jump buttons) to unlock **Level Select** and toggleable cheats (`Invincible`, `Infinite Lives`, `Infinite Time`, `Infinite Ammo`, `All Weapons Pierce`, `Always Break Bricks`, `Everyone Can Stomp`, and `Water Mode`).

---

## License & Credits

- **Original Game & ActionScript 3 Source:** © 2010–2013 **Jay Pavlina** ([Exploding Rabbit](https://explodingrabbit.com/)) — licensed under the MIT License (`LICENSE`).
- **Character & Franchise IP:** Mario, Luigi, Link, and Samus (Nintendo); Mega Man and Bass (Capcom); Simon Belmont and Bill Rizer (Konami); Ryu Hayabusa (Koei Tecmo); Sophia III (Sunsoft). All rights belong to their respective owners.
- **Web Port:** Built as a React/TypeScript/Canvas re-architecture on branch `gemini/web-port`.
