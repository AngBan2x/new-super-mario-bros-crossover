# Samus Screw Attack — original audio recovery (2026-12-27)

## Source mapping

The original `Samus.flipStart()` plays `SN_SCREW_ATTACK` once when `SAMUS_SCREW_ATTACK` is active and `screwAttackedAlready` is false. The cue `SoundNames.SFX_SAMUS_SCREW_ATTACK` maps in `MusicInfo.as` to:

- Bank: `MetroidNsf`.
- ActionScript source track: **17**.
- Source volume: `VOL_METROID_SFX = 160`.
- `MusicInfo.TRACK_OFFSET = -1`, so the GME index is **16**.

Source references:
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/characters/Samus.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/sound/MusicInfo.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/data/SoundNames.as

## Recovery from the supplied executable

The original executable contains the Metroid NSF bank in SWF `DefineBinaryData` character ID **708**, symbol-linked to `com.explodingRabbit.cross.games.GameMetroid_Nsf`.

- NSF v1, 255 tracks, title `Metroid`.
- Artist: `Hirokazu "Hip" Tanaka`.
- Copyright: `1986 Nintendo`.
- Payload size: **24,704 bytes**.
- SHA-256: `36a3a425b49dd3f5ab58d5e4653eea88bbbd0b03e3a39877b871e8b9cafd9dde`.
- Git blob SHA-1: `77e43c2a19b82d21a4d1d38545c415b8b37644a1`.

The bank was opened with native libgme at 44,100 Hz and GME index 16. The render contains non-zero PCM through approximately **1.452 seconds**. A 1.5-second stereo WAV reference was generated at the source bank volume 160; it is available in this session as `/mnt/data/samus-screw-attack-original-track-17.wav` (264,644 bytes). This verifies NSF decoding and non-silent PCM, not subjective listening or browser playback acceptance.

## Port integration

The port now triggers `samusScrewAttack` when the source-equivalent Samus flip-start transition activates with the Screw Attack upgrade. The dedicated emulated-SFX GME engine loads `GameMetroid_Nsf` into its tertiary slot, plays ActionScript track 17 (GME index 16), applies source volume 160 against the user's SFX slider, and pauses the slot after 1,550ms. The source sound is played even when star power is active, matching `Samus.flipStart()`; the palette-flash state remains independently gated by star power.

No original NSF or WAV payload is committed to the public repository. Place the original executable at `original/supermariobroscrossover.exe`, run `npm run audio:extract:exe`, then `npm run audio:build` to regenerate local resources and the pinned GME WASM worker.

Remaining acceptance: run the full tests, type-check/build and Chromium playback with the locally extracted catalog. The native reference render is verified; browser playback is implemented but not yet verified.
