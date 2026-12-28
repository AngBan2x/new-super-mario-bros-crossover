# Auditoría de animaciones de escenario — 2026-12-10

## Alcance y resultado

Se contrastaron src/com/smbc/graphics/Scenery.as, src/com/smbc/level/Level.as, src/com/smbc/data/AnimationTimers.as, src/com/explodingRabbit/utils/CustomTimer.as, los manifiestos extraídos y el renderer TypeScript.

**Resultado:** hay dos discrepancias de paridad confirmadas en el renderer: la animación de arbustos y la selección alterna de ondas diurnas. No se aplica todavía una corrección visual aproximada: el ciclo AS3 está gobernado por temporizadores compartidos y por el ciclo de vida del nivel, aspectos que GameState.elapsedTime no representa por sí solo.

## 1. Arbustos verdes

### Evidencia original

- Scenery.as: bushGreen, bushGreenLeft, bushGreenMid, bushGreenRight y bushGreenSmall.
- Scenery.checkIfAnimated(): registra ANIM_SUPER_SLOWEST_TMR para bushGreen, bushGreenLeft, bushGreenMid y bushGreenRight. bushGreenSmall no está en esa condición.
- AnimationTimers.as: DEL_SUPER_SLOWEST = 280 ms.
- Scenery.animate(): al alcanzar bushGreenLeftEnd, bushGreenMidEnd, bushGreenRightEnd o bushGreenSmallEnd, vuelve al label inicial correspondiente.
- Level.as, autoDetectScenery(): clasifica bushGreen como izquierda, centro, derecha o aislado (bushGreenSmall) según vecinos a una baldosa. El objeto se registra como animado durante su construcción antes de esta reclasificación.
- sprites-manifest.json, SceneryTheme: cada variante ocupa cuatro frames consecutivos. Los frames 1–4, 5–8, 9–12 y 13–16 corresponden a izquierda, centro, derecha y pequeña.

### Diferencia del port

renderer.ts::drawSceneryItem() traduce bushGreen directamente a bushGreenSmall y dibuja un label fijo para las variantes. No reproduce la secuencia de cuatro frames ni el timer de 280 ms.

### Por qué no se parchea con elapsedTime todavía

El original no calcula el frame a partir de un reloj local de cada objeto: Level despacha ticks desde ACTIVE_ANIM_TMRS_DCT hacia los objetos registrados en ALWAYS_ANIM_DCT. CustomTimer es compartido. El grupo ALWAYS_ANIM_DCT se despacha incluso durante freeze, aunque los grupos ordinarios se filtran en ese estado. Por tanto, floor(elapsedTime / 0.28) no reproduce la fase compartida ni la pausa/resume. Hace falta modelar el reloj/tick de animación antes de afirmar paridad.

## 2. Ondas diurnas

### Evidencia original

- Scenery.lastWaveStr es una variable static de clase.
- En el constructor, cualquier stopFrame que contenga WAVE_BASE_STR (wavesDay) alterna el estado entre wavesDayEven y wavesDayOdd antes de gotoAndStop.
- checkIfAnimated() asigna ANIM_SLOWEST_TMR a ambas variantes.
- AnimationTimers.as: DEL_SLOWEST = 130 ms.
- Scenery.animate() vuelve de wavesDayEvenEnd a wavesDayEven y de wavesDayOddEnd a wavesDayOdd.
- El manifiesto Scenery confirma las secuencias de 8 frames para ambas variantes (frames 50–65).

### Diferencia del port

renderer.ts::drawSceneryItem() traduce todo wavesDay a wavesDayEven; no conserva la alternancia de construcción ni el estado estático compartido.

### Restricción para una corrección fiel

No basta con alternar por índice del array de renderizado. En AS3 la elección ocurre durante la construcción de cada instancia, en el orden en que Level recorre y crea los objetos; lastWaveStr sobrevive a la creación de instancias posteriores porque es estático. Una solución correcta debe preservar ese orden y la continuidad entre áreas/niveles de la misma sesión, además de no alterar el resultado por renders repetidos, reinicios de componentes o vistas previas del editor.

## 3. Estado y siguientes pasos

| Comportamiento | Estado | Acción requerida |
|---|---|---|
| Arbustos bushGreen* | Discrepancia confirmada; causa temporal identificada | Introducir un reloj de ticks compartidos compatible con freeze, o una representación equivalente fiel; probar límites de 280 ms. |
| Ondas wavesDay | Discrepancia confirmada; semántica estática identificada | Modelar la secuencia de construcción de Scenery a nivel de sesión y asignar odd/even una sola vez al crear cada instancia. |
| wavesNight, wavesLava | Animación AS3 identificada; fuera del alcance de esta auditoría | Comparar sus frames y temporizadores con las implementaciones actuales en una pasada posterior. |

### Validación pendiente

- Comparación visual en navegador contra el original para las cuatro variantes de arbusto, en estado normal y congelado/pausado.
- Comparación de dos o más instancias wavesDay en una misma área y entre transiciones de área, verificando continuidad de lastWaveStr.
- Tests deterministas de límites (279/280 ms y 129/130 ms), sin sustituir la comparación visual.
- No se declara paridad 1:1 de estas animaciones.

## Referencias de código

