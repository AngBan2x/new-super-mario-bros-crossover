# 100-second warning transition: end-to-end verification

Date: 2026-12-14

## Scope

The existing audio E2E only asserted that the GME AudioWorklet emitted a non-silent signal. This follow-up adds a real-browser test for the 100-second warning sequence and the pause/resume lifecycle.

## Test behavior

`e2e/audio.spec.ts` now includes a second scenario that:

1. Starts a Mario game in Chromium.
2. Advances the game's animation-frame timestamp by the engine's supported maximum frame delta (45 ms) per rendered frame, so the gameplay countdown reaches 100 seconds without waiting for the full in-game duration.
3. Observes GME worker messages through test-only Playwright instrumentation.
4. Confirms that the NES warning cue is started (original track 9, translated to GME index 8).
5. Waits for the worker's actual `track-ended` message for the primary slot.
6. Confirms that a subsequent primary-slot track is started only after that end event, and that it is not the warning cue.

The test does not synthesize or inject a `track-ended` event. It observes the worker's real playback lifecycle. The worker is wrapped only inside Playwright's `page.addInitScript`. The test also sends a brief Enter key event immediately after the warning start to pause at a deterministic point, then resumes through Playwright keyboard input.

## Root cause and correction

The first pause/resume run exposed a worker error: `SoundManager` pauses the opposite music slot after starting a track, even when that slot has no loaded bank. The worker rejects commands for unloaded slots; its error callback then cleared the active song keys and active slot, so resuming appeared to require a fresh start. `GmeMusicEngine.pause()` and `resume()` now skip slots absent from `loadedSlots`. A focused unit test covers both unloaded and loaded slots, and the E2E asserts that no worker error occurs and the warning track is started exactly once.

## Verification

Command:

```sh
bun run test:e2e -- e2e/audio.spec.ts -g "100-second warning"
```

Result on 2026-12-14:

- Focused transition + pause/resume test: 1 passed, approximately 2.0 minutes.
- The test observed the warning track start, pause, resume, actual worker-reported end, and following primary-slot track start in that order.
- The test observed exactly one warning-track start and no worker errors during the lifecycle.
- Focused GME unit tests: 7 passed, including unloaded-slot pause/resume behavior.
- Full Playwright suite: 5 passed (about 2 minutes 17 seconds), including both audio tests and all smoke tests.
- Whole-project unit suite: 589 passed across 18 files.
- `bun run lint` (TypeScript `tsc --noEmit`): passed.
- `bun run build`: passed; the existing >500 kB minified-chunk warning remains (main JS bundle 589.74 kB).
- `git diff --check`: passed.

## Boundaries and remaining work

- This E2E verifies the NES/Game Boy warning path through Mario's default NES music selection. The exact SNES `SngTimeUpWarning` SPC bank now also has a separate real-worker/WASM pause/resume and sample-position integration test documented in `audio-spc-pause-resume-worker-verification-2026-12-14.md`; a full SNES gameplay-level transition E2E remains open.
- The E2E pauses during the warning intro, verifies that the worker does not report the track ended while paused, resumes it, and asserts that the warning cue is started only once before its actual end and the hurry-track request. This checks continuity at the command level; it does not compare decoded sample positions across the pause boundary.
- The test verifies worker playback events, not a recording of physical speaker output or acoustic equivalence with Flash.
- Remaining audio verification: run the full 100-second gameplay transition against a SNES-selected Mario skin and verify the SPC warning cue's actual `track-ended` event triggers the hurry playlist. The separate SPC worker test already verifies sample-position stability across pause/resume.
