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
- [ ] **5A. Engine and one level's music.**
  - [x] Track selection by area type, NES skin (`core/music.ts`, `tests/music.ts`).
  - [ ] Compile libgme to WASM. **Blocked:** no Emscripten compiler in the environment, and the user's permission to get one is needed.
  - [ ] AudioWorklet and start after the first key press (browser autoplay policy).
  - [ ] Music changes with the area.
- [ ] **5B. Effects** for Mario and enemies.
- [ ] **5C. Music** per level and skin: star, hurry, death, goal, boss.
- [ ] **5D. Volume, mute and pause.**
