# Phase 6. Interface and game flow

**Status: in progress** (plan approved on 2026-12-28). Goal: the original's path (title, menus, selection, screens between levels, pause) 1:1.

## Subphases
- [x] **6A. Text and HUD** (2026-12-28, tested on 2026-12-29): the original fonts (`core/bitmapFont.ts`, `graphics/bitmapText.ts`), the `TopScreenText` HUD (`graphics/hud.ts`) and the es/en language in the pause menu. Details in [`PHASE6_LOG.md`](PHASE6_LOG.md).
- [x] **6B. Screens between levels** (2026-12-29, awaiting the user's test): "WORLD x-y" with lives and "TIME UP" (`InformativeBlackScreen`; `core/blackScreen.ts`).
- [ ] **6C. Title and start menu:** `TitleLevel`, `StartMenu` (quick play, new game, level select); NO on game over returns here.
- [ ] **6D. Game options:** `NewGameOptionsMenu`, `DifficultyMenu` (5 difficulties; the port has 3), `DifficultySettingsMenu`.
- [ ] **6E. Pause, options and cheats:** `PauseMenu`, `OptionsMenu`, sound, graphics, character and map skins, `CheatMenu`.
- [ ] **6F. Character select:** `CharacterSelect` with Mario (the others arrive in Phase 7); music by character and skin.
- [ ] **6G. Save and load:** progress and settings; remove the temporary keys.

## Out of scope
Gamepad and key remapping (Phase 8). Tutorials, wiki, links and online stats are not ported for now.
