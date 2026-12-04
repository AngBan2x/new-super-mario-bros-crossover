# Informe de progreso — 3 de diciembre de 2026

## Geometría y probes de Sophia

- Se conservaron las hitboxes orientadas extraídas del manifiesto SWF y las transformaciones originales de suelo, pared izquierda, techo y pared derecha.
- Los probes mantienen X exacta donde el diccionario AS3 consulta claves exactas y alinean Y solo donde el original usa `getNearestGrid()`.
- Los tiles ocultos sin revelar, rotos, fluidos y fuera de límites no se consideran soporte de grilla. Las plataformas móviles permanecen separadas como soportes off-grid.

## Evaluación de escalada vertical

- `evaluateSophiaVerticalWallClimb()` reproduce el orden de contacto actual/diagonal, soporte normal, falso soporte por hueco, espacio de esquina y búsqueda invertida de 8 px.
- Incluye huecos de una y dos baldosas, back-check, botones locales exclusivos, `disallowWallTrans` y umbrales normal/invertido de 20/30 px.
- Conserva la evaluación invertida posterior a la corrección normal, de modo que un segundo probe puede prevalecer según el orden original.

## Evaluación de suelo y techo

- `evaluateSophiaHorizontalSurfaceClimb()` distingue soporte normal, falso soporte, contacto actual/diagonal del techo, espacio de esquina y búsqueda invertida.
- Conserva el snap de 24 px en techo, los umbrales de distancia y las diferencias entre transiciones normales e invertidas.
- La rama de plataforma se evalúa antes que la grilla; desde suelo, abajo en el borde solicita el giro y desde techo el botón hacia el borde solicita el giro o aplica el snap de 8 px.
- La búsqueda invertida se ejecuta después del snap normal cuando el original detiene la velocidad tangencial.

## Decisiones de callbacks de contacto

- `evaluateSophiaGroundContact()` traduce las decisiones principales de `groundOnSide()`, `groundAbove()` y `groundBelow()`.
- La adhesión a una pared opuesta comprueba el tile exterior y exige `UPG_wallClimb`.
- La adhesión al techo conserva las condiciones de velocidad, orientación, entrada, hover y mejoras. Se distingue del golpe normal contra el techo y su desplazamiento de rebote.
- Los contactos desde abajo permiten desprenderse del techo y aplican el snap tangencial de las paredes. El soporte de plataforma solo se limpia cuando una baldosa lo reemplaza.

## Renderizado orientado

- Se añadió `getSophiaRenderTransform()` y el renderer aplica los ángulos originales 0°, +90°, 180° y −90° junto con `sophiaScaleX` y `revScaleX` independientes.
- La geometría de colisión y la transformación visual comparten la orientación, pero permanecen como cálculos separados.

## Alcance y pendientes del estado previo a la integración de runtime

- **En este punto histórico, la escalada todavía no estaba conectada al runtime.** Las funciones nuevas son evaluadores puros; la física normal aún no inicia adhesiones ni transiciones.
- Falta enlazar los resultados con el orden real de `HitTester.calcAxis()`, implementar el estado temporal de transición de 8/9 frames y sus posiciones/velocidades finales, y conservar la cámara durante la animación.
- Falta soporte lateral/inferior de plataformas y aplicar la hitbox orientada a daño/proyectiles. No se ha modificado la ruta de colisión de los demás personajes.
- Las transiciones siguen condicionadas por `UPG_wallClimb`; el techo requiere además `UPG_ceilingClimb`.

## Verificación

- Commit de código: `13421ff692bc8164b1e8e74cbbe3d33a3df119c2`.
- GitHub Actions CI #210: **123 pruebas aprobadas**, TypeScript y build completados correctamente.


## Integración inicial al runtime

- `evaluateSophiaSurfaceMovement()` ejecuta los evaluadores vertical/horizontal al finalizar el movimiento de Sophia y aplica los snaps declarados.
- Cuando se solicita un giro, obtiene los labels reales del clip cargado, valida el rango de 8/9 frames y llama a `startSophiaWallTransition()`.
- La entidad conserva el destino final; el temporizador de 25 ms avanza el frame del SWF y el offset de cámara. Durante la transición se suspende el movimiento normal; al terminar se aplica el destino, las velocidades y la orientación.
- El renderer muestra el frame numérico actual de la transición y aplica la orientación final mediante la rotación y `revScaleX`.
- Se añadió una prueba de integración de física que inicia una transición suelo→pared y verifica que el jugador no se mueva durante el siguiente tick temporizado.

## Verificación actualizada (snapshot previo a las últimas integraciones)

- Commit de código: `3619534ecb221dfdb9e7620b01855369abe2a02a`.
- GitHub Actions CI #215: **130 pruebas aprobadas**, TypeScript y build completados correctamente.
- **Pendiente:** conectar los callbacks de contacto reales y completar la adhesión/desprendimiento inmediato, colisiones de plataformas por todas las caras, y daño/proyectiles con HRect orientado. La integración actual cubre el ciclo temporizado de transferencia que se origina en `checkWallsForClimb`.


## Pérdida de soporte de Sophia

- Se conectó el escaneo de tres puntos de soporte del original para paredes laterales y techo.
- El desprendimiento ocurre solo cuando los tres probes están vacíos; se conserva la adhesión si queda soporte en cualquiera de ellos.
- Se portaron los offsets de registro, la restauración de escala, el estado de suelo y el desplazamiento de cámara.
- Se añadieron pruebas unitarias de desprendimiento y una prueba de integración física.
- El soporte adherido a plataformas por caras laterales/techo sigue pendiente.


## Contactos de superficie conectados

