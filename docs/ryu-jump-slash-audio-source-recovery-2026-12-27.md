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

1. Render NSF index 42 with the repository's pinned libgme revision and compare the result against the original game's configured SFX volume and a trusted reference.
2. Verify decoded sample metadata, non-silence, duration and audible output in Chromium.
3. Map the verified resource to a dedicated `ryuJumpSlash` cue only after confirming the exact binary/version relationship and resolving asset redistribution rights.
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

This corrects the earlier framing: the authoritative source is **track 42 in the original Ninja Gaiden NSF bank**, rendered by the game's Game Music Emu path with its configured SFX volume. The source code alone does not provide the binary bank or a pre-rendered sample.

### Retrieval leads and limits

A public Ninja Gaiden NSF/NSFe catalogue is available at https://nesninja.com/game/nes/ninja-gaiden/music and a separate rip catalogue at https://www.zophar.net/music/nintendo-nes-nsf/ninja-gaiden-%5Bshadow-warriors%5D. These are candidate reference rips, not verified copies of the exact upstream `NinjaGaiden.nsf` bank. Track numbering, bank revision, emulator settings, and output must be checked before treating any extracted waveform as byte-identical or acoustically equivalent to the game's cue.

No WAV/MP3 has been recovered in this session, and no asset has been added to the runtime. Do not claim completion until the exact NSF bank (or a verified equivalent dump) is obtained, track 42 is rendered using the matching GME configuration, and the resulting sample is checked against an authoritative reference.


## Candidate track cross-reference — corrected for GME indexing (2026-12-27)

The Zophar's Domain Ninja Gaiden NSF page lists 31 numbered music tracks followed by 34 separately numbered SFX entries (SFX 1 through SFX 34). The Crossover source passes **42** as the NSF track argument. Game Music Emu documents that `gme_start_track` uses a **zero-based index** ("0 is the first track"). Therefore, if a candidate rip uses the same 31-music-then-34-SFX ordering, index 42 is the 43rd displayed entry and maps arithmetically to **SFX 12**, not SFX 11 (31 music entries + 12 effects = 43rd entry).

NES Ninja independently lists a 65-track NSFe set for Ninja Gaiden, consistent with 31 music entries plus 34 SFX entries. This is a candidate cross-reference only: it does not establish that either public rip has the same ordering or payload as Crossover's embedded `NinjaGaiden.nsf`.

References:
- Upstream Crossover source: https://github.com/JayPavlina/super-mario-bros-crossover
- Game Music Emu API: https://github.com/nevyn/game-music-emu/blob/master/gme/gme.h
- Zophar's Domain: https://www.zophar.net/music/nintendo-nes-nsf/ninja-gaiden-%5Bshadow-warriors%5D
- NES Ninja: https://nesninja.com/game/nes/ninja-gaiden/music

The earlier SFX 11 arithmetic was off by one because it treated the Crossover/GME index as 1-based. The corrected candidate is SFX 12 under the stated ordering assumption. The actual NSF bank payload remains unavailable in this session; no candidate track was rendered or waveform-compared. Do not import either candidate as the original Jump Slash cue until the exact bank (or a verified equivalent dump), track order, GME settings, and resulting audio are checked.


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
