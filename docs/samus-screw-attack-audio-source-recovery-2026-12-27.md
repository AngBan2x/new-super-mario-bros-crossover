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

Samus's shared flash clock now persists across Star Power and Screw Attack, matching the source's non-resetting `flashCtr`. Remaining acceptance: run the full tests, type-check/build and Chromium playback with the locally extracted catalog. The native reference render is verified; browser playback is implemented but not yet verified.

Implementation commits:
- `551cafd12c96cd747d60a55f680fe98780725f4a` — adds the third GME slot for the Metroid NSF SFX bank.
- `fd615e823287230a8222bb82523e12ac4194c84b` — loads the original Metroid NSF resource into that slot.
- `e018f4da8c751526a35d6f3e6924320672fa2f2d` — triggers the sound at the Samus flip-start transition.
- `54211c363609477ba8fc55869d0efc53655fe5db`, `12bc73ce6585f23fc2ce28c579140ad2e750d210` and `3379a4d5972b64b488675971f0d233da119f1b29` — cover tertiary-slot controls, source track/volume mapping and once-per-flip sound semantics.

The latest CI run 52138326412 passed tests, type-check, build and Playwright browser smoke. This does not verify playback of the locally extracted Metroid NSF bank.


### Local PCM render verification — 2026-12-27

The workspace currently contains `/mnt/data/samus-screw-attack-original-track-17.wav` (local artifact only; not committed). It is PCM signed 16-bit little-endian, stereo, 44,100Hz, 66,150 frames / 1.500s, peak 3,681 and RMS 1,393; 96.7% of frame positions contain non-zero samples. FFmpeg decoded the entire file with exit code 0. The runtime slot timer is 1,550ms; the PCM render itself is 1.500s. This confirms a non-silent decodable render, not subjective listening or browser/GME playback.