- `groundAbove()`: un salto ascendente desde suelo puede adherir Sophia al techo de forma inmediata si el tile es visible y están presentes ambas mejoras; los contactos sobre paredes usan el snap vertical basado en la HRect rotada.
- `groundBelow()`: el contacto tangencial en paredes usa el borde y ancho originales; un tile bajo el techo provoca el desprendimiento y la conversión de coordenadas a suelo.
- `groundOnSide()`: al encontrar una baldosa en la cara opuesta, se comprueba la celda exterior y, si está libre, se cambia inmediatamente a la pared opuesta con la escala invertida.
- Si desaparece todo el soporte de una pared, se ejecuta el desprendimiento con el ajuste de posición original.
- Se añadieron pruebas de integración de física para adhesión al techo, cambio entre paredes y desprendimiento desde techo.

## Verificación actualizada

- Commit funcional: `9b0c8649a74a557f43629d2bdb89a0ff518c33eb`.
- GitHub Actions CI #229: **140 pruebas aprobadas**, TypeScript y build completados correctamente.
- **Pendiente:** soporte de plataformas por todas las caras, validación visual, daño/proyectiles con hitbox orientado y comparación final de transiciones/cámara contra el SWF original.


## Colisiones con HRect orientado

- Se centralizó la consulta de límites mundiales del jugador: Sophia usa su HRect orientado y el resto conserva el AABB anterior.
- Se migraron los contactos jugador-enemigo, firebars, proyectiles enemigos y recogida de objetos a los límites compartidos.
- Se añadió una prueba que verifica orientación de Sophia y compatibilidad de los demás personajes.
- Pendiente: ampliar el HRect orientado a las interacciones restantes que dependan de la hitbox original y validar visualmente las cuatro orientaciones.


## Respuesta al daño de Sophia

- Si Sophia recibe daño adherida a una pared/techo, se desprende antes de continuar con el estado de daño.
- Si recibe daño durante una transferencia, se cancela el timer y se descarta el destino pendiente.
- En suelo conserva el impulso horizontal específico ya portado; no se añade un knockback genérico.
- Se añadieron pruebas para daño en pared y durante transición.


## Interacciones y cañón orientados

- Se centralizó `getHeroCollisionBounds()`: Sophia usa su HRect rotada y los demás personajes conservan exactamente su AABB.
- La HRect orientada ya se usa para contacto con enemigos/firebars, proyectiles recibidos, recogida de objetos, teletransportadores y colisiones con resortes. El stomp solo se permite cuando Sophia está orientada al suelo.
- `getSophiaCannonAim()` transforma el eje local del cañón mediante el remapeo de controles, rotación de superficie y `revScaleX`. El proyectil sale del centro de la HRect y cambia sus dimensiones cuando viaja verticalmente.
- CI #235 falló inicialmente por expectativas de dirección del cañón y valores `-0`; se corrigieron las expectativas con la transformación real y se normalizó cero en el vector.
- Commit de código: `f7ce00700261797afd88d23715f69e99c3828422`.
- GitHub Actions CI #237: **149 pruebas aprobadas**, TypeScript y build completados correctamente.


## Cañón de Sophia

- Se corrigió el remapeo específico de botones para apuntar, distinto del remapeo de movimiento.
- Se portaron los offsets originales de salida horizontal/vertical y la velocidad de 450 px/s de `SophiaBullet`.
- Se añadieron fixtures para las cuatro orientaciones.


## Plataformas móviles y Sophia

- Se mantiene la actualización de plataformas durante las transferencias temporizadas, sin congelar el mundo mientras avanza el timer de 25 ms.
- El destino de transición acompaña el desplazamiento de la plataforma que sostiene a Sophia.
- Se conserva el vínculo de plataforma en orientaciones laterales/techo y se aplica el carry después de actualizar las plataformas.
- Se añadieron pruebas para transición y adhesión lateral sobre plataformas móviles.


## Estado actual al 3 de diciembre — Sophia

- La escalada por tiles está conectada al ciclo físico: probes de pared/suelo/techo, transiciones temporizadas de 8/9 frames, adhesión inmediata y desprendimiento por pérdida total de soporte.
- Las plataformas móviles conservan soporte lateral, soporte inferior para adhesión al techo y carry durante transiciones; el mundo y el destino de transferencia siguen moviéndose durante el timer.
- Daño en pared/techo y durante una transición cancela la transferencia y desprende a Sophia.
- La HRect orientada se usa en colisiones recibidas, enemigos, firebars, proyectiles enemigos, recogidas e interacciones; el cañón usa los controles, offsets y velocidad originales.
- **Pendiente:** validación visual en navegador y comparación final de cámara/animaciones con el SWF original.
- Código: `7f49cae90b52bd3892a1e3ce92572a8f0ffe9d5a`. CI: **154 pruebas aprobadas**, TypeScript y build correctos.


## Contacto ascendente con plataformas

- Sophia puede adherirse al techo de una plataforma móvil desde abajo al cruzar su cara inferior durante un movimiento ascendente, si posee ambas mejoras y cumple las condiciones de `groundAbove()`.
- La adhesión conserva el ID y la posición de soporte para el carry posterior.
- Sin las condiciones de adhesión, se resuelve el contacto inferior sin atravesar la plataforma.
- Se añadió una prueba de integración para el contacto ascendente con plataforma.


## Verificación final de Sophia (3 de diciembre)

- Commit funcional: `7f49cae90b52bd3892a1e3ce92572a8f0ffe9d5a`.
- GitHub Actions: 154 pruebas aprobadas; `tsc --noEmit` y `vite build` correctos.
- Incluye adhesión al techo desde la cara inferior de plataformas móviles y resolución del golpe inferior cuando no se cumplen las mejoras/condiciones.
- El siguiente paso es validar la experiencia real en el navegador: transiciones, cámara, orientación visual, controles del cañón y colisiones recibidas.


## Estado vigente tras el commit 32bcd5d (3 de diciembre)

