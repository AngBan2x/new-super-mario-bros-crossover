# Simon Stopwatch — enemy timer parity audit (2026-12-27)

## Confirmed source contract

The original `src/com/smbc/characters/Simon.as` defines:

- `STOP_WATCH_DURATION = 3000` ms.
- `STOP_WATCH_STRENGTH = 7`.
- `useStopWatchIfPossible()` refuses activation while `PR_STOP_ALL_ENEMIES_ACTIVE_AGG` is already present, requires five hearts, plays `SFX_SIMON_STOP_WATCH`, spends five hearts, adds the stop-all-enemies property, starts its 3-second `GameLoopTimer`, and dispatches activate.
- `stopWatchTmrHandler()` dispatches deactivate, stops the timer and removes the property.

The source `StatFxStop.as` applies `NAME_STOP_UPDATE` and `NAME_STOP_TIMERS` to its target (and `NAME_STOP_ANIM` only when `stopAnimation=true`). Its `destroy()` removes those overrides. This is the relevant timer contract for Simon's global enemy stop.

Sources:
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/characters/Simon.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/explodingRabbit/cross/gameplay/statusEffects/StatFxStop.as

## Port comparison

The current port's `src/engine/combat.ts` spends five hearts, sets `state.stopwatchTimer = 3`, and blocks reactivation while the timer is positive. `src/engine/enemies.ts` derives `frozenAll` from that timer and gates enemy AI, animation advancement, spawner updates and FireBar rotation.

A confirmed timer-parity gap remains in the enemy loop: while `frozenAll` is true, the loop still decrements the active enemy's `hitFlashTimer`, `ryuHitDelayTimer`, `frozenTimer` and `stoppedTimer`. The original `StatFxStop` explicitly sets `NAME_STOP_TIMERS`; therefore these enemy-owned timers must not elapse during Simon's Stopwatch. This can shorten an existing freeze/stop effect or Ryu's enemy-hit delay while the Stopwatch is active.

The player/enemy and shell/enemy overlap checks are intentionally not classified as defects here: `StatFxStop` sets stop-update and stop-timers, but does not set a stop-hit override. Their exact interaction semantics need a separate source-level collision audit before changing them.

## Next correction and regression coverage

- [x] Pause the four active-enemy timer decrements while Simon's global Stopwatch is active; the Stopwatch's own 3-second timer continues.
- [x] Add a deterministic regression test proving each enemy timer retains its remaining duration during Stopwatch and resumes after expiry.
- Cover simultaneous pre-existing freeze/stop effects and Ryu hit delay.
- Verify classic special-input and Select/extra-weapon paths still enforce the five-heart cost and no reactivation while active.

## Implementation record

Implemented on branch `gpt/web-port`:

- `de042a9dfbcf3dcbe018e2e8a1f2d1027c39a812` — pauses `hitFlashTimer`, `ryuHitDelayTimer`, `frozenTimer` and `stoppedTimer` while `frozenAll` is active, while preserving the Stopwatch countdown.
- `42881781ea6f5062c675452fea96d2231c8f80e7` — adds a deterministic regression test covering all four timers before, during and after Stopwatch.

Verification: GitHub Actions run [52134049051](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/52134049051) executed `src/__tests__/physicsCollision.test.ts` successfully (512 tests). The overall workflow failed on a separate legacy Simon control assertion that expected the pre-source 250ms attack timer; type-check/build/browser steps were skipped. The Simon Stopwatch regression itself passed, but full CI is not green.
