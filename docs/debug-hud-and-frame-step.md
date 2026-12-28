# Debug HUD and deterministic frame stepping

## Purpose

The debug HUD exposes live simulation state so parity investigations use measured coordinates, velocities, physics limits, and state flags instead of estimates from video pixels. It is intentionally a development aid and does not alter normal gameplay unless debug controls are explicitly enabled.

## Activation and controls

Append `?debug` to the game URL, for example `http://localhost:3000/?debug`.

| Key | Action |
|---|---|
| `F3` | Show or hide the debug HUD. |
| `F4` | Freeze or resume simulation. BGM is paused and active loops are stopped while frozen. |
| `.` / `NumpadDecimal` | Advance exactly one simulation update at 1/60 s while frozen. |

The canvas continues rendering while frozen, but the gameplay simulation does not advance. A single-step runs the normal `updateGameState` pipeline once, including player physics, collisions, enemies, projectiles, pickups, effects, and camera updates. This is a fixed 1/60-second simulation step, not a promise that the browser rendered exactly one physical display refresh.

## HUD fields

- Campaign, level, area, area type, character, and skin.
- World position (`x`, `y`), horizontal/vertical velocity (`vx`, `vy`), and player screen X.
- Base gravity, effective gravity under the current water/wall/attachment conditions, jump power, and fall-speed cap.
- Ground/platform state, supporting platform, water, crouch, wall-cling state and facing.
- Spring queue and green-spring launch flags; nearest spring type, distance, world position, compression timer, and saved horizontal velocity.
- Ryu spring-flip state/timer, camera position, world dimensions, elapsed time, hit-freeze, remaining level time, health, power tier, and invulnerability timer.

The effective-gravity and fall-cap values mirror the current branches in `src/engine/physics.ts`; they are diagnostic readouts, not independent physics inputs. In particular, `inWater` can be active due to a water area, wing timer, or water-mode cheat.

## Reference and adaptation

The HUD follows the useful precedent in the read-only `claude/web-port-scaffold` reference: an opt-in debug mode, a compact on-canvas status panel, and explicit instructions for collecting reproducible evidence. This implementation is native to the React/Canvas engine and does not import Phaser code or modify the Claude branch.

## Known limits

- The panel currently reports the nearest spring within 240 world pixels; it does not yet expose a full collision-contact trace or every collision candidate.
- Frame stepping is fixed at 1/60 s. It advances the same simulation pipeline as a normal update, but it does not emulate variable real-time frame durations.
- Debug HUD visibility and stepping are not a substitute for comparing the same controlled test in the original game.
