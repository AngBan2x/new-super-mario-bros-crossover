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

## Auditoría de animación terrestre contra el SWF (4 de diciembre)

Se contrastaron `Sophia.as`, los clips extraídos de `sprites-manifest.json` y `getSophiaRenderPose()` / `renderer.ts`. Esta revisión se limita a la secuencia de animación y sus offsets; no sustituye una comparación visual cuadro a cuadro en navegador.

### Postura de apuntado y desplazamiento de piezas

La fuente AS3 define `MOVE_PARTS_TMR` a 50 ms, `BASE_Y_SHIFT_INT = 4`, `WHEEL_X_SHIFT_INT = 2`, posiciones de rueda X `16/-16` y posiciones interiores `10/-10`. Por tanto, el movimiento normal hacia arriba/abajo se completa en tres ticks (150 ms): la base se desplaza 12 px y cada rueda 6 px hacia el centro. `updateSophiaAimPoseTimer()` usa pasos de `1/3` cada 50 ms y el renderizador aplica `-12 * progress` a la base y `-6/+6 * progress` a las ruedas. Es equivalente en los puntos de muestreo del temporizador original; no se ha encontrado discrepancia numérica en esta ruta.

### Giro horizontal

`BASE_TURN_TMR` usa 60 ms y dos ciclos. `SophiaBase` tiene las etiquetas `turnStart`, `turn-2` y `turnEnd`; `turnEnd` vuelve a la pose horizontal. El port representa esos intervalos con `sophiaTurnTimer` de 120 ms: `turnStart` durante el primer intervalo y `turn-2` durante el segundo. La duración y el orden coinciden con la fuente.

### Ruedas terrestres

El clip extraído `SophiaFrontWheel` / `SophiaBackWheel` contiene `start`, `roll-1`, `roll-3`, `roll-4` y `end`. `SophiaWheel.checkFrame()` sincroniza la rueda trasera con la etiqueta delantera y la retrocede un fotograma; `getSophiaBackWheelFrame()` implementa el ciclo de etiquetas equivalente, incluido el wrap `start` → `roll-4`. Los intervalos de `WHEEL_TMR` del original (100/70/45 ms según velocidad) coinciden con `getSophiaWheelFrameDelay()` y sus umbrales 40/120 px/s.

### Diferencia terrestre/acuática que debe conservarse

En salto acuático, `Sophia.checkState()` mantiene la base horizontal y llama `setUpWheelsForWater()`. `startWheelAnimation()` no libera la animación de la rueda delantera mientras está en el aire y bajo el agua, pero sí permite que la trasera alterne `water-1` / `water-2`. El renderizador del port conserva `front=start`, `back=water-1|water-2` en esa condición. No debe unificarse este comportamiento con el ciclo terrestre ni con el de las dos ruedas sincronizadas en hover.

### Datos extraídos relevantes

- `Sophia`: 28 frames; `main` es frame 1, las transiciones normal/invertida ocupan frames 2–18 y la secuencia de enredadera 20–28.
- `SophiaBase`: 7 frames (`horz`, `turnStart`, `turn-2`, `turnEnd`, `diag`, `up`, `open`).
- `SophiaFrontWheel` y `SophiaBackWheel`: 11 frames cada uno, con etiquetas de rodaje, agua y hover.
- Los offsets locales de los subclips del frame `main` se conservan desde el manifiesto; `overrideSubClipOffsets` se suma a esos offsets originales, no los reemplaza.

### Resultado

En estas rutas concretas, los valores temporales y desplazamientos implementados en TS concuerdan con los valores AS3 inspeccionados. No se justifica un cambio de runtime por esta revisión. Quedan pendientes la captura comparativa visual de cada pose (incluidas orientaciones rotadas), la secuencia de aterrizaje/bounce bajo diferentes velocidades y la validación de animación cuando una colisión interrumpe un cambio de orientación.

## Corrección: facing lógico al adherirse inmediatamente a otra superficie