- Original: src/com/smbc/graphics/Scenery.as (constructor, checkIfAnimated, animate).
- Original: src/com/smbc/level/Level.as (autoDetectScenery, creación de Scenery, despacho ALWAYS_ANIM_DCT).
- Original: src/com/smbc/data/AnimationTimers.as (DEL_SLOWEST, DEL_SUPER_SLOWEST).
- Original: src/com/explodingRabbit/utils/CustomTimer.as (ciclo de vida del timer).
- Port: src/engine/renderer.ts (drawSceneryItem).
- Port: src/engine/levels.ts (construcción de GameState.scenery).
- Assets: public/assets/extracted/sprites-manifest.json (Scenery, SceneryTheme).

## 4. Flagpole flag: correction applied

The same clip review confirmed that Scenery.flag has four timeline frames, not two. In sprites-manifest.json, label flag is stored at zero-based manifest index 94 (the 95th SWF timeline frame), and flagEnd at index 97 (the 98th timeline frame); indices 95 and 96 have no label of their own but contain distinct images. Scenery.animate() returns to label flag when it reaches flagEnd, so the complete cycle takes four ANIM_SLOWEST_TMR ticks (130 ms each).

The port helper getFlagpoleFlagFrame() previously alternated between labels flag and flagEnd, skipping both intermediate frames. It now selects zero-based frame indices 94-97 at 130 ms intervals. The regression test checks all four frame boundaries and the loop at 520 ms. This corrects the clip's frame sequence; exact synchronization with the shared timer and freeze states still requires manual validation.


## 5. Construction order and session lifetime: further verified

### Ordered creation

- `Level.buildLevel()` iterates `i` from 0 to `numVertTiles` (rows), then `j` from 0 to `numHorzTiles` (columns), then each stacked `itemText` in its encoded order. `new Scenery(itemText)` is called inside this traversal. Synthetic water waves are also constructed inline at the water row.
- `levelData.ts::parseLevelDataXml()` preserves row order and walks cells left-to-right; stacked tokens are appended in their encoded order. `levels.ts::buildGameStateFromParsedLevel()` also walks `area.grid` row-by-row and each row's items in order.
- Thus the port's current per-area traversal is compatible with the original row-major order for ordinary map entries. The source does not justify alternating by render depth group, screen visibility, or array order after sorting.

### State lifetime

- `Scenery.lastWaveStr` is a static AS3 field, not a Level field. It is not reset by `Level.buildLevel()` in the inspected source. Its state therefore survives area and level object construction for as long as the AS3 class runtime remains alive; even other Scenery construction paths (such as title/demo or synthetic water scenery) can affect it.
- In the port, `GameCanvas` creates a fresh `GameState` for the initial area, pipe-area transitions, and checkpoint respawns. The transition path explicitly carries score, coins, lives, player upgrades/ammo, and checkpoint, but there is no scenery-construction cursor or shared animation-session object. Recomputing the wave variant in `renderer.ts` would be wrong because rendering is repeatable and may happen many times per construction.
- A faithful implementation therefore needs an explicit session-owned construction context passed into `buildGameStateFromParsedLevel()` at every call site (initial build, pipe transition, respawn, warp/new level, and title/demo/editor lifecycle as applicable). It must advance only when a Scenery instance whose original `stopFrame` contains `wavesDay` is actually constructed, and retain the last variant across area rebuilds. The current API has no such context, so a local counter in `levels.ts` would reset too often and a module-global counter would leak between independent runs/tests/editors.

### Timer ownership and pause semantics

- `AnimationTimers.as` defines singleton `CustomTimer` instances (including 130 ms and 280 ms timers). `Scenery` registers itself with its owning Level's `ALWAYS_ANIM_DCT`; `Level.renderLsr()` dispatches timer events collected in `ACTIVE_ANIM_TMRS_DCT`; the `ALWAYS_ANIM_DCT` scenery group is processed outside the ordinary freeze gate.
- The timer instances are shared across Scenery objects; they are not per-instance clocks that begin at each object's construction. `CustomTimer` records its own start time and supports pause/resume. A `floor(GameState.elapsedTime / interval)` formula cannot reproduce their shared phase, event coalescing, or pause/resume behavior.
- Port `updateGameState()` increments `elapsedTime` before checking `hitFreezeTimer`, while `GameCanvas` does not call it at all while `mode === 'paused'`. These are distinct states and must not be conflated. A future parity clock should model the shared timer event stream and the original pause lifecycle; Scenery must continue advancing during freeze rather than subtracting hit-freeze duration from its clock.

### Implementation decision

No bush/wave timing patch is made in this pass. Evidence now defines the required architecture and call sites, but the current state model does not yet carry either the shared timer phase or the static Scenery construction cursor. Implementing a local elapsed-time approximation or render-time wave toggle would create a known false-parity result.


### Flag index correction (2026-12-10)

A follow-up check of `SpriteAssets.getFrame()` confirmed numeric inputs index `clip.frames` directly (zero-based), while label inputs are converted from 1-based frame numbers. The manifest stores `flag` at index 94 and `flagEnd` at index 97. The prior helper returned 93-96, one frame too early; it is corrected to return 94-97. Regression expectations now explicitly use the manifest's zero-based indices. This is a correction to the preceding flag fix, not a change to its 130 ms cadence.


