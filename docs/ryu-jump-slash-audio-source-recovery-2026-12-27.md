# Ryu Jump Slash audio source recovery — 2026-12-27

## Result

**Partially recovered; playback verification remains blocked.** The supplied original binaries do not contain a separately extractable `RyuJumpSlashSnd` audio resource, but a public extracted Crossover build exposes the compiled `GameNinjaGaiden_Nsf` bank and the exact `SFX_RyuJumpSlashSnd` cue mapping (details below). The bank header and resource relationship have been verified in-memory. The 17,600-byte payload has not yet been rendered through the port's pinned Game Music Emu build or listened to, and has not been copied into the repository. Do not alias `RyuAttackSnd`, `LinkBoomerangSnd`, or a synthesized effect and label it original.

## Source contract

The supplied original ActionScript 3 `Ryu.as` declares:

- `SN_JUMP_SLASH = SoundNames.SFX_RYU_JUMP_SLASH`
- `jumpSlashStart()` calls `SND_MNGR.playSound(SN_JUMP_SLASH)`

The web port currently calls `soundManager.playSound('ryuSlash')` in `performRyuSlash(state, true)`. That is a known audio parity mismatch; the current synthesized `ryuSlash` fallback is not evidence of the original sample.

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

The bank and cue mapping have now been found in a compiled extracted Crossover build; a second resource download is not the immediate blocker. To finish exact audio parity:

1. Verify the new browser GME SFX slot against the rendered 1.1-second reference using the repository's pinned WASM build.
2. Verify decoded sample metadata, non-silence, duration and audible output in Chromium.
3. Confirm the in-game SFX mix against the original SoundManager's global volume behavior.
4. Test attack start/end, left/right facing, enemy contact, attackable-ground contact, continuous-contact de-duplication, landing, wall-cling cancellation and damage cancellation.

Until those checks pass, report audio playback parity as incomplete.

## Scope protection

This is an evidence-only blocker record. No Ryu animation matrices, attack hitboxes, contact semantics, or runtime files were changed. No generated copyrighted audio assets were added to the repository.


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

A public repository containing an extracted Crossover SWF resource tree exposes the binary resource that was missing from the user-supplied package audit:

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

This is substantially stronger than the external catalog arithmetic: the extracted build contains both the actual NSF resource class and the Jump Slash cue declaration that references it. It identifies the bank used by that compiled Crossover build and confirms the 65-track container. GME's documented zero-based indexing means cue index 42 is the 43rd track; if the 31 music + 34 SFX catalog ordering applies to this exact bank, that is SFX 12.

### Remaining verification

The binary was retrieved through GitHub's base64 file representation and its decoded header/size were inspected in-memory. It was **not** written into the working repository or added to runtime assets in this step. The bank's identity and header are now supported by the compiled source/resource relationship, but the exact cue still needs rendering with the project's Game Music Emu configuration and listening/waveform verification. Do not mark audio playback parity complete until that render is checked.

The source repository's licensing/redistribution terms for the extracted game asset have not been established here, so do not copy this copyrighted binary into the public port repository without resolving that permission question.


## Verification session update — 2026-12-27 11:53 UTC−04:00

The recovered 17,600-byte NSF was re-reviewed against the repository's current audio pipeline. The port already pins libgme commit `579fc3b64ae20fe3c1adbd4561c44c9f222136b9`, builds a browser WASM bridge through `scripts/audio/build-libgme-wasm.sh`, and extracts embedded NSF resources from SWF `DefineBinaryData`/`SymbolClass` pairs through `scripts/extract_swf_music.py`. However, the recovered external `.bin` resource is not present in the branch's tracked original SWF input, and the current environment cannot execute the local Emscripten/Chromium pipeline. The RemoteArc local-computer tool also returned `MONTHLY_LIMIT_REACHED`; no local render or browser playback test was run. No audio runtime mapping was changed, and no binary asset was committed.


## Verification session update — 2026-12-27 12:30 UTC−04:00

The analysis runtime exposes native `libgme.so.0` and `/usr/bin/ffmpeg`, so a native NSF render is technically available once the exact 17,600-byte payload is staged there. At this checkpoint the payload is still only available through the GitHub connector's in-memory base64 response; no exact binary file exists in the analysis filesystem. The connected Desktop Commander devices report offline, so no user-PC rendering was possible. No NSF playback, waveform, duration or listening test is claimed. The immediate remaining blocker is transferring the already-identified payload into an executable analysis/runtime environment without committing or redistributing the copyrighted game asset.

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

Remaining acceptance: execute the test suite, type-check/build, and browser playback with the original extracted music catalog. The native render is verified; the new browser playback path is implemented but not yet verified in Chromium.