La ruta AS3 `activateAttachToWall()` ejecuta `attachToWall()` y después invierte `scaleX` y `sophiaScaleX`. En los destinos válidos de esta ruta (suelo→techo y pared izquierda↔pared derecha), la combinación del `revScaleX` de origen/destino y esa inversión adicional conserva el facing lógico. La implementación inmediata del port ahora conserva `sophiaScaleX` y sincroniza también `facing`; las pruebas cubren ambas direcciones entre paredes y suelo→techo.

La interpretación inicial de este caso, registrada en el commit `a1fcfed`, era incompleta y queda supersedida por la corrección `e762c04`. La corrección distingue expresamente la adherencia inmediata del final de una transición temporizada: sus secuencias AS3 no aplican las mismas transformaciones.

## Corrección: completar el callback de adherencia inmediata a pared

La ruta AS3 `activateAttachToWall()` no termina al cambiar la orientación: recoloca el registro en `g.hBot`/`g.hLft`/`g.hRht`, actualiza el HRect, ejecuta `checkWallsForClimb(true, true)` y solo después llama `landOnGround()`. Esa segunda comprobación usa la geometría nueva, pero todavía lee los botones lógicos anteriores porque `setSophiaDirBtns()` se ejecuta después de `checkWallsForClimb()`.

El port omitía esa comprobación y el callback de aterrizaje en la ruta tardía `resolveSophiaSideContact()` (distinta de los contactos resueltos antes en el paso X/Y). Se añadió el reprobe con `checkZeroVelocity=true` y `disallowWallTransition=true`, conservando para ese único chequeo el mapeo de botones de la orientación de origen. También se reprodujo el estado de aterrizaje de `landOnGround()` (liberación del salto, limpieza de objetivo y rebote de chasis de 60 ms). La posición inicial de la pared destino se fija en el borde `g.hBot`; el reprobe resuelve el soporte cercano, por lo que puede ajustar el valor final según los bloques contiguos.

Regresiones: contacto con pared opuesta y snap tras el reprobe, facing lógico, rebote de aterrizaje y reenganche durante salto de pared. Validación: suite completa 8 archivos, 368/368 pruebas; TypeScript, build y `git diff --check` correctos. Bundle principal 503.99 kB; se mantiene la advertencia Vite de >500 kB. Commit `f502b0a` publicado en `gpt/web-port`.

## Contacto inmediato con la pared opuesta: secuencia posterior al anclaje

La comparación de `Sophia.activateAttachToWall()` (AS3) con `resolveSophiaSideContact()` encontró que el port realizaba el cambio de orientación y terminaba el contacto, pero omitía la secuencia que el original ejecuta inmediatamente después de `attachToWall()`:

1. `checkWallsForClimb(true, true)` vuelve a evaluar el soporte con velocidad tangencial cero permitida y prohíbe iniciar otra transición durante esta comprobación.
2. Esa evaluación ocurre antes de `setSophiaDirBtns()`, por lo que los botones todavía están mapeados según la orientación anterior. El port conserva ese mapeo explícitamente en esta única llamada.
3. `landOnGround()` limpia el salto dirigido y sus temporizadores, marca la liberación del salto e inicia la pose de rebote de 60 ms.

Se añadió la secuencia equivalente para contactos con bloques y plataformas móviles. La prueba de integración fuerza la entrada durante el cambio de pared y verifica la orientación final, el rebote, la limpieza del objetivo de salto y que no se encadene otra transición. No se modificó el cálculo general de movimiento tangencial.

Validación: suite completa 8 archivos, 368/368 pruebas; `npm run lint`, build de producción y `git diff --check` correctos. El bundle principal es 503.99 kB (gzip 148.75 kB), con la advertencia conocida de Vite por superar 500 kB. Commit `f502b0a` publicado en `gpt/web-port`.

### Plataforma lateral: velocidad normal al adherirse

`activateAttachToWall()` conserva `lastVy` al engancharse a un bloque normal, pero no lo restaura cuando el `Ground` destino es una `Platform`: `wallTransStart()` ya había puesto ambas velocidades a cero. El port preservaba `vy` también para plataformas. Ahora `attachSophiaToSurfaceImmediately()` distingue ese caso y deja `vy=0` en la plataforma, manteniendo la velocidad tangencial en contactos con bloques. Regresión unitaria añadida. Validación: suite completa 8 archivos, 369/369; TypeScript, build y diff check correctos. Bundle 504.00 kB; aviso de chunk de Vite sigue siendo no bloqueante. Commit `1495748` publicado.

