# Phase 5: audio

**Status: closed on 2026-12-27** (started 2026-12-25). Goal: music and effects 1:1 with the original.

## Decisions (2026-12-25, with the user)
- **Engine:** libgme (the one the original uses, `libgme.swc`) compiled to WebAssembly, with an AudioWorklet (already decided in `ARCHITECTURE.md`). Rejected: a third-party web player (SPC/GBS coverage unchecked) and converting the music to audio when extracting assets (bigger, hard loops, another tool on Windows).
- **Order:** 5A to 5D.

## Findings
- Extracted assets: 436 console files in `music/` (371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP, 1 KSS; 28 MB) and 13 sampled sounds in `sounds/`.
- In `SoundInfo.as` many effects (coin, pipe...) are commented out; they presumably come from console files (not verified, 5B).
- `SoundManager.initiate` creates 4 libgme instances: main music, secondary music (non-main areas and star), effects and another.
- `SoundManager.changeMusic`: the song depends on the skin's game, the area type (`LevelTypes`), the star and whether time is running out ("hurry" version); a theme group from another game can change the type on `normal`, `cheepCheep` and `platform`.
- Decided exception (Blaster Master skin): music is assigned by zone type, without the per-theme list (see PHASE5_LOG L4).
- NES (`GameSuperMarioBros.createPlayList`, `SuperMarioBrosVs.nsf`, tracks from 1; libgme uses a 0-based index): overworld 1, water 2, underground and bonus 3, castle 5, coin heaven 7, intro 8; hurry 10-14 (no own version: the overworld one).

## Subphases
- [x] **5A. Engine and one level's music** (done 2026-12-25; pending test in Brave).
  - Track selection by area type, NES skin (`core/music.ts`).
  - libgme (`579fc3b`, LGPL 2.1) built to `web/public/gme/gme.wasm` (205 KB, committed) with `tools/gme/build.sh` (Emscripten 3.1.6); NSF, NSFE, GBS, SPC, SAP and KSS enabled.
  - `audio/gme.ts` (wrapper), `audio/deck.ts` (main and secondary player), `audio/musicWorklet.ts`, `audio/music.ts`; starts with the first key press or click.
  - Music changes with the area (the main one resumes), pauses with the pause menu and the hidden tab, and stops on death, on the flag pole and on game over (those songs are 5C). It goes on while the bridge breaks, and taking the axe plays the castle fanfare (track 6). Every skin hears the NES music. Fixed volume 0.6.
  - Tests `tests/music.ts`, `tests/gme.ts`. Problems: [`PHASE5_LOG.md`](PHASE5_LOG.md).
- [x] **5B. Effects** for Mario and enemies (done 2026-12-26; pending test in Brave).
  - The game logic only records names in `GameState.sfx` (`core/sfx.ts`); `audio/sfx.ts` plays them. As in the original, each console effect is rendered once into a buffer; an effect cuts itself off and plays once per frame.
  - 18 tracks of `SuperMarioBrosVs.nsf` and 2 ADPCM samples from the SWF (bridge and time tally, `core/adpcm.ts`). Volume relative to the music as in the original.
  - Pausing no longer suspends the audio (its effect must be heard); the music stops in the worklet.
  - Tests `tests/sfx.ts`, `tests/gme.ts`. Not in 5B: death, goal and hurry songs (5C), fireworks (not ported) and other characters' and skins' sounds.
- [x] **5C. Music** per level and skin (done 2026-12-26; pending test in Brave).
  - `tools/extract_music.py` builds `data/musicTables.json` from `Game*.as` and `BmdInfo.as`: 17 skins, with their songs by area type, theme, hurry version and jingles.
  - Each skin plays its stage's game (the original's "Music: Map" option).
  - Star (ends before the invincibility does), 99 s warning and hurry version, boss and final boss, death, game over (4.5 s), course clear (the level waits for the song) and castle.
  - Tests `tests/music.ts`. Pending: music type selector (8/16-bit, GB, per character), which comes with the menus.
- [x] **5D. Volume, mute and pause** (done 2026-12-27; pending test in Brave).
  - As in the original (`SoundOptions`): music and effect switches in the pause menu, saved in `smbc.settings`. No volume sliders or mute key (they would be post-port improvements).
  - Original volumes: master 75 (`audio/context.ts`), effects 55, music at each song's volume.
  - Pause already stopped the music (5B).
