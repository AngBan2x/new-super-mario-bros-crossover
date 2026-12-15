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

## Remaining work

- Add a browser E2E that enters and exits a real pipe/subarea and asserts the worker's primary-slot resume and secondary-slot start sequence. A deterministic source-data candidate is SMB 1-1: area `a` has a vertical transporter at row 9 / column 57 targeting `b`; area `b` has a horizontal transporter at row 12 / column 13 targeting `a` (pipe number 1). The alternate main-area transporter variants are difficulty-gated.
- Verify the original's loop-point offset behavior acoustically against the Flash build; this follow-up validates slot selection and the resume branch, not exact audible loop phase.
- Keep the original AS3 files read-only.

## Conclusion

The previous implementation treated every return to an unchanged primary song as resumable. The AS3 source shows that this is conditional: only same-level area transitions request loop-point resume. The port now carries that intent explicitly and defaults all other transitions to restart behavior.