## 6. Remaining animated scenery inventory

The complete `Scenery.checkIfAnimated()` branch list and manifest labels confirm additional static-frame gaps:

| Original stop frame | Original timer | Timeline range in manifest (zero-based indices) | Current port behavior |
|---|---:|---:|---|
| `wavesDayOdd` / `wavesDayEven` | 130 ms | 50?57 / 58?65 | `wavesDay` always maps to `wavesDayEven`; no frame progression. |
| `wavesLava` | 130 ms | 66?73 | `drawTile()` draws the `wavesLava` label on every render, so it remains at its first frame. |
| `wavesNight` | 130 ms | 74?81 | `drawSceneryItem()` draws the `wavesNight` label, so it remains at its first frame. |
| `flag` | 130 ms | 94?97 | Four-frame index sequence corrected in commit `9f31fa9`; shared-timer phase still not modeled. |
| `bushGreenLeft`, `bushGreenMid`, `bushGreenRight` | 280 ms | `SceneryTheme` indices 1?4, 5?8, 9?12 | Renderer currently uses fixed labels and does not advance the four frames. |
| bushGreen (reclassified by Level.autoDetectScenery) | 280 ms | SceneryTheme indices 1-4, 5-8, 9-12, or 13-16 for isolated small bushes | Neighbor-based variant classification is now implemented; all four variants still lack frame progression. |

`Scenery.animate()` loops each of these clips by returning from its `*End` label to its start label. The day/night/lava sequences contain eight frames each; the green bush sequences contain four. All except the bush group use the 130 ms shared timer. These are confirmed differences, but implementation remains blocked on a faithful shared animation-timer/session model described above.
## 7. Shared timer lifecycle and Scenery freeze exception (2026-12-10)

### Verified original lifecycle

- Level calls setUpAnimTmrs() from its constructor. That method registers the Level's timer callbacks and adds the shared AnimationTimers instances to ALL_ANIM_TMRS_DCT.
- At the end of Level initialization, it calls start() on every timer in ALL_ANIM_TMRS_DCT. CustomTimer.start() resets the timer delay to its initial delay, clears its paused flag, records a fresh start timestamp, and starts the Flash Timer.
- pauseGame() stops the game loop and calls pauseAnimationTimers(). That method calls pause() on each shared animation timer. CustomTimer.pause() preserves the remaining delay; resumeGame() calls resumeAnimationTimers(), whose resume() continues from that remaining delay.
- freezeGame() does not call pauseAnimationTimers(); it stops the game loop and pauses the ordinary timer collection. The shared animation timers therefore continue to emit ticks during freeze.
- renderLsr() has two distinct dispatch groups: AO_STG_DCT and ANIM_DCT skip normal animation processing while gameState is freeze (with limited special handling); ALWAYS_ANIM_DCT is iterated afterward with no freeze-state condition. Scenery.setUpAnimation() registers scenery instances in this latter collection. Consequently scenery animation advances during freeze, unlike the ordinary animated-object paths.
- destroyLevel() stops the timers in ALL_ANIM_TMRS_DCT and removes the timer listeners. A newly constructed Level starts the shared timers again through its own initialization path. This is a Level lifecycle boundary, not a per-Scenery construction boundary.

### Consequences for the port

1. The scenery animation clock must advance during gameplay freeze and must stop during the normal pause mode.
2. Pause/resume must preserve the time remaining until the next shared tick, not restart a full 130 ms or 280 ms interval.
3. A Level teardown/rebuild boundary must be modeled explicitly: the original stops the shared timers on teardown and starts them on the next Level initialization. The original area-transition path constructs a new Level, so it resets timer phase even while carrying prior-area objects.
4. elapsedTime is not sufficient as the only clock because it does not encode the shared timer's remaining delay or its reset at Level initialization.

### Correction to the preceding freeze summary

The statement that the original skips animation dispatch during freeze applies to the ordinary AO_STG_DCT and ANIM_DCT groups, not to Scenery. The ALWAYS_ANIM_DCT loop is outside that condition. Any implementation that freezes scenery animation during hit-freeze would therefore reproduce the wrong behavior.

### Remaining work

- Trace all Level construction and teardown paths in the port and identify which transitions correspond to an original Level lifecycle boundary versus an area rebuild within the same Level.
- Model one shared timer stream per active Level, with independent 130 ms and 280 ms phases and preserved remaining delay across normal pause/resume.
- Keep the static Scenery.lastWaveStr construction cursor separate from the timer lifecycle: the source evidence shows it is class-static and is not reset by destroyLevel().
- Add deterministic tests for pause at a partial interval, resume, freeze advancement, Level restart, and multiple Scenery consumers of one tick.

No gameplay code is changed in this audit update.
### Resolved: 130 ms timer registration route

The 130 ms ANIM_SLOWEST_TMR is registered through an alias, not through a Level field named ANIM_SLOWEST_TMR. GlobVars.ANIM_TMR_FOR_FLASING_ITEMS points to AnimationTimers.ANIM_SLOWEST_TMR. Level.setUpAnimTmrs() attaches animTmrFlashingItemHandler to ANIM_TMR_FLASHING_ITEM and includes that same timer instance in ALL_ANIM_TMRS_DCT. On each Timer event, animTmrFlashingItemHandler adds it to Level.ACTIVE_ANIM_TMRS_DCT. Scenery's waves and flag use the same singleton, so their 130 ms ticks reach the ALWAYS_ANIM_DCT dispatcher through this flashing-item alias. This route is confirmed by GlobVars.as and Level.as; it is not a separate 130 ms clock.

