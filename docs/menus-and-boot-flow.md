# Boot Flow, Title Demo & In-Game Menus

This document covers the ActionScript 3 menu parity architecture implemented in Milestone 6 across `src/engine/menuState.ts`, `src/components/InGameMenus.tsx`, `src/components/GameCanvas.tsx`, and `src/App.tsx`.

## Design Goal

In the original **Super Mario Bros. Crossover v3.1.21** Flash release, every boot screen, options category, controller remapper, skin picker, cheat menu, character portrait grid, and pause dialog lives inside the `512×480` stage itself. All outer-page option sidebars (`CharacterStats.tsx`, `GamepadMapper.tsx`, external dropdowns) were removed so the entire game runs cleanly inside the centered `512×480` viewport with a minimal single-row top bar (`Game Screen`, `Level Editor`, `Fullscreen`).

## Screen State Machine (`ScreenRoute`)

`src/engine/menuState.ts` defines the canonical route graph:

```text
  boot_logo (exploding_rabbit_logo.png, ~2.4s / skip)
      │
      ▼
  disclaimer (AS3 DisclaimerMessageBox, ~2.8s / skip)
      │
      ▼
  title (Live TitleLevel 1-1a panning auto-demo + TitleBmp Ver 3.1.21)
      │
      ▼
  start_menu
   ├── New Game ──▶ new_game (Game Mode / Campaign / Difficulty / Powerup Mode)
   │                    └── Start ──▶ char_select (2×6 AS3 CharacterSelectBox)
   │                                    └── pre_level (WORLD X-Y + Lives) ──▶ playing
   ├── Load Game ─▶ (Restores smbc_saved_run_v3 -> pre_level -> playing)
   ├── Options ───▶ options
   │                 ├── Buttons  ──▶ options_buttons (Keyboard & Gamepad tabs)
   │                 ├── General  ──▶ options_general (Fullscreen, Game Boy, CRT, Tutorials)
   │                 ├── Sound    ──▶ options_sound (SFX/BGM mute & volume sliders)
   │                 ├── Skins    ──▶ options_skins ──▶ options_char_skin / options_map_skin
   │                 └── Cheats   ──▶ options_cheats (Konami listener & toggles)
   ├── Level Select ▶ level_select (Unlocked via Cheat Code / Konami unlock)
   └── Links & Credits ▶ links
```

## Live `TitleLevel` Auto-Demo

Matching `com/smbc/level/TitleLevel.as`, the `title` route runs a live non-interactive background demo inside `<canvas>` on World `1-1a`:
- Invulnerable Mario patrols forward (`right`), clears obstacles/gaps with automatic timed jumps, and advances through the world.
- Enemies march and animate naturally in real time.
- Camera pans smoothly (`advanceTitleCamera`) until approaching the world boundary, then loops seamlessly back to `x = 0`.
- Top gameplay HUD text (`MARIO`, `WORLD`, `TIME`) is suppressed while `state.mode === 'title'` so the `TitleBmp` graphic (`embedded_127.png`), `"Ver 3.1.21"` label, and blinking `"Click screen or press any key to begin"` prompt remain authentic.

## 2×6 `CharacterSelect` Layout

`CHAR_SELECT_GRID_ORDER` in `src/data/catalog.ts` mirrors `CharacterSelectBox.as` verbatim:

| Col 0 | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 |
| --- | --- | --- | --- | --- | --- |
| `mario` | `luigi` | `link` | `samus` | `simon` | `map_skin` |
| `megaman` | `bass` | `bill` | `ryu` | `sophia` | `random` |

- `moveCharSelectGrid(idx, dir)` wraps horizontally across 6 columns and toggles cleanly between rows 0 and 1.
- Highlighting any hero renders `CharNameBox` in the bottom panel with live animated `PixelSpritePreview`, `CharSkin` quick-cycler (`←` / `→`), and `Upgrades` (`B` / `Attack` cycle).
- Clicking or confirming the **`map_skin`** cell jumps directly to `options_map_skin` with `optionsReturnTo = 'char_select'` so returning brings the player right back to character selection.

## Konami Unlock & Gameplay Cheats

In **Options → Cheats** (`options_cheats`), players can press **"Enter Cheat Code"** and input either the classic Konami key sequence (`Up Up Down Down Left Right Left Right B A`) or mapped controller actions (`up up down down left right left right attack jump`) via `advanceKonamiBuffer`.

Unlocking enables **Level Select** on `StartMenu` and activates toggleable gameplay modifiers wired directly into the simulation engine:

| Cheat Key | Effect in Engine | Module Hook |
| --- | --- | --- |
| `invincible` | Blocks enemy/hazard damage and defeats contact enemies | `physics.ts` (`damagePlayer`), `enemies.ts` |
| `infiniteLives` | Respawns player without decrementing `lives` on pit/death | `GameCanvas.tsx` |
| `infiniteTime` | Freezes the stage countdown timer (`timeLeft`) | `state.ts` (`updateGameState`) |
| `infiniteAmmo` | Prevents sub-weapon ammo consumption | `combat.ts` (`spendAmmo`) |
| `allWeaponsPierce` | Player projectiles pass cleanly through defeated targets | `combat.ts` |
| `alwaysBreakBricks` | Allows Tier 0 heroes (Small Mario/Luigi, etc.) to shatter bricks | `physics.ts`, `combat.ts` |
| `everyoneCanStomp` | Allows every hero (including Link, Bill, Samus, etc.) to stomp enemies | `enemies.ts` |
| `waterMode` | Applies underwater gravity/swim physics across non-water areas | `levels.ts`, `physics.ts` |

## Persistent Save Runs (`smbc_saved_run_v3`)

During play or from the `pause_menu`, **Save & Quit** persists `{ campaignId, levelId, character, score, coins, lives, difficulty, gameMode, powerupMode, mapSkin, savedAt }` to `localStorage`. On returning to `start_menu`, **Load Game** restores that run via `initialCarry` into `pre_level` (`WORLD X-Y` black screen) and resumes play cleanly.