- La implementación de Sophia descrita en los apartados anteriores está conectada al runtime; los apartados de pendientes corresponden a snapshots históricos y no deben leerse como tareas todavía abiertas.
- Se corrigió la recuperación del temporizador `BASE_VERT_TMR`: cada actualización procesa todos los intervalos completos de 25 ms, sin perder ticks si el navegador entrega un frame tardío. Se conserva el evento adicional de finalización después de alcanzar el frame final del label, como en `baseVertTmrHandler()`.
- CI del commit `32bcd5da12ba35f1c8c54166fe1abdafd5f2514f`: **155 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos. GitHub Actions run `47143013552`, job `verify`, finalizado correctamente.
- Pendiente de validación externa: probar en navegador las cuatro orientaciones, cámara durante transferencias, animaciones y colisiones frente al SWF original. La CI no sustituye esa comprobación visual.


## Sincronización de escala local y facing (3 de diciembre)

- Se detectó que, después de inicializar la geometría de superficie, `sophiaScaleX` podía conservar la dirección anterior mientras `facing` cambiaba con el movimiento.
- La física ahora actualiza ambos valores con la dirección local remapeada, manteniendo `revScaleX` como transformación independiente. Esto alinea renderizado y apuntado del cañón con el movimiento en las cuatro orientaciones.
- Se añadió una prueba de integración para invertir la dirección tras inicializar el estado de superficie.
- Commit: `6b82512f0211bfb206e1b91103a9f6d66e37e560`. CI run `47149593744`: **156 pruebas aprobadas**, TypeScript y build correctos.


## Auditoría de paridad Sophia y correcciones (3 de diciembre)

- Se añadió `docs/sophia-parity-audit-2026-12-03.md` con contraste estático contra AS3, hallazgos P1/P2, evidencias y criterio de aceptación 1:1.
- Se corrigió el salto orientado: impulso/objetivo y desprendimiento según superficie, preservando velocidad tangencial en pared. Se añadieron pruebas de integración de suelo, pared izquierda y techo.
- Se completó la ruta de pickups Crusher/Hyper, triple/homing missile y munición dedicada.
- Se portó una primera versión específica de triple misil y homing missile (triple spread, aceleración/fricción, selección de enemigo visible más cercano, retarget y timeout).
- CI de `fd3e962`: **164 pruebas aprobadas**, TypeScript y build correctos (Actions run `47152846971`).
- Pendiente de verificación: pared derecha, salto desde plataformas, selección/cooldown HUD, colisión exacta de misiles, animaciones y validación visual contra el SWF. No declarar aún paridad 1:1.


## Auditoría de misiles Sophia — correcciones verificadas (3 de diciembre, 17:35 UTC)

- Comparación directa con `SophiaBullet.as`: los tres misiles arrancan con velocidad hacia delante cero y los laterales con ±120; la aceleración hacia delante es 700 px/s², tope 425 y fricción lateral 0.6. Se corrigió la velocidad inicial del port.
- El homing original no tiene un límite genérico de 12 s mientras mantiene objetivo; solo entra en espera de 2 s cuando pierde el objetivo y explota si no se reactiva. Se eliminó el vencimiento genérico del homing.
- Commit funcional `c1020c2`, prueba de regresión `425f6bd`. CI run `47164094521`: **172 pruebas aprobadas**, TypeScript y build correctos.
- Pendiente: opción `GameSettings.sophiaWeapon` (triple/homing) aún no existe en los settings del port; comparar armas/animaciones/colisiones en las cuatro orientaciones; pruebas de salto desde pared derecha y plataformas; persistencia de munición/mejoras y comparación visual con SWF.


## Preferencia de arma clásica de Sophia

- Se añadió `sophiaWeapon` a la configuración persistente, con Triple Missile como valor predeterminado y Homing Missile como alternativa.
- La Flor de Fuego clásica desbloquea el arma configurada; si se recoge repetidamente, repone el doble de munición de un pickup normal (12 triple / 4 homing), respetando los máximos originales (60 / 20).
- Se mantiene la selección actual si el jugador ya tenía seleccionada otra arma secundaria, siguiendo la lógica de `updSubWeapon()`.
- El selector se expone en Opciones → General.
- Pruebas: selección de Homing Missile, reposición de munición y límite de Triple Missile.
- Commit funcional: `8ae6dcdf119ec2eadb4c4154bfe8f5f994496822`.
- CI run `47183378229`: **174 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.


## Pruebas de salto de Sophia desde plataforma y en agua

- Se cubrió el salto desde el estado de soporte de plataforma y la liberación de los identificadores de carry al despegar.
- Se verificó el tramo de 130 px de salto ascendente en agua y la variante de 82 px cuando se mantiene abajo.
- El código coincide con `Sophia.jump()` en estas condiciones; no hizo falta modificar runtime.
- Commit de pruebas: `eb66ecda92f68e30c8493d72dc172e501bf8001e`.
- CI run `47183691325`: **177 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.
- Sigue pendiente una prueba que ejecute el carry real de una plataforma móvil durante el despegue y validar visualmente las orientaciones/agua frente al SWF.


## Ciclo de vida de homing missile fuera de pantalla

- El homing missile activo ya no se elimina por el límite genérico del viewport mientras conserve un objetivo válido, reproduciendo `destroyOffScreen = false` / `updateOffScreen = true` del original.
- Al perder el objetivo se limpia `targetEnemyId`, entra en inactividad y vuelve a estar sujeto al descarte fuera de pantalla, en línea con `deactivateMissile()`.
- Se añadió una prueba con el proyectil fuera del viewport, pero dentro de los límites físicos del nivel, y con objetivo visible.
- CI run `47184155764`: **178 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.


## Paridad de misiles Sophia — objetivos y colisiones

- Homing Missile ahora puede seguir enemigos congelados y caparazones, como el original, y cambia de objetivo cuando el actual deja de ser válido.
- Corrección posterior de colisiones: Homing Missile ignora únicamente `HT_BRICK`, pero impacta `HT_GROUND_NON_BRICK`; Triple Missile también impacta suelo normal, aplica 400 de daño al Brick y termina cuando el bloque queda deshabilitado. Esta regla supersede el comportamiento intermedio documentado en esta sección.
- El impacto perforante contra un enemigo ya no provoca una explosión de radio ni daño colateral. Los enemigos blindados consumen y hacen explotar el misil cuando no está activo el cheat de perforación global.
- Se añadieron pruebas de selección/retarget, colisiones con terreno y daño de enemigos.
- CI run `47186228263`: **183 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.


