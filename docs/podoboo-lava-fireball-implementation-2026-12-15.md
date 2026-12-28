# Podoboo / LavaFireBall Implementation — 2026-12-15

## Scope and source contract

This change moves the `podoboo` level token out of `EnemyKind` and implements a dedicated `LavaFireBallEntity` lifecycle. The original AS3 source remains read-only.

Verified original source:

- `src/com/smbc/level/Level.as` constructs `new LavaFireBall()` for the `podoboo` token and positions it as an AnimatedObject/Projectile.
- `src/com/smbc/projectiles/LavaFireBall.as` extends `Projectile`, calls `super(null, SOURCE_TYPE_ENEMY)`, uses a 750 ms initial wait, random 750–2000 ms subsequent waits, launch speed 700, gravity 800, and downward speed cap 400. It resets after its top edge passes `GLOB_STG_BOT`.
- `src/com/smbc/projectiles/Projectile.as` registers enemy-projectile-to-character hit testing and `PR_DAMAGES_PLAYER_AGG`. The two LavaFireBall-specific hit-test registrations are commented out, but the base registrations remain.

## Implemented changes

- Removed `podoboo` from `EnemyKind`, `getEnemyDimensions()`, `makeEnemy()`, `tokenToEnemyKind()`, generic enemy AI, generic enemy rendering, and enemy freeze/fire-immunity special cases.
- Added `GameState.lavaFireBalls` and level-token construction. A Podoboo is no longer assigned enemy HP, score, stomp, freeze, drop, or death state.
- Added `src/engine/lavafireball.ts` with a dedicated simulation lifecycle:
  - Initial wait: 0.75 seconds.
  - Upward launch: -700 px/s.
  - Gravity: 800 px/s².
  - Downward velocity cap: 400 px/s.
  - Reset when the top edge passes the viewport stage bottom.
  - Subsequent wait: uniform random interval from 0.75 to 2 seconds.
- The stage bottom is represented by `state.cameraY + SCREEN_HEIGHT`, matching the port's world-space camera transform.
- Player contact is checked with the hero collision bounds and calls the existing `damagePlayer` behavior. The hazard remains present after contact; player invulnerability and star protection are handled by the shared damage routine.
- Added a dedicated LavaFireBall renderer using the extracted `LavaFireBall` clip and vertical flip on descent.
- Included LavaFireBalls in area runtime capture and rearmed them to their below-screen pose when an area is restored.

## Verification

- `src/__tests__/lavafireball.test.ts`: 5 deterministic tests cover token classification, initial wait, launch speed, gravity, fall-speed cap, reset threshold/random wait, and player-contact damage.
- `src/__tests__/physicsCollision.test.ts`: removed Podoboo from the enemy-only non-stompable matrix because it is no longer an Enemy.
- Full Vitest suite: **626 tests passed across 22 files**.
- `bun run lint`: passed.
- `bun run build`: passed; Vite retains its existing >500 kB chunk-size advisory.
- `git diff --check`: passed.
- Playwright E2E: **6 of 7 passed**. All three smoke tests, the pipe round-trip audio test, and two audio tests passed. The remaining audio.spec.ts:162 SNES warning test timed out after 130 seconds waiting for warningRequests.length > 0; this is an audio-test failure outside the Podoboo code path, but it remains a red E2E result and is not classified as pre-existing without a baseline run.

## Remaining parity limits

- The 30×30 collision bounds are carried over from the former port implementation; the original embedded symbol's exact collision bounds have not yet been independently extracted/verified. Do not describe this hitbox as exact.
- The exact Flash `GLOB_STG_BOT` coordinate mapping under vertical camera movement still needs a source/runtime comparison; the current port maps it to the world-space viewport bottom.
- The inherited `PR_DAMAGES_PLAYER_AGG` contact contract is represented through `damagePlayer`; exact per-character hit-test dispatch and any subtle `PR_STOP_PAS` interactions remain candidates for source-level validation.
- Visual animation frame timing and the initial below-screen spawn should still be compared in a running browser against the original SWF.
- No claim of complete 1:1 Podoboo parity is made until those remaining checks are resolved.

## Files changed

- `src/types.ts`
- `src/engine/levels.ts`
- `src/engine/lavafireball.ts`
- `src/engine/state.ts`
- `src/engine/renderer.ts`
- `src/engine/areaRuntimeCache.ts`
- `src/__tests__/physicsCollision.test.ts`
- `src/__tests__/lavafireball.test.ts`
