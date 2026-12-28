# Informe de progreso — Sophia — 2026-12-04

## Trabajo realizado

### Contraste con el original

Se revisaron los fuentes AS3 versionados en el repositorio:

- `Sophia.as`: física, temporizadores, controles, transición y salto entre superficies, aterrizaje, hover, final de nivel.
- `Character.as`: secuencia genérica del mástil, delay, auto-walk y transición de música.
- `SophiaBase.as`, `SophiaWheel.as`: animación de chasis/ruedas y recolor.
- `SophiaHoverBar.as`: posición (30,100) y frame `hoverRemaining + 1`.
- `SophiaPickup.as`: sonido específico de recogida.
- `SophiaBullet.as`: muzzle offsets, direcciones, triples, homing, velocidad y animación.
- `FlagPole.as`, `CastleFlag.as`: soporte del mástil y bandera del castillo.

### Corrección de runtime

Se corrigió un estado incompleto al aterrizar durante un salto descendente desde el techo. La colisión ya convertía la geometría a orientación de suelo, pero dejaba activo `jumpRise` y el objetivo fijo. Eso podía conservar el estado de salto sin velocidad y producir el desplazamiento vertical en el aire reportado.

La resolución ahora cancela el salto fijo, limpia objetivos/timer, marca el salto como liberado y fija la velocidad vertical a cero tras el contacto.

Commits:
- `5c9ace1` — fix: end Sophia ceiling jump on solid contact.
- `878b63e` — test: cover Sophia ceiling jump landing collision.
- `4e5eb73` — refactor: isolate Sophia ceiling landing transition.
- `ed4cd7b` — test: verify Sophia ceiling landing state reset.
- `0d7c59d` — docs: record deep Sophia source parity audit.
- `1851bb5` — docs: add Sophia progress report for December 4.

## Parámetros originales verificados

| Sistema | Valor/ciclo original |
|---|---|
| Impulso de salto | 400 |
| Altura normal vertical | 82 px |
| Recorrido de salto horizontal | 130 px |
| Ruedas | 45 ms rápido |
| Rebote del chasis | 100 ms rápido |
| Giro del chasis | 60 ms |
| Recolocación chasis/ruedas | 50 ms por paso |
| Transición de pared | 25 ms por frame |
| Rebote al aterrizar | 60 ms |
| Consumo hover | 300 ms por unidad |
| Recarga hover | 2000 ms por unidad |
| Pickup Triple Missile | +6 |
| Pickup Homing Missile | +2 |
| HoverBar | (30,100), frame = combustible restante + 1 |

## Corrección adicional — misiles teledirigidos

**Rectificación:** esta primera lectura fue incorrecta y queda supersedida por la revisión conjunta de `SophiaBullet.as`, `AnimatedObject.updateObj()` y `LevObj.updateLoc()` documentada más abajo. `deactivateMissile()` desactiva las actualizaciones fuera de pantalla, pero el misil visible sigue integrando su velocidad retenida durante el intervalo de expiración de 2.000 ms. La implementación anterior que lo congelaba en pantalla no era fiel y se corrigió posteriormente para que continúe avanzando mientras está visible. Los commits `291c1ca`, `a6c81a5` y `9d8b80c` registran la hipótesis inicial, no el comportamiento final.

## Estado de validación