## Homing Missile — rotación e inercia

- La rotación visual se calcula hacia el objetivo, no desde la velocidad actual.
- Al perder el objetivo, el misil conserva su velocidad durante los 2 segundos de inactividad; puede retargetear y reactivarse sin perder momentum.
- Pruebas de regresión para bearing e inercia inactiva.
- CI run `47186521101`: **185 pruebas aprobadas**, TypeScript y build correctos.


## Sophia — cañón y flip visual

- El cañón usa `sophiaScaleX` directamente, como `SophiaBullet.setDir()`; `reverseScaleX` solo afecta el flip de renderizado de la base.
- Se corrigieron offsets y dirección de disparo en techo y pared derecha.
- CI run `47186863551`: **185 pruebas aprobadas**, TypeScript y build correctos.


## Animación de misiles Sophia

- El renderer alterna `missileFlameStart` / `missile` a 30 fps para misiles activos.
- Homing Missile detenido conserva el frame `missile`, como el `stopAnim` del original.
- CI run `47187184019`: **185 pruebas aprobadas**, TypeScript y build correctos.


- Limpieza de metadatos de los misiles Sophia: eliminadas etiquetas genéricas `explosive` / `pierce_armor`; el impacto usa reglas explícitas equivalentes al original.
- CI run `47187501715`: **185 pruebas aprobadas**, TypeScript y build correctos.


## Auditoría del efecto SophiaExplosion

- Se confirmó en AS3 que el efecto tiene tres secuencias independientes: proyectil (`bulletExplodeStart/End`), enemigo (`enemyDieStart/End`) y Sophia (`playerDieStart/End`).
- Cada secuencia tiene un origen y un sonido propios. El efecto de enemigo destruye al enemigo al comenzar y difiere la comprobación de drops hasta que termina la animación.
- Las tres secuencias avanzan con `ANIM_FAST_TMR` a 30 fps; su terminación depende de alcanzar la etiqueta final correspondiente.
- El port todavía usa la explosión genérica. No se inventan duraciones ni frames: los números exactos se obtienen del `sprites-manifest.json` generado desde el SWF, que no está versionado en el repositorio.
- Próximo paso: conectar los tres tipos al clip extraído, respetar etiquetas/frames y sincronizar los drops con el final de la muerte del enemigo.


## Port funcional de SophiaExplosion

- Añadido el efecto tipado bullet/enemy/player y lectura dinámica de las etiquetas reales del clip extraído; avance a 30 fps y fotograma terminal visible.
- Conectados impactos de Sophia, expiración de misiles, muerte de enemigos y muerte normal de Sophia a sus secuencias específicas y SFX extraídos.
- Los enemigos eliminados por Sophia se retiran inmediatamente y dejan la animación enemy en su centro, no la animación física de muerte genérica.
- Los disparos regulares ignoran ladrillos intactos y generan SophiaExplosion al chocar con otro terreno.
- Añadidas pruebas de rangos de etiquetas, fallback sin manifiesto, muerte de enemigo, muerte de Sophia y expiración del clip.
- Pendiente explícito: portar `RandomDropGenerator` y enlazar su segunda comprobación al final de `enemyDieEnd`; el port todavía no tiene el sistema de drops original.


## Física de salto de Sophia

- Corregidos los valores AS3: salto 400, gravedad terrestre 1050, caída pasiva máxima 500 y caída bajo el agua 250.
- Portada la fricción vertical posterior al segmento fijo de 82/130 px: fuerte tras soltar Jump y suave si se mantiene pulsado.
- La bandera de liberación se sincroniza con el botón real al iniciar un salto bufferizado.
- Sophia no hereda la gravedad acuática genérica; el estado original mantiene `defyGrav` y el límite pasivo de 250.
- CI del commit anterior: 192 pruebas aprobadas, type-check y build correctos. El nuevo commit añade una prueba específica de caída acuática; su CI está pendiente.


## Pose visual de Sophia

- El renderer ahora reproduce offsets locales de la base y las ruedas: +8 px de ruedas durante el ascenso, restauración al caer y +2 px de base en la caída; base `up` desplazada -12 px respecto a la posición horizontal.
- Conectadas las etiquetas de hover y agua, alternancia de llamas a 25 ms y ruedas de agua a 60/30 ms; la rueda trasera normal se dibuja un frame por detrás usando el manifiesto.
- Se amplió `AssetRegistry.drawClipFrame` para permitir offsets locales de subclips sin alterar los assets.
- CI del commit de renderer: 199 pruebas aprobadas en 7 archivos, TypeScript y build correctos (run 47194293430).
- Portado el temporizador normal de ruedas: 100/70/45 ms según velocidad tangencial y 60/30 ms en el ciclo de agua. Pendiente: transición `hoverTrans`, rebote de base y comparación visual con SWF.


- La animación normal de las ruedas ya usa el temporizador variable original; se separó de la temporización genérica de pasos del resto de personajes.
- CI del commit `611bdbe`: 200 pruebas aprobadas en 7 archivos, TypeScript y build correctos (run `47194784952`).


## Auditoría de drops Sophia

- Confirmada la probabilidad base 25% más los offsets de ItemDropRate (20%, 22.5%, 25%, 32.5%, 40%).
- Moderno: drop 50/50 entre munición de misil y homing; clásico: solo la munición del arma activa, o ninguna.
- Hay dos tiradas independientes: Enemy.die() al morir y SophiaExplosion.destroy() al finalizar `enemyDieEnd`.
- La recogida (+6/+2 y topes 60/20) ya existe en el port; faltan generación, render, sonido y ciclo de vida de SophiaPickup.


## Correcciones tras la prueba manual de Sophia — 3 de diciembre