## 8. Area transitions are Level lifecycle boundaries (2026-12-10)

### Original AS3 path

- Level.loadArea() stores the current AO_DCT, GROUND_DCT, and SCENERY_DCT in areaStatsArr, sets disarm = true, and calls destroyLevel().
- ScreenManager.loadNewArea() then constructs a new Level instance. Level.addedListener() calls setUpAnimTmrs() before it calls rebuildLevel() when areaStatsArr is present.
- The new Level starts every timer in ALL_ANIM_TMRS_DCT at the end of initialization. Therefore the shared 130 ms and 280 ms timers restart their phase at an area transition.
- rebuildLevel() reuses the previous area's Scenery instances from areaStatsArr and calls setUpAnimation() on each animated scenery item. Those existing instances retain their current MovieClip frame/label; newly created Scenery instances for the destination area are constructed as part of the new Level build.
- Scenery.lastWaveStr is a static class field and is not reset by destroyLevel(), so the day-wave odd/even construction sequence persists across this timer reset.

### Port mapping

GameCanvas currently calls buildGameStateFromParsedLevel() for:
- initial level/area build (the build/rebuild effect);
- pipe area transition (onChangeArea);
- checkpoint or normal respawn (onPlayerDeath).

Each call creates a fresh GameState and fresh scenery array. Unlike AS3 rebuildLevel(), the port currently does not preserve animated Scenery instance frame state across area transitions; that is a separate parity gap from timer phase and the static wave-construction cursor.

### Required model

- Reset shared scenery timer phase at each buildGameStateFromParsedLevel() call that represents a new original Level construction (initial build, pipe area transition, respawn, and warp/new-level load).
- Preserve the static wave variant cursor across those builds within the same Flash-runtime-equivalent session.
- Decide and test whether prior-area scenery instances need to carry their current animation frame into the new GameState; the AS3 source does preserve those instances through areaStatsArr.
- Normal pause preserves remaining timer delay; freeze does not pause the Scenery timer stream.

## 9. Bush neighbor classification ported (2026-12-10)

The original Level.replaceScenery() groups Scenery objects by consecutive identical x/y coordinates, then calls autoDetectScenery() over the previous, current, and next coordinate groups. A bushGreen item becomes:
- bushGreenMid when a matching bush exists at x - TILE_SIZE and x + TILE_SIZE;
- bushGreenRight when only the left neighbor exists;
- bushGreenLeft when only the right neighbor exists;
- bushGreenSmall when neither neighbor exists.

anyHasString() checks the previous/next group for a token whose stopFrame contains bushGreen and whose x exactly matches the expected coordinate. It does not compare y. The port now reproduces the ordered coordinate-group traversal and exact x checks in classifyBushScenery() after map scenery construction. This also preserves stacked scenery items at the same x/y as one group.

Regression coverage was added for a three-piece run, a two-piece run, an isolated bush, a gap, row transitions, and stacked scenery. Targeted test command: bun run test -- --run src/__tests__/levelData.test.ts (13 tests passed).

Important: in AS3 the constructor stores stopFrame = "bushGreen" and registers the 280 ms timer before replaceScenery() changes the displayed label with gotoAndStop(). Therefore even an isolated bush displayed as bushGreenSmall remains animated. The port's remaining bush gap is frame progression for all four variants (including small), not neighbor classification.


## 10. Shared scenery clock and timeline frames ported (2026-12-10)

### Runtime implementation

- Added SceneryAnimationClock to GameState, with independent 130 ms and 280 ms streams, each initialized with its full original initial delay at Level construction.
- updateGameState() advances both streams before the hit-freeze early return. Thus gameplay freeze continues Scenery ticks, while the paused mode does not call the simulation and preserves both remaining delays.
- The title-demo step and level-clear presentation also advance the shared clock while their update loops are active.
- Pipe-area transitions, respawns, and Level rebuilds receive a fresh clock from buildGameStateFromParsedLevel(), matching the original Level timer teardown/start boundary.
- The renderer now selects the flag, day/night/lava waves from the 130 ms stream and four green-bush variant frames from the 280 ms stream, all through per-instance MovieClip frame state. Only instances in the active area receive timer ticks; cached inactive areas retain their frame.
- Scenery.lastWaveStr is represented by nextSceneryWaveVariant in GameState. The row-major scenery build alternates wavesDayEven / wavesDayOdd; the cursor is carried through area transitions and respawns, matching the static AS3 cursor's persistence through Level reconstruction.

### Tests

- sceneryAnimation.test.ts: initial delays, independent 130/280 ms streams, partial-interval pause/resume, freeze advancement, and negative-delta safety.
- rendererSprites.test.ts: flag frame cycle, all bush variant frame ranges, day/night/lava wave frame ranges, and non-animated scenery.
- levelData.test.ts: row-major day-wave alternation, cursor carry over Level reconstruction, and odd cursor continuation.
- Timer boundary comparisons include a small floating-point tolerance so exact decimal interval splits do not lose a tick.

