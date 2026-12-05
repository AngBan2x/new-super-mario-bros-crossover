# Sophia hover-loop seam regression — 2026-12-05

## Finding

The hover cue is a 1.3-second MP3 recovered from the named `SophiaHoverSnd` export in the supplied 1.2.03 SWF. It was decoded and played with `AudioBufferSourceNode.loop = true`. The source node was idempotent and did not restart each physics frame, but looping the decoded MP3 buffer at its raw end/start boundary could expose a codec/sample discontinuity as an audible cut between repetitions.

## Correction

During SFX preload, only `SophiaHoverSnd` is prepared as a seamless loop: a 40 ms tail-to-head crossfade is rendered into a new `AudioBuffer`, shortening the loop by the overlap. The runtime still uses one persistent looping source, keeps its existing volume handling, and stops it when Sophia exits hover. Other one-shot buffers are not modified.

## Regression coverage and limits

`audio.test.ts` verifies the crossfade sample ordering, loop length, and safe behavior for zero-length overlap. Full test suite: 9 files, 385 tests passing; TypeScript and production build passed. Browser listening verification is still required; the sample's 1.2.03 provenance does not establish equivalence to the 3.1.21 target audio bank.
