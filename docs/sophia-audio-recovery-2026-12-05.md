# Sophia audio recovery from compiled SWFs — 2026-12-05

## Scope

Recover the original named Sophia jump, landing, and hover cues from the user-supplied Trilogy and Offline archives. Do not treat an asset from an older game build as proven 3.1.21 audio.

## SWF inventory

| Artifact | Container | SWF version | DefineSound tags | Sophia sound exports |
|---|---|---:|---:|---|
| Trilogy / Super Mario Bros Crossover 1.2.03.swf | CWS (zlib) | 10 | 84 | Yes |
| Trilogy / Super Mario Bros Crossover 2.1.11.swf | ZWS (LZMA) | 14 | 12 | No |
| Trilogy / Super Mario Bros. Crossover 3.1.21.swf | FWS | 17 | 0 | No |
| Offline / super_mario_bros_crossover.swf | FWS | 14 | 13 | No |

The 2.1.11 archive member was LZMA-decompressed before parsing. Its 12 sounds are generic game/character cues; none is exported as a Sophia cue. The 3.1.21 SWF has no DefineSound tags. The Offline 4.0 SWF's 13 sounds likewise have no Sophia audio exports.

## Exact named samples recovered from 1.2.03

The 1.2.03 SWF contains these ExportAssets names, mapped to DefineSound IDs:

| Symbol | Character ID | SWF codec | Decoded properties |
|---|---:|---|---|
| SophiaHoverSnd | 1906 | MP3 | 22,050 Hz, mono; MP3 stream 1.300 s |
| SophiaLandSnd | 1941 | SWF ADPCM | 22,050 Hz, mono; decoded PCM 0.049615 s |
| SophiaJumpSnd | 1955 | SWF ADPCM | 22,050 Hz, mono; decoded PCM 0.196100 s |

Extraction was performed by parsing SWF tag 14 (DefineSound) and the corresponding ExportAssets symbol names. Hover was retained as its original MP3 frame stream (excluding the SWF MP3 seek-sample prefix). Jump and land were decoded from SWF ADPCM to 16-bit PCM WAV with FFmpeg's adpcm_swf decoder. All three files were successfully probed after extraction.

Candidate asset SHA-256:
- SophiaHoverSnd.mp3: cc88e03de4c9f0b9d8d370a97f7613725c18f9502bfa48006dec9a4865efea04
- SophiaLandSnd.wav: 933afd1a3e116c00a08e2e1f0663288fe87c91fa8c8d86770f4af9afe496b0ea
- SophiaJumpSnd.wav: 9e0b2853ce21505febcbb2506021fcce554fe1ed730da446a7f0b6dc3c368a13

## Source-code cross-check

src/com/smbc/sound/SoundInfo.as contains the matching symbol declarations (currently commented):
- SophiaHoverSnd is classified as LoopingSoundEffect, level 10.
- SophiaJumpSnd is classified as SoundEffect, level 20.
- SophiaLandSnd is classified as SoundEffect, level 20.

Sophia.as references the corresponding cues for jump, land, and hover. The web port currently lacks these three dedicated cues; it uses generic jump for Sophia and has no dedicated land/hover playback.

## Fidelity boundary and decision

The named samples are genuine Sophia sounds from the supplied 1.2.03 compiled game, not guesses or synthesized replacements. However, the supplied 3.1.21 SWF has no embedded sounds, and the 2.1.11/Offline 4.0 artifacts do not provide these named exports. Therefore byte-for-byte or perceptual equivalence with the 3.1.21 target has not been established.

The extracted files are preserved as recovery candidates outside the repository for now. Do not silently label them as verified 3.1.21 assets. Before runtime integration, compare them against the target-version sound bank if it becomes available, or explicitly accept the 1.2.03 provenance as the best available source. When integrated, hover must be started/stopped as a loop according to Sophia's hover state; it must not be replayed as a one-shot on every frame.

## Reproduction

1. Read the Trilogy ZIP member Super Mario Bros Crossover Trilogy/Super Mario Bros Crossover 1.2.03.swf.
2. Decompress the CWS body.
3. Parse ExportAssets (tag 56) and DefineSound (tag 14).
4. Resolve IDs by the exact symbols above.
5. Preserve the MP3 frame data for hover; decode SWF ADPCM for jump and land.
