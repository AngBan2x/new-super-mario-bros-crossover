# Sophia video regression audit — 2026-12-04

## Evidence reviewed

- `mala secuencia final sophia.mp4`: the flag descends, Sophia reaches the pole base, and the expected automatic walk toward the level exit does not occur in the recording.
- `mal comportamiento sophia.mp4`: gameplay footage showing the reported locomotion/animation and surface-interaction problems. The clip is treated as evidence of the visible symptoms, not as proof of a particular internal cause by itself.

## Confirmed defects and corrections

### 1. Flagpole sequence embeds the player in the floor

The original `Character.slideDownFlagPole()` sets vertical velocity to `FlagPole.FLAG_DROP_SPEED` (220 px/s), disables gravity, and enters `ST_FLAG_SLIDE`. `FlagPole.updateStats()` advances the flag independently until `flagStopLoc = hBot - 1.25 * TILE_SIZE`, then calls `player.stopFlagPoleSlide()`. The character still participates in ground collision during this sequence; it is not teleported to `worldHeight - TILE_SIZE`.

The port previously advanced `p.y` but clamped it to `state.worldHeight - TILE_SIZE`. On original SMB 1-1, the pole base and floor are represented by multiple tile rows. That clamp put the player inside the lower ground row. When automatic right movement began, horizontal collision pushed Sophia back against the tile edge, preventing her from reaching the exit.

Correction: resolve the player's downward movement against actual solid tile geometry during the flag-slide phase. Preserve the landing surface, then let the 300 ms flag delay restore the automatic rightward walk. This applies to the shared flagpole sequence, not only Sophia.

Regression: a self-contained map fixture reproduces the original 1-1 pole-base block, two-row floor, castle, and exit-marker geometry. The simulation starts from the level's player-floor height and runs through the level-clear callback. A local run against the extracted original 1-1 map also reproduced the pre-fix stop at x=6316.99; with the correction, Sophia reaches the exit and the callback fires exactly once. The committed fixture does not depend on generated/extracted assets, so CI can run it from a clean checkout.

### 2. Flagpole contact did not reproduce Sophia's vehicle reset

`Sophia.slideDownFlagPole()` in the original performs a one-time reset at contact: if hover is engaged, it calls `deactivateHoverMode()` and immediately `setUpWheelsForLand()`; it then calls `resetAllParts()`, detaches from the surface, delegates to `Character.slideDownFlagPole()`, and forces the base clip to `horz`.

The port previously repeated part of this reset every frame during the sliding phase, unconditionally rewound `walkFrame`, and left `sophiaAimUpProgress`, turn, and bounce timers untouched. Setting `aimY = 0` alone was insufficient because the renderer uses `sophiaAimUpProgress` to select `up`/`diag` base frames. It also displayed the 60ms `hoverTrans` pose even though the original immediately replaces it with the land wheel frames when hover was engaged.

Correction: perform the pose reset once at pole contact. Clear aim/turn/bounce/jump presentation state and force the base horizontal. If hover was engaged, clear the exit transition and reset the wheel phase to `start` as `setUpWheelsForLand()` does. If hover was not engaged, preserve the current wheel frame while stopping its timer, matching `stopTimers()` rather than rewinding it.

Two regressions cover both paths: a non-hovering Sophia aiming upward keeps her current wheel frame but becomes horizontal; an engaged-hover Sophia immediately leaves hover and uses the land wheel frame without showing `hoverTrans`.

### 3. Sophia wheel animation phase was incorrect

`SophiaWheel.checkFrame()` synchronizes the rear wheel to the front wheel's current label, then rewinds the rear wheel by one frame. The `start` label wraps through `end`, so the rear-frame mapping is:

| Front wheel | Rear wheel |
|---|---|
| `start` | `roll-4` |
| `roll-1` | `start` |
| `roll-3` | `roll-1` |
| `roll-4` | `roll-3` |

The port previously derived the rear frame by subtracting two from a one-based frame number. That produced invalid/off-by-one frame selections. It now uses the explicit source-equivalent label mapping.

Also, `SophiaWheel.stopAnim` freezes the current MovieClip frame; it does not rewind to `FL_WHEEL_START`. The port previously reset `walkFrame` whenever speed dropped below the animation threshold. It now resets the timer but preserves the current wheel phase, so walking resumes from the frozen frame as in the original.

### 4. Floor support was not restored after an airborne detach

`getSophiaGeometry()` previously let an explicit `sophiaSupport: 'none'` override `onGround`. A ceiling detach can leave that marker while airborne; after the normal landing sets `onGround=true`, the derived support still remained `none`. `evaluateSophiaSurfaceMovement()` then returned early, preventing subsequent surface checks.

Correction: when Sophia's orientation is floor and she is grounded/on a platform, derived support is `floor`, even if the stale airborne detach marker is `none`. Airborne entities still retain `none`. The floor-to-wall physics regression now starts with that stale `none` marker and verifies that the wall transition starts and advances successfully.

This fixes the state prerequisite for checking surfaces again after landing. It does **not** establish that all wall/ceiling geometry, upgrades, and transitions now have full 1:1 parity; those remain under investigation.

## Validation

- Vitest: 8 files, 312 tests passed.
- `bun run lint`: passed.
- `bun run build`: passed.
- `bun run extract:check`: passed (573 images, 189 clips, 12 sounds, 3 campaigns).
- `git diff --check`: passed.

## Remaining work

- Continue tracing the complete Sophia wall/ceiling attach and detach loop against `Sophia.checkWallsForClimb()`, including real level geometry and upgrade gates.
- Audit all base/wheel transition clips and local offsets against the SWF labels and frame bounds; the wheel phase correction is only one part of the walk/turn animation system.
- Reproduce the second video’s other movement symptoms in automated tests before making additional runtime changes.
- Do not request more gameplay tests from the user until the basic level progression and core Sophia traversal are demonstrably reachable.

CI final: ejecución `47412571840` para `526bc52`, concluida con éxito (tests, type-check y build). La primera versión de la prueba dependía de un XML generado que no está presente en un checkout limpio; se reemplazó por el fixture autocontenido descrito arriba y se verificó de nuevo en CI.

## Nota de fidelidad sobre las mejoras de pared/techo

El original declara `Sophia.START_WITH_UPGRADES = []`. Por tanto, una partida nueva no concede automáticamente las mejoras de adherencia: la pared requiere `UPG_wallClimb` y el techo `UPG_ceilingClimb`. Las pruebas de transición deben preparar la mejora correspondiente; no se debe habilitar la adherencia sin ella para facilitar las pruebas.

CI de la corrección de pose en bandera: ejecución `47413924610` para `54116e1`, exitosa en tests, type-check y build. Validación local final: 8 archivos, 312 pruebas; lint, build, `extract:check` y `git diff --check` correctos.
