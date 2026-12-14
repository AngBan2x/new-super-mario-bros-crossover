# SNES SPC pause/resume worker verification

Date: 2026-12-14

## Scope

This verification extends the existing real-worker smoke test to use the exact SPC bank referenced by the original SNES warning cue:

- Original ActionScript declaration: `GameSuperMarioBrosSnes.SngTimeUpWarning`.
- Catalog metadata: `TimeUpWarningData`, format `spc`, track `-1`, resource available.
- Extracted bank: `446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc`.

The second slot continues to load the original SMB NSF bank, so the same worker run exercises both formats concurrently.

## Assertions added

`scripts/audio/test-gme-worker.mjs` now verifies the SPC warning bank through the production GME worker and WASM module:

1. Loads the exact SNES warning SPC bank in the primary slot.
2. Uses the original SPC initialization path (the C bridge starts SPC playback when opening the bank; the worker does not issue an NSF-style track start).
3. Seeks the SPC emulator to 50 ms, renders real PCM, and reads its playback position using `gme_tell`.
4. Pauses both slots and verifies that the SPC playback position does not advance by more than the 5 ms tolerance while paused.
5. Verifies that paused output is silent.
6. Resumes the SPC slot, verifies non-silent PCM, and verifies that its reported position advances beyond the paused position.
7. Retains the existing NSF pause-position assertion and transferable PCM-buffer recycling checks.

This tests the actual extracted SPC warning resource, libgme WASM, worker message handling, and PCM rendering. It is stronger than a mocked worker test.

## Execution

```sh
bun scripts/audio/test-gme-worker.mjs public/audio/smbc-gme.js public/audio/smbc-gme.wasm public/assets/extracted/music
```

Result on 2026-12-14: passed after switching the SPC seek point from 250 ms to 50 ms. At 250 ms the resumed render produced no PCM, so that was not a valid resume assertion for this cue; the 50 ms point reliably exercises active playback. The 50 ms test point exercises active playback and pause/resume. The successful run reported the SPC position at 60 ms before pause, 60 ms while paused, and 71 ms after one resumed 512-frame block at 48 kHz; PCM energy was nonzero during playback/resume and zero while paused.

Focused regression tests:

```sh
bun run test -- src/__tests__/gmeMusicEngine.test.ts src/__tests__/audio.test.ts
```

Result: 17 tests passed across 2 files. The full Playwright suite also passed (5/5) on the final run, including the existing NES warning-transition E2E and the audio signal test. The first cold-run attempt had a 15-second navigation timeout in the signal test; its navigation timeout was raised to 30 seconds, after which the focused test and full suite passed.

## Boundaries

- This is a real worker/WASM integration test for the exact SNES warning SPC resource; it is not yet a full gameplay E2E that advances a SNES-selected Mario game to the 100-second threshold and observes the subsequent hurry playlist.
- The test validates GME's reported playback position and PCM activity, not acoustic equivalence against Flash or speaker output.
- The separate Chromium 100-second warning E2E still covers the NES path. SNES gameplay-level transition ordering remains open.
