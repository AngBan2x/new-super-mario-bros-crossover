# GME Loop-Point Area Transition Follow-up — 2026-12-15

## Finding

The original AS3 SoundManager.startLevel() computes:

```as3
var startAtLoop:Boolean = !statMngr.newLev;
changeMusic(null, startAtLoop);
```

The original ScreenManager establishes the distinction:

- loadNewArea() sets statMngr.newLev = false before rebuilding the level.
- loadNewLevel() sets statMngr.newLev = true.

In SoundManager.changeMusic(), an unchanged, paused main-player song is resumed only when startAtLoopPoint is true. Otherwise, the regular playMusic() path stops and starts it again. The secondary player has no equivalent resume exception.

This also distinguishes returning from a pipe/subarea from returning from star music: star music uses the secondary player, but its expiration does not pass the same-level area-transition flag.

## Port correction

- SoundManager.setBgm() accepts an optional startAtLoopPoint flag (default false).
- The flag is passed through the asynchronous original-music selection path to shouldRestartOriginalMusicSlot().
- GameCanvas passes true only when onChangeArea rebuilds an area within the current level.
- New-level initialization, star-power changes, pause/resume, and respawn continue to use the default false.
- An unchanged primary track is retained if the primary slot never stopped being active (ordinary pause/resume). If the secondary slot took over, the primary track resumes only for an area transition; otherwise it restarts.
- Secondary-slot restart semantics from the previous audit are unchanged.

## Tests and validation

- src/__tests__/audio.test.ts: 17/17 passed, including explicit cases for primary-slot restart without the flag, loop-point resume with the flag, and same-slot pause retention.
- bun run test: 596/596 passed across 18 files.
- bun run lint: passed (tsc --noEmit).
- bun run build: passed. Existing advisory remains: main JS bundle 589.54 kB minified.
- bun run test:e2e -- e2e/smoke.spec.ts: 3/3 passed.
- A full bun run test:e2e rerun hit the 120-second command limit after the non-silent audio test and NES 100-second warning test had passed. It did not complete the remaining SNES E2E in this run. The prior 6/6 full E2E result remains a result from the preceding commit, not this follow-up.

## Pipe-route mechanics confirmed in the web engine

Inspection of `src/engine/physics.ts` and `src/engine/levels.ts` establishes the exact trigger contract for the candidate SMB 1-1 route:

- A vertical transporter (`dir: down`) accepts entry only while Down is held, the hero is grounded, and the hero is not in an incompatible Sophia wall orientation/transition. The hero center must be within 22 px of `pipe.col * TILE_SIZE + TILE_SIZE` and its feet coordinate within 10 px of `pipe.row * TILE_SIZE`.
- A horizontal transporter (`dir: right`) accepts entry only while Right is held and the hero is grounded; its horizontal center must be within 16 px of the pipe's left edge and its feet coordinate within 18 px of the pipe's bottom edge.
- Entry sets a 450 ms pipe animation. At completion, `onChangeArea(dest, number)` rebuilds the target area. When the destination area contains the matching pipe number, `buildGameStateFromParsedLevel()` spawns the hero at that pipe and applies a 450 ms upward exit animation.
- The map route alone does not prove the player can reach the vertical pipe from the normal spawn. The area-A entrance is approximately 55 tiles from the documented spawn, and the top-of-pipe alignment must be achieved before Down is pressed. A Playwright test must demonstrate this physical approach rather than calling area-transition callbacks or constructing a pipe state directly.

These constraints explain why the route test needs a real movement sequence and why a test that merely asserts `onChangeArea` would not establish gameplay parity.

## Remaining work

- The real browser E2E currently covers the complete SMB 6-2 pipe round trip. Extending coverage to SMB 1-1 remains optional follow-up; it is not needed to exercise both slot transitions.
- Compare exact sample-level phase and audible continuity against the Flash build; the current E2E validates retained GME playback position at millisecond resolution, not sample-accurate acoustic equivalence.
- Keep the original AS3 files read-only.

## Conclusion

The previous implementation treated every return to an unchanged primary song as resumable. The AS3 source shows that this is conditional: only same-level area transitions request loop-point resume. The port now carries that intent explicitly and defaults all other transitions to restart behavior.


## Worker-order regression — 2026-12-15

### Original behavior

The read-only AS3 reference in `src/com/smbc/managers/SoundManager.as` confirms that `playMusic()` calls `pauseOppositeMusicPlayer()` before stopping/restarting the selected player (lines 694–704). The helper pauses the currently playing opposite emulator (lines 1191–1197). The port must therefore emit the opposite-slot pause before a new `start` command.

### Port correction

In `SoundManager.playOriginalBgm()`, the restart branch now pauses the opposite GME slot before loading a different bank and before issuing `start(slot, track)`. The later unconditional opposite-slot pause was removed from that branch; unchanged-slot resume and the special same-level primary loop-point return retain their separate ordering.

### Regression evidence