### Known remaining parity gaps

- AS3 Level.rebuildLevel() reuses prior-area Scenery instances and their MovieClip frame positions. The port now caches the active area's area-owned runtime collections on pipe transitions and restores them when revisiting that area: tiles, Scenery, pipe/teleporter definitions, spawners, platforms, springs, vines, fire bars, flag/axe/door/castle-flag state, checkpoint/player-start metadata, enemies, pickups, and the day-wave cursor. This corresponds to the original areaStatsArr entries (AO_DCT, GROUND_DCT, SCENERY_DCT, halfway point, enemy spawners, and Bowser fireball X). The hero and level-scoped animation timers remain fresh. Per-instance Scenery frames advance only while the area is active; cached objects do not receive ticks.
- Timer dispatch in Flash is event-driven and stored in dictionaries; the port advances a deterministic clock once per simulation update and applies each emitted tick to active-area instances. Under normal 60 Hz operation this represents the shared cadence, but browser-tab throttling / dropped frames still needs direct parity validation.
- No browser visual comparison has yet verified all animation frames against the original SWF at runtime.

The implementation intentionally does not claim complete 1:1 scenery animation parity until those remaining lifecycle and visual checks are completed.


### Entity rearm differences verified in AS3

- LevObj.rearm() restores the Level/player references, re-registers custom timers, reattaches listeners, resumes timers, re-adds the object to the display list, and redraws it.
- EnemySpawner.rearm() additionally sets its active flag to true; disarm() sets it false.
- PiranhaGreen.rearm() explicitly returns the plant below its pipe (ny = inY), resets rise state/readiness and vertical velocity, and resets its wait timer.
- Fly.rearm() invokes its landing routine when it was grounded.
- The port currently restores cached entity objects and spawner timer values but has no generic timer/listener rearm layer and does not replay these type-specific reset hooks. In particular, cached piranha/fly state may differ from original on area re-entry. This is an explicit remaining parity gap, not silently treated as equivalent.


### Piranha area rearm implemented

The cached-area restore now reproduces the observable PiranhaGreen.rearm() reset: return to the hidden pipe position, clear vertical velocity, and restart its rise cycle. The port models the rise phase with EnemyEntity.animTimer, so zeroing that timer places the plant in the hidden phase. Source evidence: src/com/smbc/enemies/PiranhaGreen.as, PiranhaGreen.rearm() (setState("below"), ny = inY, y = ny, abovePipe = false, readyToRise = true, vy = 0, WAIT_TMR.reset()). Regression test covers restoration after the plant had risen.