- Se restauró la generación de munición al derrotar enemigos: probabilidad base del 25%; en modo moderno reparte de forma independiente 50/50 entre munición Triple Missile y Homing Missile; con Classic Upgrades solo genera munición del arma desbloqueada, priorizando Triple Missile como Sophia.updDrops().
- Se añadieron pruebas deterministas para los límites de probabilidad, selección de tipo, modo clásico y exclusión de otros personajes.
- Las mejoras y municiones UPG_* / REG_* de Sophia ahora se dibujan con el clip original SophiaPickup y su etiqueta real (wallClimb, ceilingClimb, missileAmmo, etc.). Antes caían en el fallback genérico de Mushroom, lo que hacía que pickups distintos parecieran hongos.
- Se añadió el SFX extraído SophiaGetPickupSnd para las mejoras y municiones específicas de Sophia.
- Los disparos normales reciben rotación derivada del vector de puntería; los Triple Missiles actualizan su rotación al vector de trayectoria durante la aceleración. Los proyectiles de Sophia se dibujan en las coordenadas de registro del cañón, sin el desplazamiento vertical genérico de otros proyectiles.
- La secuencia de asta ahora respeta las diferencias AS3: Mario/Luigi (MarioBase) se centran en el asta y giran al terminar el deslizamiento; Sophia hereda el anclaje izquierdo y permanece mirando a la derecha.
- Al detenerse Sophia, el temporizador y frame de rueda vuelven a la pose inicial, como SophiaWheel.stopAnim().
- Commits funcionales/test: 6b9975f, c6c1c37, a4803aa, 450daa9, 149fe45, 932d0a5, 49dba4c, c286e0f, 5eed25d, 0feb1cd, d832d5a, 729b00c.
- CI del último commit: run 47202503741 — pruebas, TypeScript y build aprobados.

### Pendiente de validación / paridad completa

- El drop de munición se crea al confirmar la muerte del enemigo; aún falta sincronizar el segundo chequeo y el momento de aparición exactamente con el final de SophiaExplosion.enemyDieEnd, además del fade/destrucción temporizada original de Pickup.appearFromObject().
- La generación de pickups aleatorios no sustituye los items explícitos contenidos en bloques; la tabla completa de upgrades y su persistencia debe seguir comparándose con StatManager.
- La geometría de disparo ahora coincide con los offsets y ejes del AS3, pero requiere validación visual en las cuatro orientaciones con el SWF.
- La adhesión requiere recoger UPG_wallClimb; el techo requiere también UPG_ceilingClimb. La prueba de navegador debe desbloquear ambas antes de evaluar escalada. Falta validar en navegador las transiciones reales.
- La secuencia de asta se ajustó para el anclaje/facing específico de Sophia; fireworks, bonus de tiempo, música y entrada al castillo siguen necesitando comparación audiovisual completa.
- La pose de ruedas ahora se reinicia al detenerse; aún falta comparar los ciclos y offsets de caminar/girar/saltar en navegador con el SWF.


## Ciclo de vida de los drops de munición Sophia

- En los enemigos derrotados por Sophia, la creación del pickup se difiere hasta que SophiaExplosion alcanza el frame terminal de enemyDieEnd, en vez de mostrar la munición al instante.
- Si el clip original no está disponible y se usa el fallback de explosión genérica, el drop sigue siendo recuperable.
- Se portó el ciclo de desaparición de Pickup.appearFromObject(): alpha 0.65 tras 4 s y destrucción tras 7 s.
- La selección de la tabla de drops usa powerupMode (GameSettings.classicMode), no el toggle independiente Classic Upgrades: moderno = ambas municiones 50/50; clásico = munición del arma desbloqueada, o ningún drop si no hay arma.
- Pruebas deterministas: probabilidad 25%, selección independiente 50/50, modo clásico/moderno, deferencia hasta enemyDieEnd y expiración 4+3 s.
- Commits: 3c6f624, 7f36d31, 1456880, d46b0c2, 37dc9e8, 99ab2a2.
- CI de la última revisión de código: pendiente al registrar esta actualización.


## Ajuste final de anclaje del asta para Sophia

- Se afinó el desplazamiento del anclaje heredado: Mario/Luigi usan el centro del asta por el override de MarioBase; Sophia usa el borde izquierdo de la hitbox original de 12 px (offset de 6 px), sin el giro que MarioBase aplica al terminar el deslizamiento.
- Se añadió una prueba de regresión que verifica posición y orientación durante la secuencia.
- Commits: 7d8e888, 5fe9845.
- CI run 47203527955: pruebas, TypeScript y build aprobados.


## Secuencia final de Sophia — detach y marcha automática

- Se reprodujo Sophia.slideDownFlagPole(): al iniciar el deslizamiento se cancela cualquier transferencia de superficie, Sophia se desprende de pared/techo, sale del hover y restablece base/cañón/escala a la orientación horizontal derecha.
- Se corrigió un fallo de control: la secuencia forzaba moveDir=1, pero el integrador de Sophia leía directionalInput directamente; sin input físico no caminaba. Durante la fase walking se inyecta el input local Right, como Character.flagDelayTmrLsr().
- Se añadieron pruebas de regresión para desprendimiento, orientación del cañón, facing y marcha automática sin entrada física.
- Commits: f740a5e, 7619283, f47dcbf, ee4b84d, 0eab7fb, 65ea986.
- CI run 47204174010: pruebas, TypeScript y build aprobados.


## Revisión de Triple Missiles y animación de Sophia

