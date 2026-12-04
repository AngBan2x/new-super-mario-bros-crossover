# Auditoría del ciclo completo de hover de Sophia — 2026-12-04

## Alcance y fuentes

Se contrastó el ciclo de combustible del original AS3 con el port TypeScript:

- `src/com/smbc/characters/Sophia.as`: `activateGainHoverTmr()` y `activateLoseHoverTmr()` (aprox. líneas 1626–1645); `gainHoverTmrHandler()` y `loseHoverTmrHandler()` (aprox. líneas 3050–3074); `enterWater()` y `deactivateHoverMode()`.
- `src/engine/physics.ts`: acumuladores `sophiaHoverDrainTimer` y `sophiaHoverRechargeTimer`, activación, agotamiento y recarga (aprox. líneas 1740–1811).
- `src/engine/sophia.ts`: presentación basada en `sophiaHoverEngaged`.

## Comportamiento confirmado en el original

1. El drenaje consume una unidad cada 300 ms; la recarga recupera una unidad cada 2000 ms.
2. `activateLoseHoverTmr()` pausa el temporizador de recarga y reanuda el drenaje conservando el tiempo parcial. `activateGainHoverTmr()` hace lo inverso. No reinician el intervalo al cambiar de actividad.
3. Al llegar a cero, `loseHoverTmrHandler()` activa `frictionY`, deja `hover=false`, inicia la recarga, fija ambas ruedas en `FL_WHEEL_HOVER`, detiene el sonido y para el temporizador de drenaje. No llama a `deactivateHoverMode()` en ese punto: `engagedHover` se conserva, por lo que la pose de hover no se confunde con el estado de propulsión activa.
4. La recarga se detiene al alcanzar `HOVER_MAX`. Entrar en agua sí ejecuta `deactivateHoverMode()`, que termina el modo de hover por completo.

## Estado del port y pruebas añadidas

La implementación TS ya conservaba los intervalos parciales y separaba `sophiaHovering` (propulsión activa) de `sophiaHoverEngaged` (pose/estado de hover). La rama de agotamiento pone `sophiaHovering=false` sin borrar `sophiaHoverEngaged`; el renderer utiliza el segundo estado para la presentación. La entrada en agua pasa por `deactivateSophiaHover()`.

Se añadieron dos regresiones deterministas en `src/__tests__/physicsCollision.test.ts`:

- Agotar el último punto de combustible: verifica que se detenga la propulsión, el combustible llegue a cero, el estado de hover comprometido se conserve y el temporizador de drenaje quede preparado para el siguiente ciclo.
- Recargar desde cero: verifica que el combustible llegue exactamente a `maxHoverFuel` y que el intervalo de recarga vuelva a 2 segundos.

Commit: `382a174` — `test: cover Sophia hover exhaustion and full recharge`.

## Resultado y límites

No se encontró una discrepancia de runtime demostrable en el agotamiento ni en la recarga máxima; por eso no se alteró `physics.ts`. Esta tanda aumenta la cobertura a 294 pruebas. El resultado automatizado no valida por sí solo el sonido, el frame real de las ruedas ni la temporización audiovisual exacta del SWF: esos puntos siguen requiriendo comparación visual en navegador.

## Siguientes verificaciones

- Reproducir agotamiento con el botón de salto mantenido y liberado en distintos frames.
- Verificar transición de rueda y sonido al entrar/salir de hover, agotarse el combustible y entrar en agua.
- Comprobar interrupciones por daño, muerte, tuberías, cambio de nivel y fin de nivel, verificando pausa/reinicio de ambos temporizadores.
- Comparar el indicador visual de combustible con `SophiaHoverBar.updateDisplay()` en cada evento de 300/2000 ms.

## Entrada en agua

El original `Sophia.enterWater()` termina el modo comprometido llamando a `deactivateHoverMode()`. En el port, el estado de agua se deriva de `state.areaType === 'water'`; la rama Sophia llama a `deactivateSophiaHover()`, borra `sophiaHovering` y `sophiaHoverEngaged`, y activa la pose de salida durante 60 ms. Se añadió una regresión que configura el área como agua y comprueba esos estados, la transición de salida y que el temporizador de drenaje no siga consumiéndose.