Other class-specific rearm behavior (notably Fly.landOnGround(), Bowser's level registration, BowserBridge registration, Vine/player attachment, and timer/listener restoration) remains open. Do not infer those effects are covered by this Piranha-specific reset.


## 11. Stage-start vine rearm and remaining entity lifecycle gaps (2026-12-10)

### Stage-start Vine rearm implemented

- AS3 `Vine.rearm()` calls `super.rearm()` and, for vines not originating from a block (`!fromBox`), hides the player, enables `level.watchModeOverrideVine`, and assigns `player.vineToClimb = this`.
- The web port represents the stage-start handoff with `VineEntity.autoClimb` / `autoClimbStarted` and `HeroEntity.vineHidden`.
- On cached-area restoration, stage-start vines are now marked pending again and the newly constructed player is hidden with stale vine-attachment flags cleared.
- The vine update loop now evaluates the auto-climb handoff even when a cached vine is already fully grown (`topY === targetTopY`). Previously the early `continue` skipped that state forever, so simply resetting `autoClimbStarted` was insufficient.
- Added an area-runtime-cache regression test for a fully grown, previously started stage vine.

### Entity rearm still requiring implementation or deeper parity work

- `Fly.as` rearm calls the base rearm lifecycle and invokes `landOnGround()` only when `onGround`. That method zeroes horizontal velocity, resets/starts the jump timer, and selects the stand frame. The port has a `fly` kind and dimensions, but `updateEnemyAI()` has no `fly` behavior branch; `jumpTimer` is not a Fly jump timer in a modeled grounded/airborne state. The original also sets `stompable = false`; the port's previous `fly` squish branch contradicted that, so Fly is now treated as stomp-immune and a collision regression covers the player damage response. Movement, landing, jump timing, and `landOnGround()` rearm behavior remain deferred pending a faithful grounded/airborne implementation.
- `Bowser.rearm()` restores the base lifecycle and re-registers the real Bowser in `level.bowser`; `BowserBridge.rearm()` restores the base lifecycle and registers itself in `level.bbVec`. The web port currently derives Bowser from `state.enemies` and bridge membership from bridge tiles in `state.tiles`, rather than maintaining those AS3 registries. No redundant registry was added. Verify all consumers before changing this representation.
- `Vine.rearm()` is only explicitly modeled for stage-start vines. Block-origin vines (`fromBox`) do not receive the hidden-player/auto-climb handoff; their cached growth and pickup state remain area-owned.

AS3 source references inspected: `src/com/smbc/pickups/Vine.as`, `src/com/smbc/enemies/Fly.as`, `src/com/smbc/enemies/Bowser.as`, `src/com/smbc/ground/BowserBridge.as`, and base `src/com/smbc/main/LevObj.as`. These source files were read only and were not modified.

#### Fly: grounded/airborne model audit (observed)

The Fly gap is broader than a missing rearm reset. `Fly.as` defines a dedicated state machine:

- `setStats()` sets `stompable = false`, attaches a one-shot 150 ms `jumpTimer`, uses gravity 560, and immediately calls `landOnGround()` when initially grounded.
- `landOnGround()` sets horizontal velocity to zero, resets and starts the jump timer, and selects the stopped `stand` frame.
- When that timer completes, `jumpTimerHandler()` calls `jump()` only if `onGround` is true. `jump()` faces the player, sets horizontal speed to `defaultWalkSpeed * 1.25`, vertical speed to -240, starts `flyStart`, records `jumpStartY`, stops the timer, and clears `onGround`.
- While airborne and descending below `jumpStartY`, horizontal velocity is damped by `pow(0.1, dt)`. On landing, `groundBelow()` invokes `landOnGround()` except when the contacted ground is `SpringRed`. `checkFrame()` loops `flyStart` when the clip reaches the frame after `flyEnd` while airborne.
- `rearm()` calls the base lifecycle and invokes `landOnGround()` only when grounded; `reattachLsrs()` restores the jump-timer completion listener.

The current port does not represent this state machine: `makeEnemy('fly')` classifies Fly as a non-gravity flyer, gives it the generic initial horizontal velocity, and initializes the generic `jumpTimer`; `updateEnemyAI()` has no `fly` branch. `EnemyEntity` has no `onGround` or `jumpStartY` fields. The generic gravity/collision path therefore cannot faithfully express Fly's landing callback, SpringRed exception, or timer-gated jump cycle. Resetting `jumpTimer` or `vx` during area restore would be a speculative patch and could not reproduce `Fly.rearm()` semantics.

**Decision:** do not add a Fly-specific rearm mutation yet. Implement and test the dedicated Fly movement/ground-contact/timer state machine first; then make its rearm hook call the same grounded landing transition as AS3. Preserve the existing stomp-immunity regression. Browser animation comparison is still required for `stand`, `flyStart`, and `flyEnd`.


#### Fly: first movement and area-rearm implementation

Implemented in the web port (subject to browser parity validation):

- Fly is now gravity-affected with the AS3 gravity value 560; the dedicated behavior uses the original 150ms grounded delay, 240 vertical takeoff impulse, `defaultWalkSpeed` 65 multiplied by 1.25 horizontal impulse, player-facing direction, and `pow(0.1, dt)` descent friction.
- Ground contact switches the enemy to its `stand` clip label and starts the one-shot delay. Airborne animation continues to alternate `flyStart`/`flyEnd` using the existing renderer frame cadence.
- `Fly.rearm()` semantics are represented for cached grounded instances: stop both velocity components and restart the 150ms delay. Airborne instances are intentionally left in flight.
- Unit coverage verifies initialization, timer-gated takeoff, both facing directions, descent friction, and grounded area rearm.

Remaining Fly parity work: verify actual Flash clip label/frame timing in-browser; model the `SpringRed` object handoff/launch (the current spring entity pipeline is player-focused, so the AS3 `groundBelow(SpringRed)` exception is not yet fully represented); verify collision edge cases and area re-entry in a live level. Do not treat Fly as fully 1:1 until these checks pass.

#### Follow-up: Fly initial velocity and SpringRed source trace (2026-12-10)

- makeEnemy('fly') previously inherited generic vx = -65. AS3 Fly.setStats() calls landOnGround() when initially grounded, and landOnGround() sets vx = 0; the port now initializes Fly with zero horizontal velocity. A regression assertion covers this factory invariant.
- SpringRed.as confirms that sprBounce() starts its animation and registers the spring in Level.ALWAYS_ANIM_DCT. AnimatedObject's spring-contact path saves sprVX/sprNX, stops horizontal motion, calls sprBounce(), and registers the contacting object in SPRING_OBJS_DCT. At SpringRed.checkFrame() reaching the color End label, it launches every stored AnimatedObject with its saved horizontal velocity and vertical impulse -defSpringPwr (500), then clears the dictionary. Non-Character objects such as Fly use 500.
- The web port's current SpringEntity/compressTimer flow is player-focused and does not preserve an object queue, saved horizontal velocity, or delayed launch on the spring animation's end frame. Do not approximate this with an immediate bounce: it contradicts the observed AS3 animation/queue ordering.
- SpringRed.as also changes its collision points to a raised spring surface and restores the prior points during its animation; this dynamic collision geometry is not modeled by the current static SpringEntity.

Decision: fix the proven Fly spawn-velocity mismatch now; defer Fly-SpringRed integration until the port models the spring animation lifecycle and queued AnimatedObject handoff, with tests for both Character and non-Character launch behavior.
#### Follow-up: Bowser and BowserBridge registration audit (2026-12-10)

Source evidence:
- Bowser.as assigns level.bowser in its constructor and again in rearm(), but explicitly skips this assignment for BowserFake. cleanUp() clears the pointer only when it points to that instance.
- BowserFake extends Bowser, so it inherits the boss behavior, but its base constructor is intentionally excluded from the real-boss registry by the this-is-BowserFake check. Its own movement bounds are also local to the fake.
- BowserBridge.rearm() calls the base lifecycle and appends the instance to level.bbVec, creating the vector when needed.
- Level construction registers each BowserBridge in bbVec. BowserAxe.setUpBridge()/touchPlayer() sorts that vector by descending x; the axe then consumes its first element at each timer tick, starts its break animation, and shifts it from the vector. The real Bowser receives breakBridgeStart(), breakBridgeInc(), and breakBridgeEnd() callbacks through level.bowser.
- Bowser.breakBridgeStart() changes state to breakingBridge, stops horizontal and vertical velocity, enables gravity suppression, disables hit response, and marks gotAxe. Each bridge timer tick alternates fallStart/fallEnd. breakBridgeEnd() releases gravity suppression and stops the animation; it does not immediately call die().

Port comparison:
- The port does not maintain explicit level.bowser or bbVec registries. It derives boss candidates from state.enemies and bridge membership from bridge tiles in state.tiles. This can be a valid data-driven representation, but the behavior must preserve the distinction between the real Bowser and BowserFake.
- Current physics bridge-collapse completion marks both bowser and bowser_fake enemies dead and applies the same fall response. This conflicts with the AS3 registry: BowserFake is deliberately never assigned to level.bowser, so BowserAxe's real-Bowser bridge sequence is not initiated by that fake instance.
- Current axe activation also starts bridgeCollapse whenever bridge tiles exist; the original BowserAxe only starts the bridge timer when level.bowser exists and is alive/not destroyed. If there is no registered real Bowser, it directly gives the axe to the player and ends the axe interaction.
- The port removes bridge tiles from right to left, broadly matching the descending-x bbVec order. However, it currently has no test proving same-x piece ordering, per-piece animation replacement, or the real-Bowser breakBridgeStart/inc/end state transitions.
- The current port's bridge completion immediately sets Bowser state to dead. The original instead enters breakingBridge, holds position while the pieces are removed, then releases gravity and lets the normal fall/death lifecycle continue. These are distinct phases and should not be collapsed into a single dead-state transition without a behavior comparison.

**Decision:** keep the existing derived-state architecture; do not add redundant Bowser or bridge registries solely to imitate AS3 storage. Before claiming parity, correct the fake-versus-real Bowser distinction and model the bridge sequence as explicit phases (start, per-piece animation/tick, end/fall). Add tests for a real Bowser, a BowserFake without a real Bowser, a missing/dead Bowser, and ordered bridge pieces. Preserve the current source files under src/com/ as read-only references.
#### BowserFake bridge-drop correction (2026-12-10)

The audited mismatch is now corrected in the port:
- Axe activation only enumerates/collapses bridge tiles when an active real Bowser exists. BowserFake is excluded, matching the AS3 constructor's explicit decision not to assign level.bowser for that subclass.
- Bridge-collapse completion applies the fall/death transition only to an active real Bowser; BowserFake remains unaffected.
- Regression tests cover a fake-only bridge encounter and a mixed real/fake encounter where only the real Bowser is dropped.

This narrows the remaining gap: the real Bowser's complete breakingBridge start/inc/end animation and gravity-release lifecycle is still represented by the port's simpler bridge-collapse/death transition. Bridge piece visual replacement and exact per-piece timer cadence also still require parity validation.
#### Bowser bridge phases implemented (2026-12-10)

- Axe activation now puts the registered real Bowser into a dedicated `breaking` phase: horizontal/vertical velocity are zeroed and gravity is disabled, matching `Bowser.breakBridgeStart()`.
- Each bridge-piece timer tick alternates `fallStart` and `fallEnd`, matching `breakBridgeInc()` stop-frame alternation.
- After the final bridge piece, Bowser enters a distinct `falling` phase, remains an active enemy, keeps horizontal velocity at zero, and gravity is re-enabled. The renderer holds the `fallEnd` pose; bridge completion no longer marks Bowser dead or awards a death score.
- The dedicated phase bypasses ordinary Bowser AI and shooting while the bridge sequence/fall is active.

Remaining validation: compare exact frame-label availability and gravity timing in browser assets; determine original off-screen cleanup/level-clear interaction. The implementation intentionally does not invent a death transition.
#### SpringRed queue and timing implementation (2026-12-10)

- Corrected the source interpretation: AnimatedObject.groundBelow() queues only Character instances. Fly and other enemies are not spring-launched; they land on the spring as ordinary ground. The port now gives gravity-affected enemies a spring top-surface landing path, and Fly enters its ordinary grounded/timed-jump cycle there.
- The supplied Trilogy 1.2.03 SWF was decompressed and its com.smbc.ground.SpringObj symbol (sprite ID 1326) inspected: brownStart is frame 0 and brownEnd is frame 4. Together with AnimationTimers.DEL_MIN_FAST = 50ms, this establishes a four-interval, 200ms brown spring sequence.
- Player contact now saves horizontal velocity and x-position, holds the character on the spring while the sequence runs, and launches at its end with -500 (SpringRed.defSpringPwr), restoring the saved horizontal velocity. The red/green distinction no longer changes the normal launch impulse or makes jump input alter it.
- Renderer frame selection follows the five-frame brown sequence at 20fps. The queue is cleared after launch.
- The AS3 springBoost path can select boostSpringPwr (1000 for SpringRed, character-specific values for SpringGreen); the port has no corresponding character state yet, so that special boost remains explicitly unsupported.

Validation note: the SWF timing/frame labels are confirmed against the supplied 1.2.03 asset. Verify that the active target build uses the same SpringObj timeline before claiming exact animation parity.
#### Spring boost implementation (2026-12-10)

- Character.pressJmpBtn() sets springBoost only when onSpring is true. The port now detects a fresh jump press while the player is queued during spring compression and remembers that boost until launch.
- SpringRed boosted impulse is 1000 for every character.
- SpringGreen boosted impulse follows the exact SpringGreen constructor class mapping: Mario/Luigi 2750; MegaMan/Bass 3000; Bill 2150; Link/Ryu 2750; Samus 1750; Simon 4250; Sophia 3500. Bass inherits MegaManBase.
- Normal (non-boosted) launch remains 500. Horizontal velocity is restored from sprVX equivalent. Boost state and buffered jump are cleared on launch.
- Regression coverage includes all ten playable character IDs across the applicable red/green boost values.
#### Character-specific springLaunch hooks audited (2026-12-10)

- Ryu overrides Character.springLaunch(): after the base hook, it exits damage state if needed and starts the flip unless the current state is ST_ATTACK. Ryu.startFlip() resets the existing FLIP_TMR when running, switches to FL_FLIP_START, assigns FLIP_ANIM_TMR as mainAnimTmr, and starts FLIP_TMR. This was initially recorded as a port gap; see the implementation follow-up below.
- Simon overrides springLaunch(): after the base hook, it sets launchedFromGreenSpring only for SpringGreen and exits damage state if needed. Simon.landOnGround() clears that flag. While the game is in GS_PLAY, Simon.classicMode returns false while launchedFromGreenSpring is true, regardless of the configured _classicMode. This was initially recorded as a port gap; see the implementation follow-up below.
- The AS3 search found no other Character subclass springLaunch overrides beyond Ryu and Simon. The base Character.springLaunch() itself is empty.
- At the time of this audit, these two character-specific effects were open parity gaps. Their implementation and remaining acceptance criteria are recorded in the follow-up section below.

#### Ryu and Simon springLaunch behavior implemented (2026-12-10)

- Ryu now starts a 400ms spring-flip window only when 'attackTimer' is inactive, matching the AS3 'cState != ST_ATTACK' guard and 'FLIP_TMR = new CustomTimer(400, 1)'. The renderer starts at 'flipStart' and advances the flip labels on the 'ANIM_FAST_TMR' cadence (1000/30ms), then returns to the ordinary airborne pose when the one-shot window expires. The AS3 source defines 'FLIP_ANIM_TMR = AnimationTimers.ANIM_FAST_TMR'; the port models this with a 30fps frame selector.
- Simon now sets 'launchedFromGreenSpring' only when a queued launch completes from a green spring. In classic power-up mode, horizontal air steering and facing changes are suppressed during that window, matching 'Simon.movePlayer()'s 'onGround || !classicMode' branch. The temporary override is cleared when floor/platform contact is resolved, matching 'Simon.landOnGround()'. The configured settings snapshot is not mutated.
- Regression tests verify Ryu's 400ms timer and attack exclusion, Simon's green-only launch flag, temporary air-control override, and landing cleanup.
- Automated checks run locally on Windows: targeted Vitest cases passed (2/2), 'bun run lint' passed, and 'bun run build' passed. The build retains the existing >500KB chunk-size warning. Full test suite and browser comparison remain required.
- Remaining visual acceptance: compare the Ryu spring flip's exact SWF label cadence and final frame against the original in-browser. The AS3 timer constants are source-confirmed, but this implementation still requires visual verification across Ryu skins. Also verify Simon's movement transition in an actual green-spring level, including takeoff while attacking/damaged.


#### Bowser bridge timer cadence correction (2026-12-10)

- BowserAxe.as defines 'killBridgeDur = 75' and constructs 'CustomTimer(killBridgeDur, level.bbVec.length)'. Each timer event breaks exactly one bridge segment, shifts it from the descending-x vector, and calls Bowser.breakBridgeInc().
- The port previously used a 40ms initial delay and 55ms repeat interval. Both are now 75ms, matching the source timer. The regression test checks that a segment remains intact after 50ms and the real Bowser enters the falling phase only after the additional 25ms.
- The bridge sequence freezes the player with 'Level.freezePlayer()' (gameState='freezePlayer') until killBridgeTmrCompLsr() unfreezes the player. This prevents ordinary area traversal during the sequence; the per-area cache therefore does not need to persist an in-flight bridge timer for normal gameplay. Bowser's own bridge phase remains part of the cached enemy state.
- Bowser.rearm() only delegates to LevObj.rearm() and restores the real-boss level pointer; BowserFake is explicitly excluded. BowserBridge.rearm() re-registers the bridge object in bbVec. The port continues to derive the ordered bridge segments from bridge tiles instead of duplicating these AS3 registries.
- Remaining gap: the port still replaces each bridge tile with empty/broken debris rather than instantiating the original BowserBridge break clip. Exact bridge-segment animation, timer cadence under frame throttling, and Bowser's post-bridge fall/off-screen lifecycle still require visual validation.