- Comparación directa de `SophiaBullet.as`: Triple Missiles mantienen la rotación de lanzamiento; solo Homing Missiles actualizan el ángulo continuamente hacia el objetivo. Se eliminó el giro dinámico incorrecto de los Triple Missiles.
- La rotación inicial de Triple Missiles ahora reproduce las ramas de `SophiaBullet.setDir()` según dirección de disparo y orientación de superficie.
- Pruebas de regresión cubren disparo horizontal sin rotación, disparo vertical hacia arriba y disparo desde pared.
- CI run 47227227949 (código) y 47227289777 (documentación) deben quedar aprobadas para cerrar esta revisión.
- Auditoría de `Sophia.as` confirmó que el ciclo original incluye además rebote periódico de la base, transición progresiva de base/ruedas al apuntar arriba, animación de giro del chasis, rebote de aterrizaje y estados específicos de hover/agua.
- El port actual aún no reproduce el rebote de base, la transición progresiva de las ruedas/base ni el giro del chasis. Se documentó como brecha abierta en `sophia-playtest-findings-2026-12-03.md`; no declarar paridad visual 1:1 hasta portar y validar esos estados.


## Primera ampliación de la animación de marcha de Sophia

- El código AS3 confirma que el cuerpo rebota independientemente del ciclo de ruedas. Se añadió el temporizador equivalente a BASE_VERT_TMR: offsets 0/2 px, con cadencia 150/125/100 ms según velocidad tangencial y también al moverse adherida a una superficie.
- La pose de apuntado arriba ahora aplica los offsets horizontales originales de las ruedas (delanteras ±16→10 px y traseras ∓16→10 px, mediante ajustes de 6 px) además del desplazamiento vertical del chasis.
- Se añadieron pruebas de la pose y del rebote. CI run 47227651430: tests, TypeScript y build aprobados.
- Pendiente: transición progresiva de MOVE_PARTS_TMR, giro de SophiaBase mediante BASE_TURN_TMR, rebote de aterrizaje y validación visual comparativa.


## Animación de giro del chasis Sophia

- Se añadió el temporizador de dos pasos de BASE_TURN_TMR (60 ms por paso) al cambiar de dirección, y el renderer selecciona `turnStart` / `turn-2` antes de volver a `horz`.
- Se añadió una prueba determinista de los dos estados temporizados.
- La secuencia se basa en `Sophia.sophiaPressLftBtn/RhtBtn()`, `BASE_TURN_TMR` y `SophiaBase.checkFrame()`; queda comparar el frame terminal y la transición real con el SWF.
- La transición progresiva de apuntado arriba/abajo (MOVE_PARTS_TMR) y el rebote de aterrizaje siguen pendientes.


## Transición progresiva de apuntado de Sophia

- Se implementó el equivalente a MOVE_PARTS_TMR: cada 50 ms el chasis sube 4 px y las ruedas se desplazan 2 px hacia dentro; tras tres pasos alcanza el label `up`. Al soltar arriba, la transición se reproduce en sentido inverso.
- La animación usa progreso persistente en HeroEntity y offsets de subclips, no una selección instantánea de pose.
- Pruebas cubren los tres escalones (1/3, 2/3 y 3/3). CI run 47228404914 del commit e1c552a: tests, TypeScript y build aprobados. CI run 47228492179 de documentación: aprobada.
- Pendiente validación visual del clip terminal y rebote de aterrizaje.

## Correcciones adicionales de paridad Sophia: controles, proyectiles y HUD

- Sophia.as / SophiaBase.as se volvieron a contrastar con el port. El cambio de dirección actualiza el facing al soltar el apuntado, pero no superpone turnStart sobre los labels diag/up; el clip de giro de dos pasos (60 ms por paso) solo se reproduce desde la pose horizontal.
- El salto/hover ahora conserva el estado de botón: aterrizar mientras salto sigue pulsado no se considera una liberación; el hover se corta al soltar; la pérdida de foco, pagehide y el cambio a pestaña oculta limpian las teclas retenidas. El primer consumo del hover ocurre tras el intervalo original de 300 ms.
- Se corrigió el orden de transformación de drawClipFrame para reproducir la matriz Flash translate * rotate * scale. Antes, la combinación de facing=-1 y rotación espejaba los disparos después de rotarlos y podía invertir su orientación.
- Los disparos normales de Sophia (bullet/Hyper/Crusher) consumen el proyectil al tocar HT_BRICK. Los ItemBlocks hacen bounce y quedan deshabilitados sin liberar su contenido; los ladrillos vacíos reciben daño 100/200/300. Triple Missiles aplican 400 de daño y terminan al deshabilitar el Brick; Homing Missiles no registran HT_BRICK.
- Se restauró el clip original SophiaHoverBar en la posición fija (30,100), con frame hoverFuel + 1.
- Se añadió un inyector de pickups exclusivamente de QA: #debug-pickups y teclas 1–0, -, =, [ y ]. No altera el XML ni el comportamiento de campañas normales.
- Pruebas nuevas cubren offsets de hover en los tres pasos de apuntado, cambio de facing durante/después de apuntar, liberación del botón y catálogo de pickups de QA. La validación visual manual contra el SWF sigue pendiente; no declarar todavía paridad completa.

- Nueva comparación de salto: Sophia.as espera DEL_BASE_JUMP_BOUNCE_TMR = 60 ms entre pressJmpBtn() y jump(); el port ahora reproduce el retardo y el rebote previo de +4 px, no salta en el mismo frame.
- Sophia no tiene doble salto ni swim-jump genérico en el aire. El primer toque inicia el salto; una liberación permite el segundo toque de hover, que se mantiene solo mientras el botón siga pulsado.
- SophiaHoverBar solo se muestra cuando UPG_hover está activo, igual que updHoverBarVisibility(). El renderer usa índice cero-based hoverFuel, equivalente al frame AS3 one-based hoverRemaining + 1.

- Se modeló también engagedHover: al soltar salto, Sophia conserva las ruedas en el frame hover y la base en el offset vertical de hover; el primer uso pasa por hoverTrans durante 60 ms. Las ruedas permanecen en su X original al apuntar arriba mientras engagedHover está activo. En suelo puede reactivarse; en pared/techo no hasta aterrizar o desactivar el modo.

- Regresión de bloques: dos balas normales acumulan 100 + 100 y rompen el ladrillo de 125 HP; Triple Missile aplica 400 y se consume al romperlo; un proyectil en ItemBlock lo deja usado sin entregar UPG_hover.


## Sophia: latest playtest regressions addressed