## Auditoría de audio propio de Sophia y procedencia de recursos

Se contrastaron las llamadas de `Sophia.as`, los identificadores de `SoundNames.as`, `SoundInfo.as`, `src/utils/audio.ts` y los SWF suministrados en los archivos originales.

### Discrepancias verificadas

- El AS3 declara y usa `SFX_SOPHIA_JUMP`, `SFX_SOPHIA_LAND` y `SFX_SOPHIA_HOVER`; `landOnGround()` reproduce `SN_LAND`, `jump()` reproduce `SN_JUMP` y el hover busca/reproduce `SN_HOVER`.
- El port no tiene cues `sophiaJump`, `sophiaLand` ni `sophiaHover` en `SoundCue`/`EXTRACTED_BUFFER_MAP`. La física utiliza el cue genérico `jump` para saltos de Sophia, y no reproduce un cue propio en el aterrizaje o el inicio de hover.
- Las declaraciones `[Embed(... SmbcSounds.swf ...)]` para los sonidos Sophia aparecen comentadas en `SoundInfo.as`. No hay `SmbcSounds.swf` ni WAV/MP3 Sophia correspondientes en `public/assets/extracted/sfx`.
- El SWF 3.1.21 proporcionado no contiene tags `DefineSound`; el SWF offline 4.0 contiene 13 definiciones de sonido, pero ninguna exportación identificada como sonido Sophia.
- El SWF 1.2.03 sí contiene exports `SophiaJumpSnd`, `SophiaLandSnd`, `SophiaHoverSnd` y otros. Por ejemplo, `SophiaLandSnd` es el ID 1941, ADPCM SWF mono a 11025 Hz, con 1093 muestras. Esto demuestra que hay una versión antigua del recurso, pero no que sus muestras sean idénticas a las usadas por 3.1.21.

### Decisión

No se sustituyen los sonidos ausentes por muestras de 1.2.03 ni por tonos sintetizados: sin comparar la procedencia/versión de `SmbcSounds.swf`, esa sustitución sería una suposición y no paridad 1:1. El bloque queda documentado como una brecha real de audio, con dependencia del paquete de sonidos exacto de la versión objetivo. Cuando se recupere ese SWF o sus muestras exportadas, se podrán añadir los cues propios de Sophia y pruebas de resolución de assets.


## Facing al completar una transición temporizada

La ruta normal `wallTransEnd()` no pasa por `activateAttachToWall()`: `attachToWall()` reconstruye `sophiaScaleX` a partir del `scaleX` de display que conserva la superficie de origen y del `revScaleX` destino. Por tanto, el facing final depende de ambos extremos, no solo del destino. El port ahora calcula `facingFinal = facingOrigen × signo(reverseOrigen) × signo(reverseDestino)` al finalizar `finishSophiaWallTransitionOffset()` y actualiza tanto `sophiaScaleX` como `facing`.

Se añadieron pruebas para las ocho transiciones adyacentes válidas (suelo/techo ↔ paredes izquierda/derecha), con ambos signos de facing inicial. Esto evita aplicar la regla de adherencia inmediata al final de una transición temporizada. Validación: 8 archivos, 377/377 pruebas; `npm run lint`, build y `git diff --check` correctos. Bundle principal 504.05 kB (gzip 148.77 kB), con aviso Vite >500 kB. Commit `e762c04` publicado.

## Dirección de giro al alcanzar el borde de una plataforma desde una pared

La comparación de la rama vertical de `Sophia.checkWallsForClimb()` encontró que el port tenía invertidos los destinos del giro desde una plataforma lateral. El original ejecuta `wallTransStart(attachedToPlatform, WALL_BOTTOM_STR, true)` para `sophiaLftBtn` (destino suelo) y `WALL_TOP_STR` para `sophiaRhtBtn` (destino techo). Como `mapSophiaDirectionalInput()` ya entrega los botones locales, `getSophiaWallPlatformTransition()` debe mapear `left → floor` y `right → ceiling`.

