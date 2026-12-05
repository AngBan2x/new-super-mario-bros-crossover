# Progress report — 2026-12-05

## Sophia audio: original compiled samples recovered

Investigated all SWF builds contained in the two user-provided archives, including LZMA decompression of the 2.1.11 ZWS file. The 1.2.03 Trilogy build contains the exact named exports SophiaHoverSnd (ID 1906), SophiaLandSnd (ID 1941), and SophiaJumpSnd (ID 1955). Extracted and validated candidates: hover retained as original MP3; jump and land decoded from SWF ADPCM to PCM WAV. The AS3 SoundInfo declarations independently confirm hover is a loop and jump/land are one-shots.

Version boundary: the 3.1.21 SWF contains zero DefineSound tags; 2.1.11 contains 12 generic sounds but no Sophia audio; Offline 4.0 contains 13 sounds but no Sophia audio. Thus the 1.2.03 files are authentic named Sophia samples, but equivalence to 3.1.21 has not been proven. They are staged outside the repository and were not wired into runtime to avoid silently claiming cross-version 1:1 parity.

Detailed evidence, codecs, durations, hashes, and reproduction notes: docs/sophia-audio-recovery-2026-12-05.md.

## Current validation and repository state

This is a documentation/evidence-only update; runtime code and gameplay behavior were not changed. Existing test/build results from the prior code commits remain the latest verified runtime results; no new runtime test claim is made here.

## Next work

1. Compare the recovered 1.2.03 cues against any target-version sound bank if one can be found.
2. If no 3.1.21 bank exists, explicitly adopt the recovered named samples as the best available reference, then add dedicated Sophia jump/land cues and correctly managed looping hover playback with regression tests.
3. Continue the separate Sophia surface/animation parity audit; no claim of complete 1:1 parity is made.
