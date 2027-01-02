# Phase 6. Interface and game flow

**Status: in progress** (plan approved on 2026-12-28). Goal: the original's path (title, menus, selection, screens between levels, pause) 1:1.

## Subphases
- [x] **6A. Text and HUD** (2026-12-28, tested on 2026-12-29): the original fonts (`core/bitmapFont.ts`, `graphics/bitmapText.ts`), the `TopScreenText` HUD (`graphics/hud.ts`) and the es/en language in the pause menu. Details in [`PHASE6_LOG.md`](PHASE6_LOG.md).
- [x] **6B. Screens between levels** (2026-12-29, tested on 2026-12-29): "WORLD x-y" with lives and "TIME UP" (`InformativeBlackScreen`; `core/blackScreen.ts`).
- [x] **6C. Title and start menu** (2026-12-30, tested on 2026-12-30): `TitleLevel` and `StartMenu`; NO on game over returns here. The original's menu is "new game, load game, options, links" (quick play and level select are commented out in the AS3; this plan listed them by mistake). "load game" (6G) and "options" (6E) are grayed out; "links" is not ported.
- [x] **6D. Game options** (2026-12-30, waiting for testing): `NewGameOptionsMenu` and `DifficultySettingsMenu` (`core/newGameMenu.ts`, `core/rules.ts`). `DifficultyMenu` (5 difficulties) is dead code in the original (the plan listed it by mistake). What depends on the other characters is greyed out: Game Mode, Powerup Mode (fixed to Classic), weapons and item drop rate (Phase 7).
- [x] **6E. Pause, options and cheats:** `PauseMenu`, `OptionsMenu`, sound, graphics, character and map skins, `CheatMenu`. Delivered in three parts:
  - [x] 6E.1 Pause menu, general and sound options (2026-12-31, tested on 2027-01-02): `core/pauseMenu.ts`, `graphics/menuBox.ts`. Removes the temporary keys W, F, `[` and `]`.
  - [x] 6E.2 Skins (`GraphicsOptions`, 2026-12-31, tested on 2027-01-02): Mario and map skins with previews, hide/show, random map skin, enemy and interface skins. `core/skins.ts`, `core/gridMenu.ts`, `graphics/skinGrid.ts`. The title's "options" are enabled.
  - [x] 6E.3 Cheats (`CheatMenu`), in two batches: (a) menu, locks, code, unlocks, level select and the simple cheats (2027-01-01, tested on 2027-01-02; `core/cheats.ts`); (b) ground of bricks, all Hammer Bros and water mode (2027-01-02, tested on 2027-01-02; `core/cheatLevel.ts`).
- [ ] **6F. Character select:** `CharacterSelect` with Mario (the others arrive in Phase 7); music by character and skin.
- [ ] **6G. Save and load:** progress and settings; remove the temporary keys.

## Out of scope
Gamepad and key remapping (Phase 8). Tutorials, wiki, links and online stats are not ported for now.