Se corrigió la tabla y se actualizaron sus pruebas. La rama horizontal de borde de plataforma fue cotejada por separado y mantiene el mapeo AS3: desde suelo usa Abajo para girar; desde techo usa el botón tangencial correspondiente al sentido de movimiento. Validación completa: 8 archivos, 377/377 pruebas; lint, build y diff check correctos. Bundle principal 504.05 kB (gzip 148.76 kB). Commit `c42c25e` publicado.

## Pose de aterrizaje al encadenar un giro desde una plataforma

`landOnGround()` siempre coloca `SophiaBase` en la pose de rebote (+4 px), pero solo inicia el temporizador de 60 ms cuando `cState != ST_WALL_TRANS`. Si el reprobe inmediato de `activateAttachToWall()` inicia otro giro desde una plataforma, la pose +4 px debe permanecer durante toda la transición y desaparecer al ejecutar `attachToWall()`/`resetAllParts()` al final. El port ahora representa ese caso con `sophiaLandingBouncePose`, separado del temporizador normal; `finishSophiaWallTransitionOffset()` y la cancelación limpian el estado. Se añadió una prueba integrada que verifica el offset renderizado durante el giro encadenado y otra que verifica su limpieza al terminar.

Validación: suite completa 8 archivos, 378/378 pruebas; TypeScript, build y diff check correctos. Bundle principal 504.29 kB (gzip 148.81 kB), con aviso Vite >500 kB. Commits `7ce13f6` y `32df840` publicados.

## Estado `engagedHover` tras soltar el botón

`Sophia.as` distingue `hover` (empuje activo) de `engagedHover` (modo que sigue comprometido después de soltar el botón o agotar el combustible). `groundOnSide()` y `groundAbove()` bloquean el contacto mientras `engagedHover` siga activo; `checkState()` tampoco reanuda el movimiento de superficie hasta que el modo se desactiva. El port estaba pasando `sophiaHovering` (equivalente a `hover`) a las decisiones de contacto, por lo que permitía una adhesión prematura cuando `sophiaHovering=false` pero `sophiaHoverEngaged=true`.

Se corrigieron los cuatro puntos de contacto para usar `sophiaHoverEngaged` y se añadió esa misma condición al guard de movimiento de superficie. Las regresiones reproducen el estado posterior a soltar el botón y confirman que no se adhiere a la pared opuesta ni al techo. Validación: suite completa 8 archivos, 382/382 pruebas; lint, build y diff check correctos. Bundle principal 504.35 kB (gzip 148.82 kB). Commit `911b69b` publicado.

## Pose acuática: distinguir natación aérea de superficie adherida

`Sophia.checkState()` solo ejecuta `setUpWheelsForWater()` y `resetAllParts()` en la rama aérea; la rama `onGround || ST_CLIMB` conserva la pose de aterrizaje o escalada. `enterWater()` sí fuerza el fotograma horizontal de `SophiaBase`, pero no reinicia las piezas cuando `cState == ST_CLIMB`. El port calculaba el reset acuático por `inWater && (classicMode || !jumpRise)` sin distinguir contacto: al estar adherida o recién aterrizada, anulaba también el offset vertical de base.

El reset de agua ahora se aplica exclusivamente en la rama aérea (`!onGround` y sin superficie de soporte). En suelo y superficies adheridas se conserva el rebote/offset y se permite que el temporizador de apuntado cambie la base a `diag`/`up`; el agua no fija permanentemente la base en horizontal ni cambia las ruedas de escalada por las de natación. Se añadieron regresiones para aterrizaje acuático y para apuntar hacia arriba mientras Sophia escala bajo el agua.

Validación: suite completa 8 archivos, 382/382 pruebas; lint, build y diff check correctos. Bundle principal 504.37 kB (gzip 148.82 kB). Commits `fc2919a` y `9a3e0f6` publicados.
