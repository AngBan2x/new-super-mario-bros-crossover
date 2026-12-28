# Ryu Jump Slash audio source recovery — 2026-12-27

## Result

**Recovered from the supplied executable; browser acceptance remains pending.** The original SWF contains the 17,600-byte `GameNinjaGaiden_Nsf` bank as `DefineBinaryData` character 858, and its ActionScript includes the exact `SFX_RyuJumpSlashSnd` cue. The bank has been rendered through native libgme at the verified GME index. The port now has a dedicated GME SFX path that uses the extracted bank when the music catalog is available. Do not alias `RyuAttackSnd` or `LinkBoomerangSnd` as the original cue.

## Source contract

The supplied original ActionScript 3 `Ryu.as` declares:

- `SN_JUMP_SLASH = SoundNames.SFX_RYU_JUMP_SLASH`
- `jumpSlashStart()` calls `SND_MNGR.playSound(SN_JUMP_SLASH)`

The web port calls `soundManager.playSound('ryuSlash')` in `performRyuSlash(state, true)`. That cue now prefers the recovered NSF bank through a dedicated GME SFX engine and retains the synthesized fallback only when the original music catalog is unavailable.

## Binary inventory checked

The following user-supplied SWF builds were parsed at the SWF tag level. `DefineSound` tags and exported/symbol-linked sound classes were enumerated; the 2.1.11/offline builds contain the `SFX_RYU_JUMP_SLASH` / `RyuJumpSlashSnd` identifier strings in their ActionScript constant pools, but do not export a corresponding embedded sound class or provide a matching `DefineSound` resource.

| Build | DefineSound tags | Finding |
|---|---:|---|
| Offline executable's embedded SWF (v14) | 13 | IDs 287–299; exported sound classes include Link, Samus, Bill and game UI sounds, not `RyuJumpSlashSnd`. |
| Trilogy 2.1.11 | 12 | Includes Ryu code and Jump Slash identifiers, but no exported `RyuJumpSlashSnd` sound class. |
| Trilogy 1.2.03 | 84 | Contains older `RyuAttackSnd`, `RyuJumpSnd`, damage and throw sounds; no Jump Slash identifier/clip. This is not a valid substitute. |
| Trilogy 3.1.21 | 0 | This build has no Ryu implementation. |

The offline SWF also has 499 `DefineBinaryData` tags; their payloads were checked for common standalone WAV/Ogg/MP3/FLAC signatures. No matching audio file was found. This is not proof that no external/remote asset bank ever existed; it establishes that the provided package is insufficient to recover the exact sample.

## Input fingerprints

SHA-256:

