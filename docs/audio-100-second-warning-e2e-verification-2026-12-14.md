# 100-second warning transition: end-to-end verification

Date: 2026-12-14

## Scope

The existing audio E2E only asserted that the GME AudioWorklet emitted a non-silent signal. This follow-up adds a real-browser test for the 100-second warning sequence.

## Test behavior

`e2e/audio.spec.ts` now includes a second scenario that:

1. Starts a Mario game in Chromium.
2. Advances the game's animation-frame timestamp by the engine's supported maximum frame delta (45 ms) per rendered frame, so the gameplay countdown reaches 100 seconds without waiting for the full in-game duration.
3. Observes GME worker messages without changing production code.
4. Confirms that the NES warning cue is started (original track 9, translated to GME index 8).
5. Waits for the worker's actual `track-ended` message for the primary slot.
6. Confirms that a subsequent primary-slot track is started only after that end event, and that it is not the warning cue.

The test does not synthesize or inject a `track-ended` event. It observes the worker's real playback lifecycle. The worker is wrapped only inside Playwright's `page.addInitScript`.

## Verification

Command:

```sh
bun run test:e2e -- e2e/audio.spec.ts -g "100-second warning"
```

Result on 2026-12-14:

- Focused transition test: 1 passed, approximately 1.3 minutes.
- Full Playwright suite: 5 passed, approximately 2.1 minutes.
- The test observed the warning track start, its worker-reported end, and the following primary-slot track start in that order.
- Unit tests: 588 passed across 18 files.
- TypeScript lint/check: passed.
- Production build: passed; the existing >500 kB minified-chunk warning remains.

## Boundaries and remaining work

- This E2E verifies the NES/Game Boy warning path through Mario's default NES music selection. The SNES SPC cue is currently covered by catalog-resolution unit tests, not by this end-to-end scenario.
- Pause/resume while the warning intro is playing and preservation of its playback position are not yet asserted by E2E.
- The test verifies worker playback events, not a recording of physical speaker output or acoustic equivalence with Flash.
- The next useful extension is a pause/resume scenario during the intro, with assertions that the intro does not restart and that the hurry track still waits for the original end event.
