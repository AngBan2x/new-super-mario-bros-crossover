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

- Add a browser E2E that physically reaches the SMB 1-1 area-A vertical pipe, enters area B, then exits through its horizontal return pipe. Capture worker messages and assert: primary pause, secondary start, secondary pause, and primary resume without a new primary start, with the same song key.
- First validate a reproducible movement sequence against the live debug overlay (`/?debug`) and the real collision geometry. Do not weaken the test by injecting player coordinates or pipe states.
- Verify the original's loop-point offset behavior acoustically against the Flash build; this follow-up validates slot selection and the resume branch, not exact audible loop phase.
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
- `e2e/pipe-audio.spec.ts`: the real Chromium route in SMB 6-2 entered the vertical pipe using player input and real collision/physics; the captured worker messages confirmed `pause:primary` precedes `start:secondary`. 1/1 passed (12.3 s).
- The E2E uses invincibility only to avoid unrelated enemy damage and a deterministic frame scheduler for the headless runner; it does not inject player position, pipe state, or area transitions.

### Scope still unverified

This test currently verifies the entry transition only. It does not yet traverse the return pipe or assert secondary pause followed by primary loop-point resume without a new primary start. It also uses SMB 6-2, not the longer SMB 1-1 route documented above. Exact audible loop phase remains unverified.
