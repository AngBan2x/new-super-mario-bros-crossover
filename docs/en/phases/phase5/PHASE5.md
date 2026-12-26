# Phase 5: audio

**Status: in progress (started 2026-12-25).** Goal: music and effects 1:1 with the original.

## Decisions (2026-12-25, with the user)
- **Engine:** libgme (the one the original uses, `libgme.swc`) compiled to WebAssembly, with an AudioWorklet (already decided in `ARCHITECTURE.md`). Rejected: a third-party web player (SPC/GBS coverage unchecked) and converting the music to audio when extracting assets (bigger, hard loops, another tool on Windows).
- **Order:** 5A to 5D.

## Findings
- Extracted assets: 436 console files in `music/` (371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP, 1 KSS; 28 MB) and 13 sampled sounds in `sounds/`.
- In `SoundInfo.as` many effects (coin, pipe...) are commented out; they presumably come from console files (not verified, 5B).
- `SoundManager.initiate` creates 4 libgme instances: main music, secondary music (non-main areas and star), effects and another.
- `SoundManager.changeMusic`: the song depends on the skin's game, the area type (`LevelTypes`), the star and whether time is running out ("hurry" version); a theme group from another game can change the type on `normal`, `cheepCheep` and `platform`.
- NES (`GameSuperMarioBros.createPlayList`, `SuperMarioBrosVs.nsf`, tracks from 1; libgme uses a 0-based index): overworld 1, water 2, underground and bonus 3, castle 5, coin heaven 7, intro 8; hurry 10-14 (no own version: the overworld one).

## Subphases
- [x] **5A. Engine and one level's music** (done 2026-12-25; pending test in Brave).
  - Track selection by area type, NES skin (`core/music.ts`).
  - libgme (`579fc3b`, LGPL 2.1) built to `web/public/gme/gme.wasm` (205 KB, committed) with `tools/gme/build.sh` (Emscripten 3.1.6); NSF, NSFE, GBS, SPC, SAP and KSS enabled.
  - `audio/gme.ts` (wrapper), `audio/deck.ts` (main and secondary player), `audio/musicWorklet.ts`, `audio/music.ts`; starts with the first key press or click.
  - Music changes with the area (the main one resumes), pauses with the pause menu and the hidden tab, and stops on death and level end (those songs are 5C). Every skin hears the NES music. Fixed volume 0.6.
  - Tests `tests/music.ts`, `tests/gme.ts`. Problems: [`PHASE5_LOG.md`](PHASE5_LOG.md).
- [ ] **5B. Effects** for Mario and enemies.
- [ ] **5C. Music** per level and skin: star, hurry, death, goal, boss.
- [ ] **5D. Volume, mute and pause.**
