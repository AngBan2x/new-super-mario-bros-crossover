# Ryu spring flip parity audit — 2026-12-11

## Scope

Audit the spring-triggered Ryu animation after the 2026-12-10 gameplay recordings. The change is limited to the spring-launch flip lifecycle; it does not alter spring impulse, gravity, collision geometry, or the 400 ms source timer.

## Original-source evidence (observed)

- `src/com/smbc/characters/Ryu.as`: `springLaunch()` calls `takeDamageEnd()` when `cState == ST_TAKE_DAMAGE`, then calls `startFlip()` unless `cState == Character.ST_ATTACK`.
- `Ryu.startFlip()` resets a running `FLIP_TMR`, selects `flipStart`, sets `mainAnimTmr = FLIP_ANIM_TMR`, and starts `FLIP_TMR`.
- `FLIP_TMR` is `new CustomTimer(400, 1)`; `FLIP_ANIM_TMR` is `AnimationTimers.ANIM_FAST_TMR` (approximately 33.33 ms per animation tick).
- `Ryu.checkFrame()` loops from `flipEnd` back to `flipStart` whenever `cState == ST_JUMP`. This loop does not test `FLIP_TMR.running`; therefore the 400 ms timer does not terminate the five-frame animation.
- `public/assets/extracted/sprites-manifest.json` identifies the five consecutive Ryu labels: `flipStart`, `flip-2`, `flip-3`, `flip-4`, `flipEnd`.
- `SpringRed.springLaunch()` sets the spring velocity and invokes `Character.springLaunch()` for Character instances. Ryu's override is therefore reached on red and green springs.

## Port discrepancy (observed)

Before this correction, `renderer.ts` displayed the five-frame sequence only while `ryuSpringFlipTimer > 0`. After 400 ms it fell through to the generic airborne Ryu animation, which cycles only `flip-2` through `flip-4` at 14 FPS. That differs from the original `ST_JUMP` loop.

## Correction

- Keep `ryuSpringFlipTimer` as the independent 400 ms `FLIP_TMR` representation.
- Add `ryuSpringFlipActive` and `ryuSpringFlipElapsed` for the spring-triggered five-frame animation loop.
- Start the animation phase at spring launch; advance it at 30 FPS while airborne, including after the 400 ms timer expires.
- Give the attack animation priority, matching the source's `ST_ATTACK` exclusion at launch and subsequent attack-state animation.
- Clear the spring flip animation state when Ryu lands on ground or a platform.
- Do not change the original per-character spring launch power or the 200 ms compression period.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` now verifies:

1. The 400 ms timer starts at launch.
2. The five-frame animation remains active after the 400 ms timer reaches zero.
3. The animation state is cleared on landing.
4. An already active attack still prevents the spring flip from starting.

## Simon findings and remaining scope

- `src/com/smbc/characters/Simon.as`: `springLaunch()` enables `launchedFromGreenSpring` only for `SpringGreen`; the `classicMode` getter returns false while that flag is set during `GS_PLAY`.
- `Simon.movePlayer()` consequently permits horizontal air control during that override. `landOnGround()` clears the flag and ends a damage state through `takeDamageEnd()`.
- The port currently models the temporary movement override and clears it on ground/platform contact. The broader original damage-state transitions (`disableInput`, `nonInteractive`, and `takeDamageEnd()` pose/state handling) are not represented as a dedicated Simon damage state in the current `HeroEntity`; this audit does not invent one or alter the damage system. Treat exact damage recovery parity as pending.

## Validation status

- `bun run test -- src/__tests__/physicsCollision.test.ts`: 216/216 passed.
- `bun run test`: 16 files, 492/492 passed.
- `bun run lint`: passed (`tsc --noEmit`, exit 0).
- `bun run build`: passed. Vite reports the existing large-chunk warning (565.67 kB minified, 160.46 kB gzip).
- Playwright was run ephemerally from the local npm cache; no project dependency or configuration was added. Microsoft Edge headless loaded `http://127.0.0.1:3001/` with HTTP 200, the expected page title, and one 512?480 canvas. The run recorded no page exceptions. A canvas click followed by Space also produced no page exception, but the visible page remained at the title prompt; this did not reach a playable level and is not gameplay acceptance.
- One initial browser console message reported a generic 404 without identifying its URL. The follow-up response audit did not reproduce an HTTP response >=400; the original message's source remains unconfirmed.
- Manual original-versus-port comparison of Ryu's full airborne flip cadence and Simon's green-spring control remains pending.

## Acceptance limits

This correction closes the source-backed timer-versus-animation lifecycle discrepancy in the port. It does not establish full Ryu or Simon 1:1 parity, and it does not validate camera behavior or the recorded Simon trajectory.

## Verification update — 2026-12-15

The project now has Playwright gameplay E2E coverage beyond title-screen startup, including Mario, Mega Man, audio transitions, and the SMB 6-2 pipe round trip. No current browser test specifically launches Ryu from a spring and observes the full airborne flip sequence. The source-backed timer/animation regression remains covered by deterministic physics tests; original-versus-port visual cadence acceptance remains pending.