Commit: `76b6a58` — `test: cover Sophia hover water deactivation`.

## Sonido de hover: recurso pendiente de verificación

- `Sophia.as` define `SN_HOVER` como `SoundNames.SFX_SOPHIA_HOVER` y solicita `SND_MNGR.playSound(SN_HOVER)` al iniciar hover; `stopHoverSound()` se llama al soltar, agotar o desactivar.
- `SoundNames.as` declara `SophiaHoverSnd`. `SoundInfo.as` contiene una referencia `Embed` a `SmbcSounds.swf` y la clasifica como `LoopingSoundEffect`, pero esas líneas están comentadas en el checkout.
- El port no declara un `sophiaHover` en `SoundCue` ni un buffer correspondiente. Tampoco están presentes `SmbcSounds.swf` o `SophiaHoverSnd` en el repositorio ni entre los SFX extraídos (12 archivos).
- No se ha fabricado un efecto sustitutivo: falta localizar y verificar el recurso original y confirmar su disponibilidad en el build publicado. La paridad del audio de hover queda abierta; el comportamiento de estado y temporizadores sí tiene cobertura.

## Interrupción del hover al tocar la bandera

La comparación de `Sophia.slideDownFlagPole()` con `updatePlayerPhysics()` confirmó un desfase de un frame: el original desactiva el hover comprometido dentro de la llamada que inicia el descenso; el port lo hacía al procesar `goalState.phase === 'sliding'` en el siguiente frame. Durante ese intervalo el renderer todavía podía recibir `sophiaHoverEngaged=true` y conservar la pose de hover.

Se adelantó `deactivateSophiaHover()` al punto exacto en que se detecta el contacto con la bandera. La inicialización geométrica y el movimiento del descenso siguen en la fase `sliding`, sin duplicar ni alterar su temporización. La prueba de contacto ahora comienza con Sophia en hover y verifica que ambos flags se limpien inmediatamente, que la transición de salida comience en 60 ms y que el timer de entrada no permanezca activo.

Validación: 8 archivos, 295 pruebas.

CI para el cambio de bandera: ejecución `47406917691`, concluida con éxito (tests, type-check y build). Validación local adicional: lint, build, `extract:check` y `git diff --check` correctos.

## Entrada en tubería vertical

`Sophia.enterPipeVert()` en el original rechaza la entrada si Sophia no está en orientación de suelo o está en transición de pared; si la acepta, detiene la animación de ruedas y todos los temporizadores, fija las ruedas en la pose de aterrizaje y fuerza el chasis horizontal antes de delegar el movimiento de tubería a `Character.enterPipeVert()`.

En el port, el estado de tubería vertical se inicia después de la actualización de la física del frame. Se añadió el reset de `sophiaHoverExitTimer`, `sophiaHoverTransitionTimer`, `sophiaWheelTimer` y `walkFrame` al confirmar la entrada, para no conservar la pose `hoverTrans`/animación de ruedas dentro de la tubería. El temporizador de rebote del chasis conserva su fracción restante y queda pausado mientras `pipeState` está activo, reflejando `stopTimers()`.

Se añadió una prueba que inicia con la transición de salida y rebote activos, comprueba la pose de ruedas al entrar y verifica que el rebote no avance durante el transporte. Validación local: 8 archivos, 296 pruebas; TypeScript y build correctos.

## Elegibilidad para entrar en tuberías

La implementación original de `Sophia.enterPipeVert()` y `Sophia.enterPipeHorz()` exige orientación inferior (`ROT_WALL_BOT`) y rechaza la transición mientras `ST_WALL_TRANS` está activa. El chequeo de tuberías del port solo exigía `onGround`, por lo que no reproducía explícitamente ambas precondiciones de Sophia.

Se añadió una condición compartida para las dos direcciones: Sophia solo puede entrar si `getSophiaGeometry(p).orientation === 'floor'` y no hay transición de pared activa. Los demás personajes conservan su condición previa. Cuatro casos de regresión cubren tubería vertical/horizontal frente a adhesión a pared y frente a transición activa.

Validación local: 8 archivos, 300 pruebas; TypeScript y build correctos.