La corrección de aterrizaje desde techo y su regresión pasaron CI en el commit `ed4cd7b` (8 archivos de prueba, 283 pruebas, TypeScript y build). La nueva corrección de misil homing también pasó CI en el commit `260c0bf`: `Run tests`, `Type-check` y `Build` completados correctamente. [Ejecución CI #616](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/47377469203). El siguiente trabajo de paridad se mantiene en curso.

## Pendientes de paridad

1. Completar matriz de contacto/adhesión de pared, techo, bloques, plataformas, esquinas y huecos contra `Sophia.checkWallsForClimb()`.
2. Alinear salto desde las cuatro orientaciones, incluido el corte del segmento al contactar otra superficie.
3. Verificar inversión de movimiento, orientación del chasis y transición animada de dirección cuando se apunta arriba.
4. Comparar hover y barra por eventos de 300/2000 ms, sin corrección visual arbitraria.
5. Aislar recolor de chasis/ruedas/HUD del flash propio de proyectiles.
6. Replicar offsets, ángulos y selección de sprites de cada orientación en proyectiles normales, Triple y Homing; Triple conserva su orientación inicial, Homing actualiza rotación hacia objetivo.
7. Verificar generación, recogida, selección y recarga de munición en modos moderno y clásico.
8. Replicar fin de nivel con Sophia desde suelo, pared, techo y hover: slide, bandera, pausa, auto-walk y castillo.

## Criterio de cierre

No se declarará paridad 1:1 solo por compilar o pasar pruebas unitarias. Cada sistema debe compararse contra el código AS3, los clips/frames originales y el comportamiento en navegador. La próxima ronda de pruebas del usuario queda pendiente hasta publicar una tanda coherente de correcciones.


## Fase siguiente — matriz de transiciones de paredes

Se volvió a contrastar la rama vertical de `Sophia.checkWallsForClimb()`: el original separa las sondas normales (24 px) e invertidas (8 px), comprueba soporte y espacio libre, y selecciona suelo/techo según el sentido tangencial. El port ya modelaba estas ramas, pero la cobertura automatizada estaba concentrada en casos de pared izquierda y movimiento ascendente.

Se añadió una matriz de regresión basada en la hitbox orientada extraída del SWF, para ambas paredes, ambos sentidos verticales y las rutas normal e invertida. Las coordenadas de prueba se derivan de los planes geométricos, evitando fijar manualmente una única configuración.

No se detectó una divergencia de runtime demostrable en esta comparación, por lo que no se alteró la física. Esta tanda amplía cobertura y deja más protegidas las transiciones que habían presentado problemas.

Commits:
- `8454d63` — primera incorporación de la matriz de transición.
- `fc4580b` — ajuste de la matriz para derivar coordenadas de la hitbox real orientada.
- `b413b23` — documentación de la fase.


## Temporizadores de hover — pausa y reanudación

Se contrastó el ciclo de `LOSE_HOVER_TMR` y `GAIN_HOVER_TMR` del original con los dos acumuladores del port. El comportamiento relevante es conservar el tiempo parcial: al activar hover se pausa la recarga; al soltar el botón se pausa el drenaje y se reanuda la recarga desde el punto donde quedó.

Se añadió una regresión de física para comprobar ambos lados del ciclo, incluida la reanudación tras mantener hover. No fue necesario modificar runtime: la lógica existente ya conserva ambos intervalos. La primera ejecución detectó que faltaba desbloquear `UPG_hover` en el fixture; se corrigió la prueba y CI `47391314698` pasó en `336bfec` (tests, TypeScript y build).

## Ciclo completo del hover de Sophia — agotamiento y recarga máxima

Se amplió la comparación AS3/TS desde la pausa y reanudación parcial hasta el agotamiento del combustible y la recarga completa. El original detiene `hover` al llegar a cero, activa `frictionY`, inicia la recarga y mantiene `engagedHover` para conservar la pose de ruedas; solo una desactivación explícita (por ejemplo, al entrar en agua) termina el modo comprometido.

Se añadieron dos pruebas: agotamiento del último punto sin borrar el estado comprometido y recarga desde cero hasta el máximo, verificando que el intervalo vuelva a 2000 ms. No se modificó runtime porque el comportamiento existente coincide con la secuencia AS3 contrastada.

- Commit: `382a174` — `test: cover Sophia hover exhaustion and full recharge`.
- Validación local: 8/8 archivos, 294/294 pruebas; TypeScript, build de producción y verificación de assets correctos.
- Auditoría detallada: `docs/sophia-hover-lifecycle-audit-2026-12-04.md`.

La transición visual exacta de ruedas/sonido, daño, agua, tuberías y cambio de nivel siguen pendientes de comprobación visual y de secuencia completa; no se declara paridad total.

## Interrupción del hover por agua

Se añadió una regresión de entrada en agua: el estado del área (`areaType: water`) debe cancelar la propulsión y el estado comprometido de hover, activar la pose de salida de 60 ms y dejar de consumir el temporizador de drenaje. No se requirió corrección de runtime.

- Commit: `76b6a58` — `test: cover Sophia hover water deactivation`.
- Validación local: 8 archivos y 295 pruebas; `tsc --noEmit` y `vite build` correctos.

La auditoría también identificó una dependencia de audio sin resolver: el original solicita `SophiaHoverSnd` como efecto en bucle, pero el recurso `SmbcSounds.swf` no está disponible en el repositorio/archivos examinados y el port no tiene ese cue. No se añadió un sonido aproximado; queda pendiente recuperar y verificar el recurso original.

## Interrupción de hover al tocar la bandera

La revisión de `Sophia.slideDownFlagPole()` detectó que el original desactiva el hover comprometido en el mismo evento que inicia el descenso, mientras que el port esperaba al siguiente frame para limpiar `sophiaHovering` y `sophiaHoverEngaged`. Se adelantó la desactivación al bloque que detecta el contacto con la bandera; la configuración geométrica y el desplazamiento de la secuencia siguen ejecutándose en la fase de descenso.

La regresión existente de contacto con bandera ahora inicia con Sophia en hover y comprueba la limpieza inmediata de ambos estados y el comienzo de la transición de salida de 60 ms.

La validación remota de GitHub Actions para `02b69f5` terminó correctamente: pruebas, TypeScript y build (`47406917691`). La verificación local también pasó: lint, build, extracción de assets (573 imágenes, 189 clips, 12 sonidos, 3 campañas) y `git diff --check`.

## Entrada vertical de Sophia en tuberías

Se contrastó `Sophia.enterPipeVert()` con el inicio de `pipeState` en el port. El original detiene el movimiento de ruedas, detiene temporizadores, fija la pose de ruedas de aterrizaje y coloca el chasis horizontal. El port conservaba el timer de salida de hover al iniciar la tubería; ahora se limpia esa transición y se detiene el ciclo de ruedas. El temporizador de rebote del chasis mantiene su fracción y se pausa durante `pipeState`.

Se añadió una regresión que verifica la pose al entrar y la pausa del rebote durante el transporte. Validación local: 296 pruebas, TypeScript y build correctos.

## Precondiciones de entrada a tuberías para Sophia

Se alineó el chequeo de tuberías verticales y horizontales con `Sophia.enterPipeVert()`/`enterPipeHorz()` del original: Sophia no puede iniciar la entrada mientras está adherida a una pared/techo ni durante la transición de pared. Se añadieron cuatro casos de regresión que cubren ambas direcciones y ambos estados bloqueantes.

Validación local: 300 pruebas, TypeScript y build correctos.

## Revisión de los vídeos de regresión de Sophia

Se revisaron `mala secuencia final sophia.mp4` y `mal comportamiento sophia.mp4`. El primer vídeo permitió reproducir el bloqueo final con el mapa original de SMB 1-1: la secuencia del port fijaba a Sophia en `worldHeight - TILE_SIZE`, dentro de la geometría de suelo de dos filas. Al iniciar la marcha automática, la colisión lateral la empujaba contra el borde del bloque y no podía alcanzar la salida. Se sustituyó ese clamp por resolución de aterrizaje sobre los tiles reales durante `ST_FLAG_SLIDE`. La reproducción local con el mapa extraído original fallaba antes (Sophia quedaba en x=6316.99) y ahora completa la salida. La prueba automatizada conserva esa geometría en un fixture autocontenido (bloque de base, suelo de dos filas, castillo y salida), sin depender de assets generados, y verifica que `onLevelClear` se invoque exactamente una vez.

En la animación de caminar se corrigió la sincronización de rueda trasera según `SophiaWheel.checkFrame()` y se dejó de reiniciar el fotograma de ambas ruedas al detenerse: el original congela el fotograma actual y reanuda desde él. También se corrigió la derivación de soporte de suelo tras aterrizar desde un detach aéreo, para que `sophiaSupport='none'` no bloquee indefinidamente nuevas comprobaciones de superficie cuando `onGround=true`. La regresión de transición suelo-pared ahora parte de ese marcador obsoleto y confirma que la transición sí comienza y avanza.

Validación: 8 archivos, 312 pruebas; lint, build, extracción de assets (573 imágenes, 189 clips, 12 sonidos, 3 campañas) y `git diff --check` correctos. La paridad completa de adhesión a paredes/techos y del conjunto de animaciones sigue abierta; no se declara resuelta por estos cambios. Informe detallado: `docs/sophia-video-regression-audit-2026-12-04.md`.

CI de GitHub para `526bc52` completada correctamente: ejecución `47412571840` (tests, type-check y build). La ejecución anterior falló únicamente porque la prueba leía un XML extraído que no existe en un checkout limpio; se sustituyó por un fixture autocontenido con la misma geometría relevante y el nuevo CI pasó.


En la secuencia final también se corrigió el reset visual de Sophia al tocar la bandera: el original resetea el vehículo una sola vez, fuerza el chasis horizontal y, si el hover estaba comprometido, sustituye inmediatamente `hoverTrans` por la pose de ruedas de aterrizaje. El port conservaba el progreso de apuntado y los timers de giro/rebote, y reiniciaba las ruedas en cada frame de descenso. Ahora limpia esos estados al contacto, conserva la fase de rueda si no había hover y solo la reinicia cuando corresponde a `setUpWheelsForLand()`. Dos regresiones cubren ambas rutas.

CI del reset visual de bandera: ejecución `47413924610` para `54116e1`, completada correctamente en los pasos de tests, type-check y build. Validación local de esta revisión: 312 pruebas, lint, build, `extract:check` (573 imágenes, 189 clips, 12 sonidos, 3 campañas) y `git diff --check` correctos.


## Rectificación de la auditoría AS3/TS — Sophia (segunda inspección, 2026-12-04)

La revisión profunda de esta sesión corrigió varias conclusiones anteriores mediante lectura conjunta de las clases originales:

- **Homing Missile:** `SophiaBullet.deactivateMissile()` desactiva la actualización fuera de pantalla, no la integración mientras el misil permanece visible. `AnimatedObject.updateObj()` y `LevObj.updateLoc()` mantienen el avance de posición con la velocidad retenida durante el estado inactivo. El port ahora reproduce ese desplazamiento visible y mantiene el vencimiento de 2.000 ms. Una segunda revisión de `SophiaBullet` y `Projectile` confirmó que el misil homing elimina `HT_BRICK` y no registra `HT_GROUND_NON_BRICK`; por tanto, no colisiona con terreno ni activo ni inactivo. Se retiró la colisión de tiles del port y se añadieron regresiones para ambos estados.
- **Triple Missile:** el misil normal `SH_MISSILE` no tiene temporizador de expiración por edad en `SophiaBullet`; colisiona con `HT_BRICK` y usa el ciclo fuera de pantalla heredado, pero no registra `HT_GROUND_NON_BRICK`. El port eliminó el vencimiento arbitrario de 2,8 s y añadió una prueba que confirma que un misil visible sigue avanzando después de ese umbral.
- **Selección de objetivo:** `SophiaBullet.getEnemyToTrack()` no actualiza `cDist` al sustituir el objetivo. El port ahora conserva este comportamiento dependiente del orden de iteración tanto al disparar como al buscar un nuevo objetivo.
- **Facing/turn de Sophia:** `movePlayer()` actualiza el facing continuamente desde el input tangencial; `pressLftBtn`/`pressRhtBtn` inician el timer solo en el borde de pulsación y si el chasis no está en pose `up`. El port separó ambas rutas y dejó de bloquear todo facing durante `wallClinging`. La protección contra la pared lateral se aproxima con la orientación; los flags originales `wallOnLeft`/`wallOnRight` son colisiones por frame y quedan pendientes de cobertura con obstáculos adyacentes.
- **Movimiento en agua:** La rama `updateSophiaWaterMovement()` se añadió en `c96d90e` para cubrir la aceleración vertical 900, el rozamiento exponencial y el hundimiento neutral que faltaban en el port. La segunda inspección afinó el límite: `Sophia.enterWater()` asigna `VY_MAX_WATER=190` en agua normal y `MAX_SPEED_CLIMB_WATER=80` solo mientras `cState == ST_CLIMB`. El port ahora reproduce ambos usando `wallClinging` como representación de `ST_CLIMB`; `climbingVine` corresponde al estado distinto `ST_VINE`. Las pruebas cubren deriva neutral, retardo de salto y ambos límites.

Pruebas focalizadas de Sophia, geometría y efectos: 273/273 aprobadas; suite completa: 321/321 aprobadas. TypeScript (`npm run lint`) y build de producción (`npm run build`) completados correctamente tras las correcciones de agua y proyectiles. La validación cubre el código automatizado; la comparación visual y manual en navegador sigue pendiente.

Informe técnico actualizado: `docs/sophia-as3-typescript-review-2026-12-04.md`.


## Animaciones y estados terrestres/aéreos de Sophia

La comparación de `Sophia.checkState()`, `checkWheelTmrDelay()`, `startWheelAnimation()`/`stopWheelAnimation()` y `takeDamageStart()` detectó y corrigió diferencias que afectaban también al juego fuera del agua:

- En suelo y `ST_CLIMB`, las ruedas siguen la velocidad tangencial y continúan durante la desaceleración por fricción. En el aire, el original solo anima mientras se mantiene exactamente una dirección tangencial; al soltarla o pulsar ambas, congela el fotograma actual. El port mezclaba ambos criterios y ahora los separa.
- La animación aérea seca usa 45 ms; la rueda trasera en agua usa dos frames y cadencia de 60/30 ms según velocidad. El frame ahora pertenece al estado de simulación, no al tiempo global del render. En agua con apoyo en suelo se recupera el ciclo normal de cuatro frames.
- El daño de Sophia aplica impulso horizontal también en el aire cuando conserva orientación de suelo; en pared, techo o transición se desprende. El port solo impulsaba cuando `onGround`; se corrigió la condición y se cubrió con regresión.
- Sophia no usa el parpadeo de visibilidad genérico durante invulnerabilidad: `takeDamageStart()` usa `startReplaceColor()` y `noDamageTmr` de 1.250 ms. El port deja de ocultar el vehículo durante esos frames y selecciona la variante de paleta PowerUp.

**Pendiente visual conocido:** AS3 recorre varias filas de `palettePowerUp` mediante `flash()`. El renderer actual solo expone columnas de variante, por lo que el daño muestra la primera variante PowerUp estática y aún no reproduce el ciclo completo de recolor. Se mantiene explícitamente abierto para evitar declarar paridad que no está demostrada.

Pruebas añadidas para desaceleración terrestre, congelación de ruedas en aire, animación aérea con dirección mantenida, cadencia lenta de agua y knockback de daño en el aire. Validación local final: 8 archivos, 326/326 pruebas, `npm run lint` (TypeScript), `npm run build` y `git diff --check` completados correctamente.


## Cadencia de llamas del hover — temporizador original de 25 ms

`Sophia.wheelTmrHandler()` alterna `hoverBigFlame` y `hoverSmallFlame` con `WHEEL_TMR` cada 25 ms, después de completar la transición `hoverTrans` de 60 ms. El port calculaba el frame con `elapsedTime` global, por lo que el ciclo dependía del instante de arranque del juego y podía desfasarse respecto a la activación de Sophia.

Ahora el estado de simulación conserva el frame y el acumulador de 25 ms; el reloj solo avanza tras `hoverTrans` y se detiene al soltar/desactivar hover. Se añadieron pruebas de pausa durante la transición y alternancia de dos frames consecutivos, además de una prueba de render que confirma que `elapsedTime` ya no decide la llama. Validación local final de la rama tras este ajuste: 8 archivos, 327/327 pruebas; `npm run lint`, `npm run build` y `git diff --check` correctos.


## Duración de muerte de Sophia

`Sophia.as` fija `DIE_TMR_DEL_NORMAL` y `DIE_TMR_DEL_PIT` en 2.500 ms. El port usaba 2.000 ms compartidos, acortando ambos finales en medio segundo. Se corrigió el temporizador solo para Sophia y se añadieron regresiones para muerte normal y muerte forzada/pozo. Validación completa posterior: 8 archivos, 328/328 pruebas, TypeScript lint y build de producción correctos; CI del commit `a0757ca` completó con éxito.


## Ajuste adicional: ruedas aéreas con velocidad tangencial cero

La comparación puntual de `Sophia.checkState()` confirmó que, fuera del suelo y de `ST_CLIMB`, el criterio de animación es el input tangencial exclusivo, no la velocidad residual ni la velocidad instantánea. Por tanto, si Sophia mantiene una dirección mientras una colisión deja temporalmente su velocidad en cero, `startWheelAnimation()` mantiene activo el temporizador de 45 ms. El port aún añadía una segunda condición `wheelSpeed > 0` al avance del fotograma y suprimía ese caso.

El commit `4a0cedc` extrajo el predicado de elegibilidad, pero una segunda guarda por velocidad todavía impedía que el acumulador avanzara a velocidad cero. La comparación de la ruta completa detectó esa omisión; `6ac4aa3` la eliminó y dejó el comportamiento efectivo correcto: en superficie depende de velocidad tangencial; en el aire, de una sola dirección mantenida y de que hover no esté comprometido. La cadencia seca en aire es 45 ms y el ciclo acuático usa 60/30 ms solo cuando corresponde. Las pruebas de integración ahora incluyen una colisión real que anula `vx` mientras el input sigue mantenido. Validación final de esta corrección: 8 archivos, 333/333 pruebas, TypeScript lint y build correctos; CI de `6ac4aa3` completada con éxito.


## Ruedas de Sophia: salto ascendente en agua

La lectura de `Sophia.checkState()` junto con `SophiaWheel.checkFrame()` permitió precisar otro caso que no es equivalente a «ruedas acuáticas»: durante el ascenso fijo (`jumpRise`) en modo moderno, el original conserva las ruedas normales de cuatro frames y `checkWheelTmrDelay()` aplica la cadencia seca por velocidad (100/70/45 ms). Solo cuando se activa el estado visual `WATER_1/WATER_2` —modo clásico o después de terminar el ascenso— corresponde la cadencia especial de 60/30 ms. El port aplicaba 60/30 ms a todo movimiento aéreo en agua, incluso cuando seguía mostrando ruedas normales.

Se corrigió la selección de cadencia para usar el estado real del ciclo acuático y se añadió una regresión con velocidad intermedia que distingue 60 de 70 ms. Validación completa: 8 archivos, 331/331 pruebas; TypeScript lint, build de producción y `git diff --check` correctos. CI de GitHub para `6ac4aa3` completada correctamente: ejecución `47467836480`.


## Parpadeo de daño de Sophia: ciclo completo de paleta

Se cerró la diferencia visual que quedaba en `takeDamageStart()`: el original no mantiene una sola variante de PowerUp, sino que `Character.flash()` recorre diez filas de `palettePowerUp` con `ANIM_FAST_TMR` (30 Hz), usando `flashCtr` y un desplazamiento inicial de una fila. La hoja original `bmd_sophia_palette.png` contiene once columnas de paleta (base más diez variantes), y el pipeline del port ya admite esas columnas.

El renderer ahora deriva la columna a partir del tiempo de invulnerabilidad de Sophia, conserva el ciclo de diez variantes y deja la paleta base antes del primer tick de 33,33 ms. Star mantiene prioridad sobre el recolor de daño. Pruebas cubren el inicio, la secuencia 2–10–1 y el wrap-around. También se añadió una prueba de integración en la que una colisión de pared deja `vx=0` pero la rueda aérea continúa animándose por el input mantenido. Validación: 8 archivos, 333/333 pruebas; lint, build y diff check correctos. CI de GitHub para `0a1eff5` completada correctamente: ejecución `47468411437`.


## Corrección: secuencia de muerte de Sophia (normal, lava y pozo)

La lectura directa de `Character.die()`, `Character.initiateDeath()` y los overrides de `Sophia.initiateNormalDeath()` / `initiatePitDeath()` detectó una diferencia funcional adicional: Sophia no usa el rebote vertical genérico de los demás personajes. `initiateDeath()` pone `vx` y `vy` en cero; la muerte normal detiene y oculta el vehículo y crea `SophiaExplosion(playerDieStart..playerDieEnd)`, mientras que la muerte por pozo también lo oculta y detiene, pero ejecuta la ruta específica de pit sin crear esa explosión. Ambas usan 2500ms.

El port estaba aplicando `vy=-520` y desplazando a Sophia durante la espera, además de tratar cualquier muerte forzada (incluidos lava y tiempo agotado) como si fuera muerte por pozo. Se separó explícitamente `pitDeath` de `forceKill`: Sophia queda inmóvil durante ambas secuencias; muerte normal forzada (lava/tiempo) conserva la explosión de vehículo y la ruta de pozo solo reproduce el sonido. Se añadieron regresiones para posición, velocidades, presencia/ausencia de efecto y duración. Validación focalizada: 3/3 pruebas de respuesta al daño, 9/9 pruebas de efectos; TypeScript, build de producción y `git diff --check` correctos. Los dos fallos temporales del WIP de enredaderas mencionados durante esta investigación se resolvieron en la sección de enredaderas posterior; la validación integral final pasa con 339/339 pruebas.


## Enredaderas: crecimiento de inicio de nivel y ascenso de Sophia

Se cerró la ruta de enredadera que comienza desde el fondo del escenario y el estado de Sophia al trepar. La comparación con `Vine.as`, `Character.as` y `Sophia.as` confirma: crecimiento a 60 px/s; enredadera de inicio con altura objetivo de cinco tiles; posición inicial del jugador limitada a dos tiles sobre el fondo; ascenso a 130 px/s; y activación automática del botón arriba tras crecer. El port ahora oculta al jugador mientras crece la enredadera, lo muestra al engancharse, cancela una transición de pared previa y conserva el auto-ascenso hasta alcanzar la parte superior. El movimiento vertical durante el estado de enredadera no recibe gravedad y el salto queda ignorado, como en el estado original.

Para Sophia, el renderer reproduce las transformaciones de `checkVinePosition()`: base a (11,-19) y ruedas delantera/trasera a (7,-35)/(7,-3), todas rotadas -90°. Se añadieron overrides de rotación de subclips sin cambiar el sistema normal de animación. El enganche manual usa el umbral `yStart`; la salida conserva la semántica de soltar y volver a pulsar horizontal; y las enredaderas con destino invocan la transferencia al superar el borde superior.

Regresiones: crecimiento y auto-ascenso desde el fondo, velocidad de 130 px/s, parada al soltar, salida de enredadera y transferencia por destino, además de la prohibición de saltar/activar hover en Sophia mientras trepa. Validación completa final: 8 archivos, 339/339 pruebas; `npm run lint`, build de producción y `git diff --check` correctos. La compilación conserva una advertencia de Vite por el bundle principal superior a 500 kB; no impide el build y no es causada por esta corrección.

CI de GitHub para `8436092` completada correctamente: ejecución `47470344955`.

Pendiente de validación visual/manual: sincronía exacta de las animaciones de trepar de los demás personajes, la transición global a `GS_WATCH` en enredaderas de destino y los casos de enredaderas que se conectan a otra área con cámara en movimiento.


## Ajuste fino de poses terrestres: DIAG, ápice y rebote del chasis

La comparación de `Sophia.sophiaPressUpBtn()`, `sophiaRelUpBtn()`, `movePartsTmrHandler()` y `checkState()` reveló que la etiqueta `DIAG` cambia inmediatamente al pulsar Arriba y al soltarla desde la pose `UP`; el desplazamiento físico del chasis/ruedas ocurre después, en ticks de 50ms. El port anterior derivaba la etiqueta solo de `aimUpProgress`, por lo que mantenía `HORZ`/`UP` durante el primer intervalo y perdía el estado `DIAG` en pulsaciones rápidas. Se separó el estado del temporizador de la posición interpolada: DIAG se muestra desde el evento de entrada/salida y se conserva hasta el siguiente tick; una pulsación corta que termina antes del primer tick vuelve a HORZ en ese tick, como AS3.

También se verificó que `checkState()` llama a `moveWheelsUp()` cuando `vy >= 0`, independientemente de que `jumpRise` siga activo; las ruedas ahora suben en el ápice por velocidad, no por la bandera del segmento de salto. `BASE_VERT_TMR` solo alterna el chasis en las posiciones exactas `BASE_DEF_Y`/`BASE_UP_DEF_Y`, no en los fotogramas intermedios DIAG; el port conserva el offset sin alternarlo durante esos pasos. Se limpian los timers/poses de apuntado al entrar en una enredadera para no reanudar una postura obsoleta al salir.

En el mismo repaso se corrigió el cap de nado usando el estado de superficie real: 190px/s en agua normal y 80px/s mientras `cState == ST_CLIMB`. La fuente fija `GRAVITY_WATER=400`, pero `checkState()` mantiene `defyGrav=true` mientras Sophia nada; por eso `gravityPull()` no aplica aceleración vertical. El movimiento de agua procede de `AY_WATER=900` al pulsar arriba/abajo, la fricción acuática al soltar y `WATER_FALL_SPEED=1` px por actualización en neutral. El port conserva esa flotabilidad en vez de aplicar gravedad genérica. Pruebas cubren DIAG inmediato al pulsar/soltar, tap corto, ruedas al ápice, elegibilidad del rebote, aceleración/deriva acuática y topes de velocidad por estado. Validación integral: 8 archivos, 344/344 pruebas; `npm run lint`, build de producción y `git diff --check` correctos. El build sigue mostrando el aviso de chunk principal (501.81 kB) ligeramente sobre el umbral de 500 kB.


El commit `5540908` ajustó el límite de velocidad acuática para derivarlo de la geometría real de soporte (190px/s en suelo y 80px/s en pared/techo) y movió la integración de `updateSophiaWaterMovement()` antes del paso de gravedad general. Para Sophia en agua, ese paso de gravedad permanece desactivado: `setJumpRise()` y `checkState()` mantienen `defyGrav=true`; `GRAVITY_WATER=400` está asignada, pero `gravityPull()` no la aplica durante la natación.


## Refinamiento de salto desde paredes/techo y caída con apuntado

El repaso de `Sophia.moveWheelsUp()` y `checkState()` detectó que el retorno de ruedas al ápice solo ocurre en `ROT_WALL_BOT` (salto normal desde suelo). Al saltar desde pared o techo, `moveWheelsDown()` deja las ruedas en la posición baja durante todo el salto; el port estaba subiéndolas al cambiar el signo de `vy`, también en esos casos. Ahora la pose conserva ruedas bajas mientras la orientación no sea suelo y no exista soporte; una vez re-adherida, vuelve a la pose normal.

También se ajustó `BASE_VERT_OFS_FALL`: el +2px solo se aplica cuando el chasis está exactamente en la pose horizontal base. En `UP` o en los pasos intermedios `DIAG`, el original no cambia la coordenada del chasis porque `moveWheelsUp()` solo desplaza `BASE_DEF_Y` exacto. Añadidas regresiones para saltos desde pared/techo, re-adherencia y caída con apuntado UP/DIAG. Validación focalizada: 2 archivos, 292/292 pruebas; suite completa: 8 archivos, 346/346. `npm run lint`, build de producción y `git diff --check` correctos. El build mantiene el aviso de bundle principal (~502 kB) sobre el umbral de 500 kB.


## Transiciones de pared y ruedas según orientación

`Sophia.wallTransStart()` detiene `WHEEL_TMR`, llama a `setUpWheelsForLand()` y reutiliza `BASE_VERT_TMR` como secuencia de 25ms para las transiciones de 8/9 fotogramas. El port conservaba el frame de rueda y los timers de rebote anteriores, por lo que podía iniciar una transición mostrando una rueda intermedia o reanudar un rebote antiguo al terminar. Ahora reinicia `walkFrame`, el timer de ruedas y los timers de rebote/aterrizaje al iniciar la transición; no altera el offset base actual, que la fuente conserva.

El cotejo de `Sophia.checkState()`/`moveWheelsUp()` también confirmó que el retorno de ruedas al ápice solo se ejecuta en `ROT_WALL_BOT` (suelo). En saltos desde paredes o techo, las ruedas permanecen bajas; y `BASE_VERT_OFS_FALL` solo desplaza el chasis si está en `BASE_DEF_Y`, no si permanece en `UP`/`DIAG`. El renderer y las pruebas ahora distinguen suelo, pared y techo, además de verificar que la transición no herede frames/timers anteriores.


## Rebote final del chasis al detener el movimiento

`Sophia.checkState()` no cancela siempre `BASE_VERT_TMR` al llegar a velocidad cero. Si el chasis ya está en `BASE_BOUNCE_Y`, lo devuelve a `BASE_DEF_Y` y detiene el timer; si todavía está en `BASE_DEF_Y`, deja correr el siguiente evento, que produce un último rebote, y lo detiene en la comprobación siguiente. En el aire, en cambio, el timer se detiene inmediatamente. El port cancelaba todos los casos en cuanto la velocidad llegaba a cero.

Se añadió un estado explícito para reflejar si el temporizador de rebote está activo y se reproduce la diferencia entre reposo en posición neutra, reposo en posición de rebote y salida al aire. También se respeta la condición especial del rebote `UP` (solo se detiene al estar arriba y mantener Arriba). Regresiones de integración cubren los tres casos. Validación tras el ajuste de giro: 8 archivos, 350/350 pruebas; TypeScript, build de producción y `git diff --check` correctos. El bundle principal queda en 502.61 kB y conserva la advertencia de Vite por superar 500 kB.


## Giro al salir de la postura UP

La comparación de `sophiaRelUpBtn()` y `sophiaPressLftBtn()`/`sophiaPressRhtBtn()` reveló que Sophia puede iniciar el temporizador de giro mientras vuelve desde `UP`: al soltar Arriba, el clip cambia inmediatamente a `DIAG`, por lo que un cambio de dirección en ese mismo paso ya no está en la etiqueta `UP`. El port bloqueaba el giro mientras `aimUpProgress == 1`, aunque el clip real ya estaba en `DIAG`. Ahora reconoce el borde de liberación de Arriba y permite iniciar `BASE_TURN_TMR`; el renderer mantiene DIAG por encima de las imágenes de giro hasta que `MOVE_PARTS_TMR` termina. Prueba de integración cubre soltar Arriba y pulsar izquierda en el mismo paso.


## Temporizadores, animaciones y controles durante la transición de pared de Sophia

El cotejo de `Sophia.as` confirmó que `wallTransStart()` detiene `WHEEL_TMR` y reutiliza `BASE_VERT_TMR` cada 25 ms para la transferencia de 8/9 fotogramas, pero no detiene `MOVE_PARTS_TMR`, `BASE_TURN_TMR`, `noDamageTmr` ni `starPwrTmr`. `movePartsTmrHandler()` sigue desplazando el chasis y las ruedas cada 50 ms; `baseTurnTmrHandler()` continúa animando el giro mientras el subclip no tenga `stopAnim`. Además, `press*Btn()` ignora pulsaciones nuevas durante `ST_WALL_TRANS`, mientras que los callbacks `rel*Btn()` sí se ejecutan: una pose UP ya iniciada continúa y puede revertirse al soltar Arriba, pero una pulsación nueva no debe iniciarla.

Se extrajo `updateSophiaAimPoseTimer()` para compartir el avance de la pose UP/DIAG/HORZ entre el movimiento normal y la transición. Mientras `sophiaWallTransitionActive`, avanzan la pose existente, el temporizador de giro, invulnerabilidad, estrella y disparo, además de las plataformas móviles; el movimiento normal y las nuevas pulsaciones siguen bloqueados. Al finalizar, `wallTransEnd()` llama `attachToWall()` y fija el subclip base en HORZ; el port limpia la pose de apuntado y los timers temporales de rebote/aterrizaje. Se conserva `sophiaBaseBounceOffsetY` (equivalente de `baseVertOfs`), porque `resetAllParts()` lo reutiliza y `attachToWall()` no reinicia ese valor.

Después, el original ejecuta `setSophiaDirBtns()`: libera y vuelve a pulsar las direcciones que el jugador mantiene, ahora bajo la orientación nueva. El port usa `sophiaDirectionSyncPending` para reproducir ese re-mapeo en el siguiente paso y generar los mismos flancos de entrada, sin tratar el input mantenido como una liberación. Las pruebas cubren continuidad y liberación de poses, rechazo de pulsaciones nuevas, temporizadores independientes, conservación del offset del chasis y reactivación de controles mantenidos al cambiar de orientación.

Validación final: suite completa, 8 archivos y 353/353 pruebas; `npm run lint` y `git diff --check` correctos; build de producción correcto. Vite mantiene la advertencia conocida por el bundle principal de 503.24 kB (>500 kB).


Validación del bloque de transición de pared: 8 archivos, 353/353 pruebas; `npm run lint`, `npm run build` y `git diff --check` correctos. El bundle principal es 503.42 kB (gzip 148.62 kB); se mantiene la advertencia de Vite por superar 500 kB. Los archivos locales preexistentes `package-lock.json` y `res.txt` permanecen sin seguimiento y fuera del commit.


## Offset vertical real del chasis en hover y superficies verticales

`moveWheelsUp()` no es exclusivo de la caída sobre suelo: `checkState()` también lo invoca en `ST_CLIMB` cuando las ruedas o `baseVertOfs` no están en el estado normal. En consecuencia, la base puede llevar `BASE_VERT_OFS_FALL=2` al estar adherida a pared/techo, mientras que un salto de pared/techo en el aire mantiene el offset en 0. Además, al apuntar UP/DIAG, `moveWheelsUp()` solo suma el offset si `sophiaBase.y == BASE_DEF_Y`; no lo suma a las posiciones elevadas.

El renderizador aplicaba +2px de forma fija durante hover y omitía el offset durante hover-exit; ahora comparte el cálculo del offset efectivo: caída de suelo, adhesión vertical, pose UP/DIAG, hover y salida de hover. Se añadieron pruebas para ascenso/descenso, pared adherida, salto desde pared, hover-exit y suma del rebote periódico sobre `baseVertOfs`. Validación focalizada: `sophia.test.ts`, 130/130; TypeScript y diff check correctos. Suite completa/build pendientes para este bloque.


Validación completa del offset vertical: 8 archivos, 354/354 pruebas; `npm run lint`, `npm run build` y `git diff --check` correctos. Bundle principal 503.38 kB (gzip 148.63 kB), con la advertencia existente de Vite. CI de GitHub del commit `662fe68` completada correctamente; el siguiente commit incluirá esta última corrección de pose hover.


### Sophia: detachment and complete transition-destination coverage

Revalidated the four surface detach transforms against `Sophia.detachFromWall()`. The implementation correctly preserves logical facing on vertical side-wall detach even when `revScaleX=true`, and only reverses facing when leaving the horizontal ceiling pose. Added a regression for right-wall detach and expanded normal/inverted transition destination coverage across all adjacent surface pairs. This pass found no evidence warranting a runtime physics change; it adds source-grounded regression coverage instead. Full suite: 8 files, 362/362 tests; TypeScript check, production build, and `git diff --check` pass. Vite continues to report the existing 503.38 kB main-chunk advisory.


### Corrección: precondición de viewport para adherencia al techo

Se implementó la guarda omitida de `Sophia.wallTransStart()` para transiciones hacia `WALL_TOP_STR`: se rechazan los bloques cuyo borde inferior coincide con `SCREEN_HEIGHT` y aquellos cuyo borde derecho, transformado con `cameraX`, queda fuera de `SCREEN_WIDTH`. La misma regla se aplica a bloques de cuadrícula y plataformas móviles. Se añadieron cuatro regresiones para límites inferior/derecho, igualdad en el borde visible y desplazamiento de cámara. Validación final: suite completa 8 archivos, 367/367 pruebas; `npm run lint`, build de producción y `git diff --check` correctos. Build conserva la advertencia Vite del bundle principal de 503.55 kB. Commit `4ce94c7` publicado en `gpt/web-port`.


## Facing lógico en adherencia inmediata y transición temporizada

La revisión posterior de `activateAttachToWall()` corrigió una interpretación inicial: en la adherencia inmediata, `attachToWall()` aplica `revScaleX` y `activateAttachToWall()` invierte de nuevo `sophiaScaleX`; el resultado neto conserva el facing lógico para los destinos válidos. En cambio, la transición temporizada termina en `wallTransEnd()` sin esa inversión adicional. Ahí el facing final se reconstruye desde el signo de display de la superficie de origen y el `revScaleX` destino. `finishSophiaWallTransitionOffset()` ahora reproduce esa fórmula y sincroniza `facing`/`sophiaScaleX`.

Se añadieron regresiones para las ocho transiciones válidas, ambos signos de facing, y ambas direcciones de adherencia inmediata entre paredes. Esta corrección supersede la primera interpretación publicada en `a1fcfed`. Suite completa: 8 archivos, 377/377 pruebas; lint, build y `git diff --check` correctos. Bundle principal 504.05 kB (gzip 148.77 kB), advertencia Vite >500 kB. Commit `e762c04` publicado.


## Adherencia inmediata a pared: reprobe y aterrizaje AS3

Se completó la secuencia omitida de `activateAttachToWall()`: tras cambiar de orientación, se restablece la posición de registro en el borde de `Ground`, se ejecuta el equivalente de `checkWallsForClimb(true, true)` antes de remapear los botones, y se aplica el callback de `landOnGround()` con limpieza del salto y rebote de chasis de 60 ms. El reprobe utiliza la geometría destino, pero conserva el mapeo lógico de botones de la orientación anterior, igual que el orden AS3 (`checkWallsForClimb()` precede a `setSophiaDirBtns()`). Añadidas regresiones de contacto con pared opuesta, ajuste por soporte vecino y aterrizaje. Validación: 8 archivos, 368/368 pruebas; TypeScript, build y diff check correctos. Bundle 503.99 kB con aviso de Vite. Commit `f502b0a` publicado.


### Contacto inmediato con pared opuesta: paridad de la secuencia AS3

`activateAttachToWall()` no termina al cambiar de orientación: el original vuelve a ejecutar `checkWallsForClimb(true, true)` antes de remapear los botones y después llama `landOnGround()`. El port ahora reproduce esa evaluación usando el mapeo de entrada anterior, permite la comprobación con velocidad cero, bloquea transiciones encadenadas y aplica la limpieza del salto junto con el rebote de aterrizaje de 60 ms. La corrección cubre tanto bloques como plataformas móviles. Regresión integrada con entrada activa durante el contacto. Suite: 8 archivos, 368/368 pruebas; lint, build y `git diff --check` correctos. Bundle principal 503.99 kB (gzip 148.75 kB), advertencia de Vite conocida. Commit `f502b0a` publicado.


### Adherencia a plataforma lateral: velocidad tangencial

El cotejo de `activateAttachToWall()` confirmó que la velocidad tangencial se restaura solo para `Ground` normal; cuando el destino es `Platform`, `wallTransStart()` deja `vx/vy` en cero y el callback no restaura `lastVy`. El port conservaba `vy` también en plataformas. Se corrigió la excepción y se añadió prueba unitaria. Validación: 8 archivos, 369/369 pruebas; TypeScript, build y diff check correctos. Bundle 504.00 kB con aviso de Vite. Commit `1495748` publicado.


### Auditoría de audio Sophia: brecha de recursos confirmada

El AS3 reproduce `SophiaJumpSnd`, `SophiaLandSnd` y `SophiaHoverSnd`; el port todavía usa el cue genérico `jump` y no dispone de cues propios de aterrizaje/hover. El SWF 3.1.21 entregado no contiene tags de sonido y el offline 4.0 no exporta sonidos Sophia. El SWF 1.2.03 sí contiene esas muestras, pero no se ha demostrado que sean las de la versión objetivo. Se documentó la brecha y se evitó importar audio de una versión distinta sin evidencia de equivalencia. Bloqueo: recuperar `SmbcSounds.swf`/muestras de la versión exacta antes de corregir audio con fidelidad.


### Actualización de paridad de facing tras revisar ambos callbacks AS3

Se separaron las dos rutas que inicialmente se habían tratado como una sola: `activateAttachToWall()` (adherencia inmediata, doble transformación que conserva facing) y `wallTransEnd()` (transición temporizada, reconstruye `sophiaScaleX` desde el `scaleX` previo y `revScaleX` destino). Se corrigió `finishSophiaWallTransitionOffset()` y se añadieron pruebas de las ocho transiciones adyacentes válidas con facing ±1. Resultado actual: 8 archivos, 377/377 pruebas; TypeScript, build y diff check correctos. Bundle 504.05 kB. Commit `e762c04` publicado.


### Corrección de giro desde plataforma lateral

Se corrigió un mapeo invertido en `getSophiaWallPlatformTransition()`: en el original AS3, `sophiaLftBtn` inicia `WALL_BOTTOM_STR` (suelo) y `sophiaRhtBtn` inicia `WALL_TOP_STR` (techo). El port ahora usa `left → floor` y `right → ceiling`, manteniendo la conversión de botones locales según la orientación de pared. Suite completa: 8 archivos, 377/377 pruebas; lint, build y diff check correctos. Bundle 504.05 kB. Commit `c42c25e` publicado.


### Pose de rebote durante transición encadenada

Se reprodujo el matiz de `Sophia.landOnGround()`: cuando el reprobe inmediato inicia otro `ST_WALL_TRANS`, el original no activa el timer de 60 ms, pero mantiene el chasis en la pose +4 px hasta que termina la transferencia y `attachToWall()` ejecuta `resetAllParts()`. El port ahora modela esa pose persistente por separado y la limpia al completar/cancelar la transición. Regresiones integradas para offset renderizado y limpieza. Suite: 8 archivos, 378/378 pruebas; lint, build y diff check correctos. Bundle 504.29 kB (gzip 148.81 kB). Commits `7ce13f6`, `32df840` publicados.


### Corrección de `engagedHover` tras soltar el botón

El original distingue `hover` de `engagedHover`: al soltar el botón puede cesar el empuje, pero el modo sigue comprometido hasta aterrizar/desactivarse. Los contactos laterales y superiores deben seguir bloqueados durante ese intervalo. El port confundía `sophiaHovering` con `engagedHover`; ahora usa `sophiaHoverEngaged` en las decisiones de contacto y bloquea también el reprobe de movimiento de superficie. Pruebas integradas para contacto lateral y contacto superior con `sophiaHovering=false` y `sophiaHoverEngaged=true`. Suite: 8 archivos, 382/382 pruebas; lint, build y diff check correctos. Bundle 504.35 kB (gzip 148.82 kB). Commit `911b69b` publicado.


### Corrección de pose acuática en suelo y superficies adheridas

La comparación de `checkState()` mostró que el reset completo de agua ocurre solo en la rama aérea. El port anulaba el offset del chasis también en suelo/pared bajo el agua. El reset acuático se limita a la rama aérea sin soporte. En suelo y paredes adheridas se conservan el rebote/offset y las animaciones de apuntado; se añadió cobertura para apuntar arriba mientras se escala bajo el agua. Suite: 8 archivos, 382/382 pruebas; lint, build y diff check correctos. Bundle 504.37 kB (gzip 148.82 kB). Commits `fc2919a`, `9a3e0f6` publicados. GitHub Actions CI: runs 695 (código) y 696 (documentación), ambos `success`.