- Offline embedded SWF: `978d4a9b07d5b08256efff194717239339b546007053da0b9b66e973ccd6045c`
- Trilogy 1.2.03 SWF: `dde1b7a8ffb1e1807f1e8fc135a7fd5120b8ca28ef11e2f4e4b5cdc4feae93e9`
- Trilogy 2.1.11 SWF: `c5af145b9774dbc3268bee4c0c91d25fa429cd45c23ffc2c741ca0c214fa03de`
- Trilogy 3.1.21 SWF: `ecf7c70cbf8dfad43c092f247e2b16dff67272bd092d184eb062089c6d9e5163`
- Supplied executable: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`

## Remaining verification work

The bank and cue mapping have now been verified in the supplied executable and the extracted public build. The native render and runtime mapping are implemented. Remaining acceptance:

1. Verify the browser GME SFX slot against the rendered 1.1-second reference using the repository's pinned WASM build.
2. Verify decoded sample metadata, non-silence, duration and in-game SFX mix in Chromium.
3. Confirm the original SoundManager's global SFX volume behavior.
4. Test attack start/end, left/right facing, enemy contact, attackable-ground contact, continuous-contact de-duplication, landing, wall-cling cancellation and damage cancellation.

Until those checks pass, report audio playback parity as incomplete.

## Scope protection

This is an evidence and implementation record. No original NSF/WAV audio asset was committed; the runtime resolves the user's locally extracted music bank.


## External source-code trace — exact bank and track (2026-12-27)

A further check against the public upstream ActionScript source narrows the missing resource to an emulated NSF cue, not a standalone WAV/MP3:

- Upstream repository: https://github.com/JayPavlina/super-mario-bros-crossover
- `src/com/smbc/data/SoundNames.as` defines `SFX_RYU_JUMP_SLASH` as the sound key `RyuJumpSlashSnd`.
- `src/com/smbc/sound/MusicInfo.as` embeds the bank from `../assets/audio/seq/nsf/NinjaGaiden.nsf`.
- The same file maps `SFX_RyuJumpSlashSnd` to `[NinjaGaidenNsf, NSF, 42, VOL_NINJA_GAIDEN_SFX, 0, BT_SFX, 0, 0, null]`.
- `src/com/smbc/characters/Ryu.as` calls `SND_MNGR.playSound(SN_JUMP_SLASH)` from the Jump Slash start path.
- The upstream repository description states that graphics and sound assets are not included. The source tree contains the embed declaration, but not the referenced NSF payload.

The authoritative ActionScript value is **source track 42 in the original Ninja Gaiden NSF bank**, with `VOL_NINJA_GAIDEN_SFX = 110`. `MusicInfo.TRACK_OFFSET = -1`, and `SoundManager.playMusic()` adds that offset before calling `gme_start_track`; the actual GME index is therefore **41**. The original executable supplied in this project contains the exact bank, as recorded in the recovery update below.

### Retrieval leads and limits

A public Ninja Gaiden NSF/NSFe catalogue is available at https://nesninja.com/game/nes/ninja-gaiden/music and a separate rip catalogue at https://www.zophar.net/music/nintendo-nes-nsf/ninja-gaiden-%5Bshadow-warriors%5D. These are candidate reference rips, not verified copies of the exact upstream `NinjaGaiden.nsf` bank. Track numbering, bank revision, emulator settings, and output must be checked before treating any extracted waveform as byte-identical or acoustically equivalent to the game's cue.

The exact NSF bank has been recovered from the supplied executable and rendered at GME index 41. The port now has a dedicated GME SFX playback path that loads the extracted bank from `music-catalog.json`; browser playback and visual/audio acceptance remain pending. No original NSF or rendered WAV has been committed to the public repository.


## Candidate track cross-reference — corrected for ActionScript offset (2026-12-27)

The Zophar's Domain catalogue lists 31 music tracks followed by 34 SFX entries. The ActionScript source declares track value 42, but `MusicInfo.TRACK_OFFSET = -1` is applied by `SoundManager` before GME playback. Therefore the GME index is 41, the 42nd displayed entry. If the catalogue ordering applies to this exact bank, that ordinal corresponds to **SFX 11** (31 music entries + 11 effects). This SFX label remains a catalogue cross-reference, not a replacement for the authoritative ActionScript track value and offset.
## Recovered embedded NSF bank from a compiled Crossover build — 2026-12-27

A public repository containing an extracted Crossover SWF resource tree exposes a second copy of the bank recovered from the supplied executable:

- Repository: https://github.com/StShAzzy/SuperMarioBrosCrossover
- Commit: `cc5e068307e290e46a646d86e1df4cd0a14a2cee`
- Extracted resource: `binaryData/SWFInsideBinary/binaryData/[0]/binaryData/858_com.explodingRabbit.cross.games.GameNinjaGaiden_Nsf.bin`
- Git blob SHA-1: `eae33a8e47216da060e6f875f5575c63760f1c0e`
- Decoded payload size: **17,600 bytes**
- NSF header: magic `NESM\x1A`, version 1, **65 songs**, starting song 1
- Header metadata: title `Ninja Gaiden`; artist `More Yamasan, B. Hasake`; copyright `1989 Tecmo Ltd.`

The same extracted source tree establishes the class-to-resource relationship:

1. `GameNinjaGaiden.as` declares `public const Nsf:Class = GameNinjaGaiden_Nsf`.
2. The extracted binary is named `GameNinjaGaiden_Nsf.bin`, matching that compiled resource class.
3. Extracted `MusicInfo.as` declares `NinjaGaidenNsf:Class = Games.ninjaGaiden.Nsf`.
4. That same `MusicInfo.as` declares `SFX_RyuJumpSlashSnd` using `[NinjaGaidenNsf, NSF, 42, VOL_NINJA_GAIDEN_SFX, 0, BT_SFX, 0, 0, null]`.

This is substantially stronger than the external catalog arithmetic: the extracted build contains both the actual NSF resource class and the Jump Slash cue declaration that references it. It identifies the bank used by that compiled Crossover build and confirms the 65-track container. `MusicInfo.TRACK_OFFSET = -1` converts the declared source track 42 to GME index 41, the 42nd track; if the 31 music + 34 SFX catalog ordering applies to this exact bank, that is SFX 11.

### Remaining verification

The bank was subsequently extracted directly from the supplied EXE and rendered with native libgme at GME index 41. The new runtime path loads the bank from the extracted music catalog; browser playback acceptance remains pending.

The source repository's licensing/redistribution terms for the extracted game asset have not been established here, so do not copy this copyrighted binary into the public port repository without resolving that permission question.


## Verification session update — 2026-12-27 11:53 UTC−04:00

The recovered 17,600-byte NSF was re-reviewed against the repository's current audio pipeline. The port already pins libgme commit `579fc3b64ae20fe3c1adbd4561c44c9f222136b9`, builds a browser WASM bridge through `scripts/audio/build-libgme-wasm.sh`, and extracts embedded NSF resources from SWF `DefineBinaryData`/`SymbolClass` pairs through `scripts/extract_swf_music.py`. However, the recovered external `.bin` resource is not present in the branch's tracked original SWF input, and the current environment cannot execute the local Emscripten/Chromium pipeline. The RemoteArc local-computer tool also returned `MONTHLY_LIMIT_REACHED`; no local render or browser playback test was run. No audio runtime mapping was changed, and no binary asset was committed.


## Verification session update — 2026-12-27 12:30 UTC−04:00

The analysis runtime exposes native `libgme.so.0` and `/usr/bin/ffmpeg`. The exact NSF was subsequently extracted from the supplied EXE, staged in the analysis filesystem and rendered successfully. The connected Desktop Commander device remained offline; no user-PC browser playback test was possible.

## Original executable recovery and playback — 2026-12-27 12:48 UTC−04:00

The supplied `supermariobroscrossover.exe` was parsed as an embedded FWS v14 movie. Its SWF `DefineBinaryData` tag **858** contains the `NESM\x1A` resource named by `SymbolClass` as `com.explodingRabbit.cross.games.GameNinjaGaiden_Nsf`. The payload is 17,600 bytes, SHA-256 `dbff6199418a16712d6b427995bc1b8b9076c5914b7a40d632959fbd12e70188`, Git blob SHA-1 `eae33a8e47216da060e6f875f5575c63760f1c0e`. That Git blob SHA-1 exactly matches the independently recovered extracted-build payload; both copies are byte-identical.

The original SWF also contains the ActionScript strings `SFX_RyuJumpSlashSnd`, `NinjaGaidenNsf` and `VOL_NINJA_GAIDEN_SFX`. Upstream `MusicInfo.as` maps the cue to source track 42 and volume 110; `MusicInfo.TRACK_OFFSET = -1`, and `SoundManager.as` adds that offset before `gme_start_track`. The verified GME index is therefore **41** (the 42nd track), not 42.

The exact original bank was opened with native libgme at 44,100 Hz and GME index 41. The render contains non-zero PCM through approximately 0.908 seconds; a 1.1-second stereo WAV reference was generated at the source's 110% bank volume. It is available in this session as `/mnt/data/ryu-jump-slash-original-track-42.wav` (194,084 bytes). This verifies NSF decoding and non-silent PCM, not subjective listening or browser playback acceptance.

### Port integration

The port now resolves the bank from `music-catalog.json` by the exact `GameNinjaGaiden_Nsf` SymbolClass and uses a dedicated GME engine instance for emulated SFX, separate from the BGM engine. It starts ActionScript track 42 (the existing `toGmeTrackIndex` applies the -1 offset), applies source volume 110 against the user's SFX slider, and pauses the SFX slot after 1,100ms. If the extracted bank/catalog is unavailable, the synthesized fallback remains available. The original NSF/WAV payload is not committed to the public repository; extraction remains from the user-provided original binary.

Implementation commits:
- `93d79bad51b07a3f73a696ee4b5481594896ae5d` — add original Ryu Jump Slash playback through a dedicated GME SFX engine.
- `048c4f5c02b1986e44de33fbca325fe7af40a733` — test the source NSF volume mapping.
- `ca2908ea7444d086a23adfa5cfa051ca7223d3be` — test source track 42 to GME index 41.
- `5cd008d54f58503fb8f6a5de19ec7a193dad6701` and `846b62cb3ffa8bee667420a04a52ab8014e7fb55` — preserve original 110% source SFX gain in the GME worker.
- `c4bfcc41575c58a9cf627c89d57250a7b36644ca` — update gain regression for the original 110% volume.

CI run 52159263651 passed the test suite, type-check, build and Playwright browser smoke. Remaining acceptance is specifically the original audio path: extract the user's EXE locally with `npm run audio:extract:exe`, build the GME WASM worker, and verify audible playback in Chromium. The native render is verified; browser playback with the original bank is not yet verified.
### Reproducing the extraction locally

Place the original executable at `original/supermariobroscrossover.exe`, then run `npm run audio:extract:exe` to extract SWF music resources, rebuild `music-catalog.json` and regenerate the skin/music map. Run `npm run audio:build` to build the pinned GME WASM worker. The `ryuSlash` cue resolves `GameNinjaGaiden_Nsf` by SymbolClass and plays ActionScript track 42 (GME index 41). Generated NSF/catalog files remain local build artifacts and are not committed.


### Local PCM render verification — 2026-12-27

The workspace currently contains `/mnt/data/ryu-jump-slash-original-track-42.wav` (local artifact only; not committed). Container inspection confirms PCM signed 16-bit little-endian, stereo, 44,100Hz, 48,510 frames / 1.100s, peak 7,188 and RMS 1,742; 82.9% of frame positions contain non-zero samples. FFmpeg decoded the entire file with exit code 0. This confirms a non-silent decodable native render with the expected 1,100ms cue duration; it does not prove subjective listening or browser/GME playback.