- `src/__tests__/audio.test.ts`: 17/17 passed after the change.
- `e2e/pipe-audio.spec.ts`: Chromium traverses both the vertical entry pipe and horizontal return pipe in SMB 6-2 using player input and real collision/physics. It verifies `pause:primary` before `start:secondary`, then `resume:primary` before `pause:secondary`, with no new `start:primary` and no worker errors on return.
- The final pipe E2E, including paused-cursor stability assertions, passed twice consecutively with `--repeat-each=2`.
- The E2E uses invincibility only to avoid unrelated enemy damage and a deterministic frame scheduler for the headless runner; it does not inject player position, pipe state, or area transitions. It queries `gme_tell()` twice 300 ms apart while primary is paused (identical cursor), then after return (non-decreasing and under 2 seconds of elapsed cursor time). The transient level-intro banner is not used as a synchronization point; the test waits for live canvas debug state instead.

### Playback-position evidence

The E2E queries the primary slot through the worker's `tell` request, which returns libgme's `gme_tell()` position. After entering area B, it reads the primary cursor, waits 300 ms, and reads it again; the two values must be identical while the primary slot is paused. After returning to area A, it asserts that the cursor did not move backwards/reset and advanced by less than 2,000 ms. This verifies both that the paused emulator stops advancing and that its playback position is retained across the subarea trip.

The AS3 reference clarifies what `startAtLoopPoint` means in this active path: `GameMusicEmu.pause()` removes the sample-data listener and stops the output channel, while `GameMusicEmu.play()` on an already-paused instance reattaches the listener and starts output again. It does not call a seek operation or select a fixed loop offset. The similarly named `MusicInfo.IND_LOOP_PNT` is consumed by `SoundContainer`'s PCM-buffer loop handling, not by this GME background-music resume path.

### Scope still unverified

The route is SMB 6-2, not SMB 1-1. Exact sample-level phase and acoustic equivalence against Flash remain unverified; the worker cursor is checked at millisecond resolution and within a 2-second tolerance.


### Additional E2E run — 2026-12-15

- Final `e2e/pipe-audio.spec.ts` configuration passed 2/2 with `--repeat-each=2` (72.5 s), including the unchanged paused cursor and retained post-return `gme_tell()` position assertions.
- `e2e/smoke.spec.ts`: 3/3 passed (49.6 s).
- `e2e/audio.spec.ts`: the non-silent Web Audio test and NES 100-second-warning test passed; the command reached the 120-second execution limit before the SNES test completed. This is not a full audio-suite pass.
- `bun run test`: 596/596 passed across 18 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; the existing main-bundle advisory remains (589.90 kB minified).


### GME output sample-rate parity — 2026-12-15

The original AS3 reference in `src/com/gme/GameMusicEmu.as` defines `SAMPLE_RATE = 44100` and passes that fixed rate to each `gme_new_emu(..., SAMPLE_RATE)` call. Its active `onSampleData()` path renders GME output at that emulator rate.

Before this follow-up, the web port created `new AudioContext()` with no requested rate. Chromium on the connected Windows machine reported 48,000 Hz, and `GmeMusicEngine.create()` forwarded that value to the worker, which passed it to `smbc_gme_create()` / `gme_open_data()`. The emulator therefore resampled at 48 kHz instead of the original 44.1 kHz.

The port now:

- Exposes `ORIGINAL_GME_SAMPLE_RATE = 44100` as the shared source-of-truth constant.
- Requests `new AudioContext({ sampleRate: 44100 })` during the user-gesture unlock.
- Falls back to the browser default only if the requested rate is rejected, preserving audio availability on unsupported devices.
- Continues passing the actual context rate to the worker, so the emulator and AudioWorklet graph stay aligned.

### Regression evidence

- Chromium's default context on the connected machine reported 48,000 Hz.
- Chromium accepted an explicit 44,100 Hz context request.
- The updated gameplay-audio Playwright test captures the worker's `init.sampleRate` and asserts that the real GME pipeline receives 44,100 Hz while also asserting non-silent output.
- The targeted test passed: `bun run test:e2e -- e2e/audio.spec.ts -g "gameplay music uses the original 44.1 kHz rate"`.
- `bun run test`: 596/596 passed; `bun run lint`: passed.

- After the sample-rate change, the NES 100-second-warning gameplay E2E passed 1/1 (1.5 min), and the SMB 6-2 real-pipe GME slot-transition E2E passed 1/1 (26.9 s). The SNES warning E2E was not completed in this follow-up run.

### Remaining acoustic limits

This aligns the GME resampling rate with the original Flash emulator, but it is not a sample-for-sample comparison against Flash. The AS3 runtime's active callback calls `gme_play_float()`; the web bridge calls `gme_play()` for signed 16-bit PCM and the AudioWorklet converts those values to normalized floats. The AS3 source contains an older commented path that also converted `gme_play()` 16-bit samples to floats. The `assets/swcs/libgme.swc` catalog confirms the `_wrap_gme_play_float` / `F_gme_play_float` exports, but the archive contains no C/C++ source for that wrapper; its exact conversion behavior has not been independently decoded and compared. Runtime capture from the original Flash build remains unavailable, and exact mixer/phase equivalence is still unverified.
