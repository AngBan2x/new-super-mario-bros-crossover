# 100-second warning music transition and browser audio signal test — 2026-12-14

## Source reference

The original ActionScript flow was inspected without modifying the reference files:

- `src/com/smbc/managers/StatManager.as`: the level timer tracks whether the warning state has already begun and re-enters the warning-start flow when a level is restarted while that state remains active.
- `src/com/smbc/managers/EventManager.as`: `secondsLeftIntro()` requests `BGM_GAME_SECONDS_LEFT_INTRO`; `secondsLeftStart()` is the completion-side hook.
- `src/com/smbc/managers/SoundManager.as`: resolves the warning cue by console (NES/GB: `GameSuperMarioBros.SngSecondsLeft`, SNES: `GameSuperMarioBrosSnes.SngTimeUpWarning`), attaches a `TRACK_END` listener, and only then allows the gameplay music transition.
- `src/com/smbc/managers/SoundManager.as`: the warning-track completion is synchronized with the game loop before `changeMusic()` switches to the hurry selection.
- `src/com/explodingRabbit/cross/games/GameSuperMarioBros.as`: `SngSecondsLeft` is NSF track 9.
- `src/com/explodingRabbit/cross/games/GameSuperMarioBrosSnes.as`: `SngTimeUpWarning` is the dedicated SPC resource.

## Port changes

- Added optional `GameState.timeWarningIntro` to distinguish the warning cue from the already-active hurry state.
- At the 100-second threshold, the state enters `hurryUp` and `timeWarningIntro`, but the hurry playlist is not selected immediately.
- The audio manager resolves the authentic warning cue from the selected console type and starts it in the active area music slot.
- The existing GME worker `track-ended` notification now completes the transition. On completion, the warning flag is cleared and the existing hurry/star selection is requested.
- Pause/resume reuses the same warning song key and the existing GME playback-position preservation; it does not intentionally restart the cue.
- Area transitions preserve the warning/hurry state so a rebuild does not silently discard the transition.
- If the original warning resource cannot be played, the audio manager falls back to its existing hurry playback rather than leaving the game stuck in the warning phase.

## Automated verification

- `src/__tests__/audio.test.ts` checks that the real catalog resolves the expected NES NSF cue and SNES SPC cue, including their source track identifiers and resource formats.
- `e2e/audio.spec.ts` launches a Mario run in Chromium, taps the GME AudioWorklet output into an analyser, and asserts that the captured time-domain signal is non-silent.
- The browser test validates real Web Audio output, not merely that a playback method was called.

## Limitations / remaining work

- The Playwright analyser test does not yet save a WAV/WebM recording or compare samples against the original Flash runtime.
- It does not yet drive the countdown to the 100-second boundary in an end-to-end scenario; the transition's console-specific resource selection is covered by unit tests, while natural track-end dispatch remains an integration/manual verification item.
- Manual listening and a captured side-by-side comparison with the Flash build remain required before claiming audio parity.
- The production build continues to report the existing minified JavaScript chunk-size warning (>500 kB).

## Validation recorded

- `bun run test`: 588 tests passed across 18 files.
- `bun run lint`: passed.
- `bun run build`: passed; chunk-size warning remains.
- `bun run test:e2e`: 4 browser tests passed, including the new non-silent audio signal test.
- `bun run test:e2e -- e2e/audio.spec.ts`: new non-silent Web Audio output test passed.
