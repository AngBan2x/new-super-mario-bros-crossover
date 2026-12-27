# Ryu Fire Dragon Ball — original audio recovery (2026-12-27)

## Source mapping

The original ActionScript source defines the cue as `SoundNames.SFX_RYU_FIRE_DRAGON_BALL` (the sound class identifier is spelled `SFX_RyuFireDrgonBallSnd` in `MusicInfo.as`). Its `MusicInfo` entry is backed by `NinjaGaiden2Nsf`, source track **69**, and `VOL_NINJA_GAIDEN_2_SFX = 110`.

`MusicInfo.TRACK_OFFSET = -1`; `SoundManager.playMusic()` adds this offset before calling `gme_start_track`. The correct GME index is therefore **68**, not 69.

Source references:
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/data/SoundNames.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/sound/MusicInfo.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/projectiles/RyuProjectile.as

## Recovery from the supplied executable

The original `supermariobroscrossover.exe` contains the bank in SWF `DefineBinaryData` character ID **522**, symbol-linked to `com.explodingRabbit.cross.games.GameNinjaGaiden2_Nsf`.

- NSF v1, 84 tracks, title `Ninja Gaiden 2`.
- Artist: `S. Kajiya, Mayu, Miya`.
- Copyright: `1990 Tecmo`.
- Payload size: **32,896 bytes**.
- SHA-256: `2e3b03c5f63cecaafd4dadb9661d216a4a85758729e1938509171f045e0abd8b`.
- Git blob SHA-1: `14b1422c34585144e0a9fa52ebfe29cc00f7007e`.

The exact original bank was opened with native libgme at 44,100 Hz and GME index 68. The render contains non-zero PCM through approximately **0.699 seconds**. A 1.25-second stereo WAV reference was generated with the source bank volume 110; it is available in this session as `/mnt/data/ryu-fire-dragon-ball-original-track-69.wav` (220,544 bytes). This verifies NSF decoding and non-silent PCM, not subjective listening or browser playback acceptance.

## Port integration

The port's dedicated Ryu NSF SFX GME engine now loads the `GameNinjaGaiden2_Nsf` bank into its secondary slot. On `fire_dragon_ball` projectile creation, the engine plays ActionScript track 69 (GME index 68), applies the source volume 110 against the user's SFX slider, and pauses the slot after 850ms. If the extracted bank/catalog is unavailable, a synthesized fallback is used. Jump Slash uses the same engine's primary slot and its separate Ninja Gaiden NSF bank.

No original NSF or WAV payload is committed to the public repository. To regenerate the local catalog from the user's original executable, place it at `original/supermariobroscrossover.exe`, run `npm run audio:extract:exe`, then `npm run audio:build`.

Remaining acceptance: run the full tests, type-check/build and Chromium playback with the locally extracted catalog. The native reference render is verified; browser playback is implemented but not yet verified.

Implementation commits:
- `4afa9c39cafea382903452061fc067131fa5635d` — load the original Ninja Gaiden 2 NSF cue into the dedicated SFX engine's secondary slot.
- `959e2019f5d3b68aebe9242bf307f8c494778a2a` — trigger the cue when the Fire Dragon Ball projectile is created.
- `adb4a5eafd0f4f274529a3ed7ec504510c9f1b2b` and `7c9fe47b470d5f6e216185ff233433a1d71f24c3` — cover both Ryu NSF track offsets and source cue metadata.
- `c142c186045687c1c97359f8baec0cc5d29510a0` — update the cross-character parity ledger.

The latest CI run 52159263651 passed tests, type-check, build and Playwright browser smoke. This does not verify playback of the locally extracted Ninja Gaiden 2 NSF bank.


### Local PCM render verification — 2026-12-27

The workspace currently contains `/mnt/data/ryu-fire-dragon-ball-original-track-69.wav` (local artifact only; not committed). It is PCM signed 16-bit little-endian, stereo, 44,100Hz, 55,125 frames / 1.250s, peak 7,664 and RMS 1,844; 55.7% of frame positions contain non-zero samples. FFmpeg decoded the entire file with exit code 0. The runtime cue is intentionally configured to stop the GME slot after 850ms; the reference WAV is the full 1.250s render. This confirms a non-silent decodable render, not subjective listening or browser/GME playback.