- Cancel the horizontal `BASE_TURN_TMR` when up-aim starts, matching `Sophia.sophiaPressUpBtn()`; a stale turn pose can no longer reappear after aim transition.
- Rechecked the original `Sophia.checkState()/moveWheelsUp()`: the +2px `BASE_VERT_OFS_FALL` is intentional only while descending on the floor after a jump. The renderer applies it in that state, not during ascent or on wall/ceiling orientations; the separate landing bounce is +4px for 60ms.
- Clear both held-key and previous-input state on blur/pagehide/hidden-tab transitions. If a browser loses keyup, Sophia now treats an unheld jump as released, stops hover, and can accept a new press after focus recovery.
- The original level XML contains multiple pickup families, but Fire Flower and Sophia `UPG_*` / `REG_*` items are not standard contained items in the supplied SMB/Lost Levels/Special maps. The existing `#debug-pickups` QA injector exposes the complete Sophia pickup catalog without changing level data.
- Regression tests cover turn cancellation, airborne base registration, focus-loss recovery, block impacts, projectile rotation, and pickup application. Latest branch changes are committed; a fresh CI run for the current head is still required before calling the revision verified. Manual visual comparison against the original SWF remains mandatory for 1:1 acceptance.

- Follow-up to jump audit: landing now immediately deactivates Sophia hover, clears the fixed jump-rise target, restores the released-jump state, and runs the original one-shot +4px base bounce for 60ms before returning to the normal +2px movement bounce. Added a landing integration regression and pose-priority regression.

- Correction: the +2px falling offset was initially classified as extraneous; source tracing confirmed it is part of `moveWheelsUp()` on descent. The code and regression test now preserve it only under the original condition.


## Pickup behavior correction

- Verified `Brick.addObj(IT_MUSHROOM_RED) → Pickup.generateNextUpgrade() → StatManager.getRandomUpgrade()`: modern Sophia's ordinary red Mushroom blocks must progress through its available upgrade pool and then missile ammunition. The port restores that sequence; classic-upgrades mode still uses the Fire Flower bundle.
- Clock now adds 100 seconds, Wing applies the original 10-second water-state effect, Atom clears visible enemies, and Exploding Rabbit performs full-powerup instead of sharing Atom's explosion behavior.
- Added regression tests for these effects and documented the original AS3 call paths in `docs/sophia-parity-audit-2026-12-03.md`.

- Source correction: the modern upgrade pool is used by normal red Mushroom ItemBlocks because `Brick.addObj()` calls `Pickup.generateNextUpgrade()`. The final resolver now matches that original call chain; the intermediate change that left modern duplicate Mushrooms unchanged was superseded.

- The Sophia QA injector now has a complete documented keyboard map for all original campaign pickup families and Sophia-specific `UPG_*` / `REG_*` items. Regression coverage verifies the complete regular/debug catalog without changing level XML.


- CI del commit `f3c9cab89f` (run 47244669730): 261 pruebas aprobadas, TypeScript y build de producción aprobados. La última corrección reproduce la transición `hoverTrans` de 60 ms al desactivar hover; la prueba visual en navegador contra el SWF sigue pendiente.


## Corrección de colisiones de proyectiles Sophia contra bloques

- Relectura de `Brick.hitProj()`, `Brick.confirmedHitProj()` y `Brick.bounce()`: un proyectil que golpea un ItemBlock normal no recoge ni libera el objeto; el bloque rebota y queda deshabilitado. Solo las variantes de bloque de monedas entregan monedas por impacto.
- Se sustituyó la ruta incorrecta que llamaba `hitBlockFromBelow()` (colisión de cabeza del personaje) por `hitBlockWithProjectile()`, separando ambos comportamientos.
- Se aplicó `HealthValue.BRICK = 125` y el daño de `DamageValue.as`: normal 100, Hyper 200, Crusher 300, Triple Missile 400. Los disparos normales consumen el proyectil y muestran la explosión al impactar; Triple Missile aplica su daño de proyectil y conserva el comportamiento de vuelo definido por su clip/colisión.
- Se actualizaron regresiones: dos impactos normales para romper un ladrillo (100 + 100), ItemBlock se desactiva sin entregar el pickup, y Triple Missile aplica 400 de daño.
- Se corrigió también la prueba de progresión de Fire Flower para obtener el objeto por la ruta real de golpe de cabeza al bloque, no disparándole.

- Corrección de fuente posterior: `Brick.confirmedHitProj()` ejecuta `bounce()` en bloques con objeto y `takeDamage()` en ladrillos vacíos. `SophiaBullet.hitGround()` solo evita terminar el proyectil mientras el Brick siga activo; cuando el daño lo deshabilita, el impacto termina también Triple Missile. Esta corrección supersede las notas históricas anteriores que indicaban que Triple Missile permanecía atravesando el ladrillo.


## Colisión de misiles Sophia con terreno — corrección final

- `SophiaBullet.hitGround()` confirma que todos los tipos de SophiaBullet explotan y terminan al tocar terreno que no sea un Brick activo. Esto incluye Triple y Homing Missiles.
- Homing Missile solo elimina `HT_BRICK`; no elimina `HT_GROUND_NON_BRICK`. Por tanto ignora ladrillos activos, pero impacta suelo y bloques ya deshabilitados.
- Triple Missile sí registra `HT_BRICK`, aplica 400 de daño y termina al deshabilitar el ladrillo; también termina al tocar suelo normal. Se eliminaron las expectativas anteriores de penetración del terreno.
- CI run 47246009525 para `a2bd632b8a`: 8 archivos de pruebas, 262 tests aprobados; TypeScript y build aprobados (1,693 módulos).

- Animación de giro: se alineó el temporizador de dos pasos de 60 ms con `MOVE_PARTS_TMR`. Al cambiar de dirección mientras Sophia vuelve de apuntar arriba, el frame se recupera según el `currentCount` original: `turnStart → turn-2 → horz`, sin prolongar un frame extra. CI 47246446383: 263 tests, TypeScript y build aprobados.


## Revisión final de hover en paredes y progresión de mejoras

- Se releyó `Sophia.pressJmpBtn()`: hover en pared/techo requiere que `checkDropFromWall(true)` permita la pose horizontal. La implementación ahora comprueba las cuatro esquinas/centros de la HRect prevista y no activa hover si el espacio está bloqueado.
- Al poder desprenderse, Sophia pasa a orientación de suelo con soporte `none` y sigue en el aire; esto evita que el siguiente frame interprete la pose como aterrizada y cancele hover.
- `sophiaViewedUpgrades` se conserva entre áreas por tubería y entre niveles de una misma campaña. Los ItemBlocks no repiten una mejora que ya fue generada antes de ser recogida.
- La colisión de bloques usa `pr.damage * 100` para los disparos normales/Hyper/Crusher, ya que el original representa los tres con el mismo tipo de proyectil y cambia su daño.
- CI 47247471965: 268 pruebas aprobadas, TypeScript y build aprobados.

## Revisión de observaciones manuales de Sophia (4 de diciembre)

### Física y animaciones
- `ST_WALL_TRANS` ahora bloquea movimiento tangencial, cambios de facing y actualización del apuntado hasta completar la transición, siguiendo los retornos tempranos del AS3.
- Los saltos de pared conservan la velocidad tangencial existente: `Sophia.jump()` solo aplica el impulso normal y el objetivo horizontal de 130px.
- La pose `turnStart → turn-2 → horz` puede ejecutarse durante el retorno progresivo de `diag`; el renderer no espera a que `sophiaAimUpProgress` llegue a cero.
- Las colisiones durante saltos de Sophia desde techo ya terminan el estado de salto: contacto lateral inicia la transición de pared; aterrizaje sobre bloque restablece orientación y soporte de suelo para continuar `checkWallsForClimb`.

### Armas, pickups y fin de nivel
- Fire Flower no altera la paleta de Sophia ni la de `SophiaHoverBar`. Los proyectiles Sophia reproducen el `StatFxFlash` original (34ms, 400ms) solo en el proyectil.
- Homing Missile conserva `scaleX=1`; la orientación se representa mediante rotación, como en `SophiaBullet.setDir()`. No requiere un sprite espejado independiente.
- Se añadió cobertura de recogida para recarga de munición: Missile +6, Homing Missile +2. Los drops de enemigo conservan el 25% original y las restricciones de desbloqueo del modo clásico.
- El mástil mantiene la posición inicial de la bandera al tocarlo. Personaje y bandera descienden independientemente a 220px/s; Sophia aterriza en el suelo si llega antes que la bandera, y el retraso de 300ms conserva el estado `onGround`.
- La detección del mástil usa el HRect del personaje contra el trigger original de 12px. El bonus se calcula con el centro vertical del HRect, también cuando Sophia llega desde pared/techo.

### Validación
- CI 47345872970 para `e61772e`: tests, TypeScript y build aprobados.
- Se añadió una regresión de contacto de bandera desde el HRect de Sophia, otra de descenso independiente de personaje/bandera, y cobertura para interrupción del salto desde techo y turn frames durante retorno de apuntado.
- El commit posterior `ca8ff5b` ajusta el ancho del trigger a 12px; pendiente confirmar su CI.
- La inversión de movimiento mientras se apunta arriba se conserva deliberadamente: el AS3 establece el botón tangencial antes de ignorar el cambio de facing, y `movePlayer()` sigue moviendo el vehículo en esa dirección. No se cambia ese comportamiento porque sería una desviación del original.

- Wall-to-wall reattachment now follows `Sophia.activateAttachToWall()`: 8px inverted offset at the target block bottom, preserved tangential velocity, side-specific X anchor and original scale flip; the adjacent tile must be clear. Regression coverage includes the contact geometry.
- CI 47346958220 for `f0df584`: 8 test files, 275 tests passed; TypeScript and production build passed.

- Se revalidó `SophiaBullet.setDir()`: los disparos Normal/Hyper/Crusher comparten orientación por superficie; Triple conserva su orientación de lanzamiento y Homing fuerza `scaleX=1` y rota hacia el objetivo. El renderizador no dibuja cajas de depuración para misiles; cualquier caja que persista necesita inspección visual del alpha/mask de `SophiaBullet`.

- Homing Missile ya no cambia `facing` con la velocidad: mantiene `scaleX=1` y actualiza exclusivamente la rotación hacia el objetivo, como `SophiaBullet.updateStats()`. Regresión de rotación hacia atrás aprobada.
- CI 47347891324 para `79ea935`: 8 test files, 276 tests passed; TypeScript and production build passed.

- Seguimiento de Homing Missile: `updateProjectiles()` aún sobrescribía `facing` con el signo de `vx` pese al `scaleX=1` original. Se eliminó; una prueba verifica `facing=1` y rotación de 180° al seguir un objetivo situado detrás.
- CI 47347891324 para `79ea935`: 8 test files, 276 tests passed; TypeScript and production build passed.
- El posible rectángulo visible no procede de un `strokeRect` en `drawProjectile()`; queda pendiente inspeccionar el alpha/mask del asset si la validación visual aún lo muestra.


- Fin de nivel Sophia: geometría de `FlagPole` verificada desde el SWF: bounds 12x300px y anclaje `GLOB_STG_BOT - 3 tiles`. El descenso de bandera termina a 1.25 tiles sobre esa base (Y=344 en escenario 480px). Se corrigió el stop que antes estaba 96px por debajo y se recuperaron los clips de escenario `flagPole`/`flagPoleTop`.


- Sophia: el render de `SophiaBase` ya no superpone `turnStart`/`turn-2` mientras el label original permanece detenido en `diag` durante el retorno de apuntado. Al volver a pose horizontal, conserva los fotogramas temporizados de giro. Pruebas de pose y regresión integradas; CI 47353884645 aprobada (280 tests, TypeScript y build).
