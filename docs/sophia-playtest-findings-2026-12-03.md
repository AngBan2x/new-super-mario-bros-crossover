# Informe de pruebas de Sophia — 3 de diciembre de 2026

## Reproducción externa

Prueba manual del port en navegador, reportada por el usuario:

1. El estado de power-up no progresa como se espera y aparecen hongos repetidamente.
2. La secuencia de finalización del nivel no coincide con el original.
3. El ángulo/dirección de los proyectiles no coincide con la orientación y el modo de disparo.
4. No se consiguió adhesión a paredes ni techo.
5. Los disparos normales salen desalineados respecto al cañón.
6. No se pudieron probar los misiles porque no se consiguieron.
7. La animación de desplazamiento/ruedas de Sophia requiere revisión visual.

## Hallazgos confirmados en el código y en las fuentes AS3

- El hongo no es la mejora de escalada: para Sophia otorga Hyper; en modo clásico también Hover. La fuente AS3 declara por separado los upgrades Wall Climb, Ceiling Climb, Crusher y Missile.
- En modo clásico, la Flor de Fuego otorga Crusher, Wall Climb, Ceiling Climb y el arma secundaria configurada (Triple Missile o Homing Missile). En modo moderno, la rama actual otorga Homing Missile y Hyper, no Wall/Ceiling Climb.
- La adhesión exige los upgrades `UPG_wallClimb`; la adhesión al techo exige además `UPG_ceilingClimb`. Por tanto, no basta con mantener una dirección contra la pared si Sophia no ha obtenido los upgrades.
- El AS3 original define offsets de salida del disparo normal: horizontal (+/-12 px X, 25 px Y), y disparo hacia arriba (8 px X, 50 px Y), además de una velocidad de 450 px/s. La implementación web centraliza aim/origen en `getSophiaCannonAim()`; debe contrastarse contra el punto de registro real de la base/cañón en las cuatro orientaciones.
- El AS3 original define tres posiciones de Triple Missile (top/mid/bottom), velocidad angular de 120 px/s y orientación según el eje del disparo. La implementación web necesita validar también el orden/posición visual de los tres proyectiles, no solo sus velocidades.
- El sistema de drops de Sophia sigue incompleto en el port: falta generación, renderizado, sonido y ciclo de vida de `SophiaPickup`. La recogida de munición ya está implementada, pero no basta para probar el ciclo completo de drops.
- La secuencia de final de nivel tiene fases separadas (deslizamiento por asta, retraso, caminar, bonus de tiempo y celebración); requiere comparación fase a fase con `Level.as` y `FlagPole.as`, no un ajuste aislado de duración.
- La pose de ruedas ya tiene temporización variable portada, pero la animación completa todavía requiere comparación visual con los clips extraídos, especialmente el ciclo de caminar y los cambios de pose al girar/saltar.

## Plan de corrección y aceptación

1. **P1 — Drops y power-ups de Sophia:** completar selección de drops desde `RandomDropGenerator.as`, crear los pickups específicos con su tipo original, animación, colisión, sonido y lifecycle. Verificar que hongo, Flor de Fuego, upgrades y munición sean entidades distintas y que repetir una recogida no sustituya el estado por el icono genérico de hongo.
2. **P1 — Cañón y proyectiles:** comparar origen, vector, rotación, hitbox y offsets del disparo normal y Triple/Homing Missile contra `SophiaBullet.as` en suelo, pared izquierda, techo y pared derecha. Añadir fixtures de las cuatro orientaciones y pruebas de origen/ángulo.
3. **P1 — Escalada:** verificar en una partida con Wall Climb y Ceiling Climb realmente desbloqueados; probar adhesión desde suelo, transferencia pared-suelo, cambio de pared, adhesión al techo y desprendimiento. No aceptar solo pruebas de los evaluadores puros.
4. **P1 — Final de nivel:** comparar con `Level.as`, `FlagPole.as` y el personaje base; validar secuencia, posición final, movimiento, música, fireworks, bonus de tiempo y transición al siguiente nivel.
5. **P2 — Animación de caminar:** comparar labels y tiempos del clip original de SophiaBase/SophiaWheel/SophiaFrontWheel/SophiaBackWheel; verificar rueda delantera/trasera, offsets, facing y velocidad tangencial en las cuatro orientaciones.

## Criterio de cierre

No declarar paridad 1:1 hasta que cada caso anterior tenga prueba automatizada cuando corresponda y validación visual en navegador contra el SWF original. Los resultados de CI por sí solos no prueban la alineación visual ni la secuencia audiovisual.


## Estado de las correcciones

Implementado en la rama gpt/web-port:

- Drops de munición Sophia tras derrotar enemigos, con probabilidad base 25% y selección 50/50 en modo moderno; modo Classic Upgrades respeta el arma desbloqueada.
- Renderizado de todos los identificadores UPG_/REG_ de Sophia con el clip SophiaPickup y etiquetas AS3 originales. Esto elimina la representación engañosa de todos esos objetos como hongos.
- SFX específico SophiaGetPickupSnd al recoger upgrades/munición.
- Rotación de los disparos normales según el vector de aim y actualización de la rotación de Triple Missile durante su trayectoria.
- Renderizado de proyectiles Sophia en el punto de registro del cañón.
- Anclaje y facing del deslizamiento por asta específicos de Sophia, diferenciados de MarioBase.
- Reinicio de la animación de ruedas cuando Sophia deja de moverse.

CI del commit de código más reciente antes de documentación: run 47202503741, pruebas + TypeScript + build aprobados.

Todavía no se declara resuelta la paridad completa. En particular, falta sincronizar la generación del drop con el final de SophiaExplosion.enemyDieEnd y reproducir el ciclo de expiración de Pickup.appearFromObject(); validar las cuatro orientaciones de disparo; verificar en navegador la escalada después de obtener Wall Climb y Ceiling Climb; y comparar visual/auditivamente la secuencia de nivel y los ciclos de ruedas con el SWF.


### Drops: sincronización y expiración

- El drop generado por una muerte de Sophia ahora queda asociado al efecto enemy y aparece al finalizar SophiaExplosion.enemyDieEnd.
- Se respeta el fade al 65% después de 4 segundos y la eliminación a los 7 segundos.
- La selección de tabla se basa en powerupMode clásico/moderno, como GameSettings.classicMode del AS3. El modo moderno puede producir ambos tipos de munición incluso antes de desbloquear el arma; el modo clásico solo produce munición para el arma desbloqueada.
- Se añadieron pruebas para la aparición diferida y el ciclo de expiración. El resultado de CI de esta revisión se está verificando.


### Ajuste de la secuencia de asta

- Sophia conserva el anclaje izquierdo de la hitbox del asta (12 px de ancho, offset de 6 px) y el facing derecho; Mario/Luigi conservan el override de centrado y giro de MarioBase.
- Prueba de regresión añadida. CI run 47203527955: pruebas, TypeScript y build aprobados.


### Sophia al tocar el asta: desprendimiento y auto-marcha

- Al iniciar la secuencia se cancela la transición de superficie, Sophia se desprende de paredes/techo, desactiva hover y restablece orientación horizontal derecha.
- Se corrigió la marcha automática posterior a los 300 ms: Sophia ahora recibe el equivalente local a Right aunque el jugador no mantenga una tecla.
- Pruebas de regresión para detach, escala/facing, orientación del cañón y movimiento automático. CI run 47204174010: pruebas, TypeScript y build aprobados.


## Revisión de proyectiles y animación original — 3 de diciembre

### Triple Missiles frente a Homing Missiles

Comparación directa con `src/com/smbc/projectiles/SophiaBullet.as`:

- `SH_MISSILE` crea tres proyectiles (top/mid/bot). Los externos comienzan con componente lateral de `±120`, aceleran en el eje principal hasta `425` y amortiguan la componente lateral con fricción `0.6`.
- La rama `SH_MISSILE` de `setDir()` no actualiza `rotation` durante `updateStats()`. El sprite conserva la orientación de lanzamiento definida por la postura/orientación de Sophia.
- `SH_HOMING_MISSILE` sí actualiza `rotation` en cada actualización con el ángulo hacia el objetivo (`atan2(yDist, xDist)`).

Se corrigió el port: Triple Missiles ya no rotan siguiendo su vector de velocidad. Ahora conservan la rotación inicial equivalente a `SophiaBullet.setDir()`, incluida la orientación de disparo sobre superficies. Se añadieron pruebas para disparo horizontal, vertical y pared. La CI debe validar este cambio antes de considerarlo integrado.

### Animación de Sophia: diferencia funcional confirmada

La animación original no consiste únicamente en girar las ruedas. `Sophia.as` coordina varios temporizadores y subclips:

- `WHEEL_TMR`: ciclo de la rueda delantera y sincronización de la trasera, con retrasos dependientes de velocidad (100/70/45 ms) y agua (60/30 ms).
- `BASE_VERT_TMR`: rebote vertical del cuerpo/base mientras avanza, con posiciones normales `-4/-2`, y posiciones distintas al apuntar arriba; también controla el rebote de aterrizaje.
- `MOVE_PARTS_TMR`: al apuntar arriba, mueve la base hacia arriba en pasos de 4 px y acerca las ruedas 2 px por paso; al soltar, revierte la pose. El estado final usa el label `up`.
- `BASE_TURN_TMR`: al cambiar de dirección, reproduce `turnStart`/frames intermedios; el clip termina en la pose horizontal.
- Las ruedas tienen estados adicionales para hover (`hoverTrans`, llamas grandes/pequeñas), agua (`water-1/2`) y salto/caída (posiciones verticales diferentes).

El port actual ya reproduce parte del ciclo de ruedas, la selección `up/horz`, algunos offsets verticales de salto, hover y agua. Sin embargo, el render actual no reproduce el rebote periódico de la base, el desplazamiento progresivo de ruedas/base al apuntar arriba, ni la secuencia de giro del cuerpo. Tampoco debe asumirse que el movimiento completo está representado por `walkFrame`.

### Siguiente trabajo de paridad visual

1. Validar visualmente la transición progresiva de apuntado arriba/abajo (`MOVE_PARTS_TMR`, 50 ms por paso) y el giro de dirección (`BASE_TURN_TMR`, 60 ms por paso); ajustar el frame terminal si el clip extraído lo requiere.
2. Añadir el rebote de aterrizaje y pruebas deterministas de los estados/transiciones de pose.
3. Comparar visualmente el ciclo contra el SWF original; los clips extraídos deben ser la fuente de verdad para offsets y frames.

No declarar la animación 1:1 hasta completar esos pasos y hacer validación visual en navegador.


### Implementación parcial posterior a la auditoría

- Añadido estado temporal de rebote del chasis a `HeroEntity`; se actualiza en la simulación y se representa como offset del subclip SophiaBase.
- Añadidos offsets horizontales de las ruedas para la pose de apuntado vertical, según los valores originales ±16 px a ±10 px.
- Pruebas deterministas para rebote del chasis y offsets de apuntado.
- La CI del commit de pruebas `25568dd` aprobó tests, TypeScript y build. Los commits posteriores de refinamiento también deben pasar CI.

- Se incorporó el temporizador de giro y la selección de los labels `turnStart`/`turn-2` al cambiar de dirección; prueba unitaria para ambos pasos. CI de este último cambio pendiente.

- Implementada la transición progresiva de apuntado arriba/abajo en tres pasos de 50 ms y su reversión, con offsets de chasis y ruedas interpolados en pasos discretos. Pruebas deterministas cubren los tres estados. CI run 47228404914: tests, TypeScript y build aprobados. CI run 47228492179 para la documentación: también aprobada.

### Revisión adicional: dirección, salto/hover, proyectiles y pickups

- La inspección de Sophia.sophiaPressLftBtn/RhtBtn() confirma que el cambio de scaleX es inmediato al soltar arriba, pero el clip de giro solo se reproduce si el label actual es horizontal/turn. En diag o up, el original detiene la animación del chasis; el port ahora cambia facing sin desplazar un clip de giro encima de esa pose.
- El estado de salto distingue la primera liberación (habilita el segundo toque) de la liberación del botón durante hover (lo desactiva). Al aterrizar con el botón aún pulsado no se marca una liberación ficticia. Las teclas se limpian también en blur, pagehide y visibilitychange.
- drawClipFrame ahora aplica rotación antes de escala, reproduciendo la composición matricial de Flash. Este orden es esencial cuando un disparo tiene simultáneamente rotation y scaleX=-1.
- Los proyectiles normales, Hyper y Crusher activan ItemBlocks o rompen ladrillos y terminan con su explosión. Triple Missiles activan/rompen los bloques pero mantienen su penetración original; Homing Missile no colisiona con ladrillos.
- El HUD usa el clip SophiaHoverBar original en (30,100), seleccionando el frame según las ocho unidades de hover.
- El dataset SMB/Lost Levels/Special no contiene FireFlower ni identificadores UPG_ / REG_ en sus bloques; no es posible obtener todo el catálogo jugando únicamente el primer nivel. Para probar variantes sin alterar niveles originales, abrir la partida de Sophia con #debug-pickups:
  - 1 Mushroom; 2 Fire Flower; 3 Star; 4 OneUp; 5 Poison Mushroom.
  - 6 Hover; 7 Wall Climb; 8 Ceiling Climb; 9 Crusher; 0 Hyper.
  - - Missile; = Homing Missile; [ Missile Ammo; ] Homing Missile Ammo.
  - Los objetos aparecen delante de Sophia; recogerlos normalmente para probar la lógica de aplicación.
- Pendiente de prueba manual: revisar el giro desde ambas orientaciones, saltos cortos/largos, segundo toque de hover y liberación con teclado/gamepad; confirmar la barra de hover y cada pickup en navegador. La automatización no sustituye esa comparación visual.

- El salto inicial de Sophia se ha alineado con BASE_VERT_TMR: 60 ms de rebote previo antes del impulso. Durante ese intervalo el chasis sube 4 px; el impulso mantiene los valores originales (400, 82 px en suelo/techo y 130 px al saltar desde pared; bajo agua conserva 130/82 según Down).
- Sophia no recibe doble salto ni swim-jump genérico mientras está en el aire; el segundo toque solo activa hover si está desbloqueado y hay combustible.
- La barra de hover permanece oculta hasta obtener UPG_hover; su índice cero-based corresponde al frame AS3 hoverRemaining + 1. El atajo QA 6 desbloquea hover y permite comprobarla.

- engagedHover persiste después de soltar el botón: las ruedas quedan detenidas en hover, conservan el offset de base y no vuelven al ciclo de rodadura hasta aterrizar/desactivar. La primera activación usa hoverTrans 60 ms; apuntar arriba no acerca las ruedas si engagedHover está activo. Se respeta la restricción de reactivación en paredes/techo.

- Se añadieron regresiones de impacto: bala normal rompe ladrillo vacío y desaparece; Triple Missile rompe el ladrillo y sigue atravesándolo; la prueba de ItemBlock comprueba que se active el upgrade contenido.


### Follow-up: direction-change cancellation and focus-loss recovery

- Rechecking `Sophia.sophiaPressUpBtn()` shows it explicitly stops `BASE_TURN_TMR` when up-aim starts. The web port now cancels an in-flight horizontal turn timer at that same transition, preventing a stale turn frame from appearing after the aim pose returns to horizontal.
- The keyboard focus-loss path now clears both pressed keys and the previous input snapshot. Sophia also treats a non-held jump button as released even if the browser lost the corresponding keyup event; this stops hover and allows a fresh second press after focus returns.
- Regression coverage includes turn cancellation during up-aim and hover release/re-engagement after focus loss.
- Latest code changes require a fresh complete CI run and browser comparison. The visual placement of the turn frames and wheel/base registration remains an explicit manual acceptance item; no 1:1 claim is made before that check.

- A follow-up trace of `Sophia.checkState()` corrected the airborne interpretation: on the descending floor jump, `moveWheelsUp()` sets `BASE_VERT_OFS_FALL = 2` and returns both wheels to their default Y. The renderer now applies +2px only in that descending floor state, not during ascent or on walls/ceiling. The separate 60ms landing bounce remains +4px.

- Ported the landing-specific `BASE_VERT_TMR` bounce: `Sophia.landOnGround()` sets the base to `BASE_JUMP_BOUNCE_Y` (+4px relative to the default base) for 60ms, then returns to the ordinary surface bounce cycle. This is distinct from the periodic +2px walking bounce and the +2px airborne hover offset. Added physics and render-pose regressions.

- Landing now mirrors `Sophia.landOnGround()` in the same simulation step: immediately deactivates hover/engagedHover, clears jump-rise targets, marks the jump cycle released, and starts the 60ms +4px chassis bounce. A held button still cannot trigger hover again without a new press edge.

- Correction note: the first frame-registration hypothesis treated the falling +2px as extraneous. Re-reading the original `checkState()/moveWheelsUp()` showed that it is intentional on descent from a floor jump. The port now matches the original condition and has a test for both descending (+2px) and rising (0px) states.

### Pickup QA controls

Open the game with `#debug-pickups` in the URL hash. While playing as Sophia:

- `1`–`0`: Mushroom, Fire Flower, Star, 1-Up, Poison Mushroom, Hover, Wall Climb, Ceiling Climb, Crusher, Hyper
- `-` / `=`: Missile / Homing Missile unlocks
- `[` / `]`: Missile / Homing Missile ammunition
- `F1`–`F7`: Coin, Hammer, Wing, Clock, Atom, Hudson Bee, Exploding Rabbit

This injector is a QA-only tool; it does not add pickups to campaign levels or alter original level data.


### Corrección de colisión de proyectiles con ItemBlocks

- El código original `Brick.confirmedHitProj()` distingue bloque con objeto y ladrillo vacío: si `item` existe llama `bounce()`; de lo contrario llama `takeDamage(proj.damageAmt)`. `Brick.bounce()` no llama `addObj()` para Mushroom/upgrade ItemBlocks, por lo que dispararles no debe entregar el pickup.
- La implementación web separa ahora `hitBlockWithProjectile()` de `hitBlockFromBelow()`, que representa el golpe de cabeza del personaje y sí puede revelar/entregar el objeto.
- La salud original de ladrillo es 125; daños Sophia: normal 100, Hyper 200, Crusher 300, Triple Missile 400. Las pruebas verifican el umbral y que un ItemBlock alcanzado por bala queda usado sin crear pickup.


### Aclaración final: impacto de Triple Missile

- El comportamiento anterior que mantenía Triple Missile atravesando un Brick se corrigió tras seguir `Brick.confirmedHitProj()` hasta `Projectile.confirmedHit()` y contrastarlo con `SophiaBullet.hitGround()`. El misil de 400 de daño rompe/deshabilita el ladrillo; al pasar a estado disabled, el original genera la explosión y termina el proyectil.
- Homing Missile sí elimina explícitamente `HT_BRICK`; no debe colisionar con ladrillos. Los proyectiles normales/Hyper/Crusher se consumen en el primer impacto. Un ItemBlock alcanzado por proyectil rebota y se deshabilita, pero no libera su objeto contenido.


### Colisión con terreno para todos los proyectiles Sophia

- `SophiaBullet.hitGround()` aplica explosión y destrucción si el objeto no es un Brick activo. Homing Missile solo quita `HT_BRICK`, no `HT_GROUND_NON_BRICK`; por tanto no atraviesa suelo normal ni bloques deshabilitados.
- Triple Missile también colisiona con suelo normal; en Brick activo aplica 400 de daño y termina al romperlo/deshabilitarlo. Se añadieron pruebas para ambos casos y para Homing Missile ignorando únicamente Brick activo.
- CI run 47246009525: 262 tests aprobados, TypeScript y build de producción aprobados.


### Sincronización de los frames de giro

- `BASE_TURN_TMR` tiene dos ciclos de 60 ms. Si el giro empieza mientras la base está en `diag`, el original deja avanzar el temporizador mientras el clip está detenido y, al volver a horizontal, busca el frame `turnStart + currentCount`.
- La implementación web ahora descuenta el `dt` de inicio y prueba la secuencia `diag → turnStart → turn-2 → horz` con pasos deterministas de 50 ms. CI: 263 tests aprobados.


### Hover desde paredes/techo y persistencia de upgrades generados

- La activación de hover desde orientación no horizontal ahora reproduce `checkDropFromWall(true)`: se valida que la HRect horizontal que se usará al desprenderse no choque con terreno visible. Si está libre, `detachSophiaFromSurface({ onGround: false })` deja a Sophia en el aire y con orientación de suelo.
- Las mejoras modernas generadas por ItemBlocks se registran en `sophiaViewedUpgrades` antes de recogerlas y se mantienen al pasar de área/nivel. Esto evita que bloques consecutivos generen repetidamente el mismo upgrade pendiente.
- El daño contra ladrillos para Normal/Hyper/Crusher se toma del valor de daño del proyectil (100/200/300), no de su kind común `sophia_bullet`.
- CI 47247471965: 268 tests aprobados; TypeScript y build aprobados.

## Revisión de observaciones del 4 de diciembre

- Fire Flower: se separó la paleta del vehículo Sophia de la paleta que reciben los proyectiles. El vehículo conserva la paleta base mientras no esté activa la estrella; la paleta de `SophiaBullet` sigue recibiendo el estado de mejora. Commit `2ef3980`; CI aprobada.
- Salto desde pared: si Sophia abandona una pared vertical y choca lateralmente con un bloque en la pared opuesta, el contacto ahora intenta adherirla a esa superficie usando la misma compuerta de mejora y la geometría del bloque. Esto evita que el impulso normal quede bloqueado mientras el estado de salto conserva un objetivo inalcanzable. Commit `9fb4c1d`; CI aprobada.
- Pendiente de validación contra SWF/juego original: cadencia y selección exacta de paleta Fire Flower en proyectiles; contacto/readhesión durante saltos desde techo; animaciones y movimiento en reversa al apuntar; orientación/frames y transparencia de misiles teledirigidos; recarga de munición en campaña; secuencia completa de bandera/castillo para Sophia.
- Las CI prueban regresiones automatizadas, TypeScript y build. No se afirma paridad visual o funcional completa hasta contrastar los casos pendientes en el juego original y navegador.

## Contraste adicional con AS3 original (4 de diciembre)

- `Sophia.classicGetFireFlowerUpgrades` solo concede Crusher, Wall Climb, Ceiling Climb y el arma configurada. No concede una paleta permanente a Sophia. `IND_CI_SophiaHoverBar` es un clip de la familia de Sophia, por lo que heredaba erróneamente la paleta Fire Flower global; ahora el vehículo y el visualizador usan paleta base.
- `Sophia.DEFAULT_PROPS_DCT` contiene `StatFxFlash(null, DEL_FAST, 400)` y `SophiaBullet` copia esas propiedades al construirse. Se reprodujo el destello temporal de 400 ms, con intervalo de 30 fps, exclusivamente en los proyectiles Sophia. La secuencia del original se identifica como `FLASH_GENERAL`, no como la paleta de estrella; no se debe dejar el proyectil recoloreado permanentemente por Fire Flower.
- `SophiaBullet.setDir()` fuerza `scaleX = 1` para homing missiles: la orientación la expresa `rotation`, no un espejo horizontal. El renderizador ya respeta esa condición.
- Corrección tras releer el ciclo completo: `FlagPole.rcvFlag()` se ejecuta al asociar la bandera durante la creación del nivel; establece su posición inicial en la parte superior del mástil. `touchPlayer()` no la recoloca al tocarla. `Character.slideDownFlagPole()` mueve al personaje a 220 px/s y `FlagPole.updateStats()` mueve la bandera por separado a la misma velocidad; cuando la bandera llega a `flagStopLoc`, llama a `stopFlagPoleSlide()`. El port ahora conserva la posición inicial de la bandera, mueve ambos objetos independientemente, mantiene a Sophia sobre el suelo si llega antes y preserva `onGround` durante el retraso. Esta descripción sustituye la interpretación anterior de anclar la bandera al jugador al tocar el mástil.
- El contacto lateral durante un salto desde pared vertical ahora intenta adherir a Sophia a la pared opuesta con la geometría del bloque impactado, en vez de dejar activo un objetivo de salto que ya no puede alcanzarse.
- Commits de implementación: `d363eb1` (paleta/Homing), `daaf0f6` (destello temporal de proyectiles), `ccb86a8` (anclaje de bandera). CI aprobada para los dos primeros; la ejecución de CI del tercero está pendiente de confirmación.

- Las transiciones de pared ahora bloquean movimiento, cambio de orientación y actualización del apuntado mientras se reproduce `ST_WALL_TRANS`, igual que los retornos tempranos de `Sophia.movePlayer()` y los manejadores de botones en AS3.
- Un salto desde techo que golpea un bloque deja de conservar `jumpRise` con velocidad vertical cero: el contacto termina el segmento de salto y devuelve a Sophia a la pose de suelo para permitir la comprobación inmediata de una nueva superficie. Los impactos laterales durante el salto pueden iniciar la transición original de 8 frames hacia la pared del bloque.

### Ajustes adicionales de movimiento, salto y armas (4 de diciembre)

- `Sophia.movePlayer()` y sus manejadores de dirección ignoran los cambios de movimiento/orientación mientras `cState == ST_WALL_TRANS`. El port ahora congela velocidad, facing y apuntado durante ese clip; se añadió una regresión de movimiento/aim.
- `Sophia.jump()` al saltar desde pared establece el impulso normal horizontal y el objetivo de 130px, pero conserva la velocidad tangencial `vy` existente. El port ya no la pone a cero. Los segmentos `jumpRise` conservan la trayectoria de velocidad fija del original; no se debe añadir gravedad durante ellos.
- Al cambiar de dirección mientras la base vuelve desde apuntar arriba, el original ya ha regresado al label `diag` al soltar el botón. `turnStart` y `turn-2` pueden reproducirse mientras el desplazamiento de la base sigue regresando; el renderizador ya no espera a que `sophiaAimUpProgress` llegue a cero.
- En un salto desde techo, una colisión lateral puede iniciar la transición de ocho frames hacia la pared del bloque. Una colisión inferior que aterriza sobre un bloque cancela `jumpRise` y devuelve la geometría a suelo, permitiendo que `checkWallsForClimb` evalúe la siguiente superficie.
- `Sophia.pressLftBtn()`/`pressRhtBtn()` conservan el botón tangencial aunque `sophiaUpBtn` esté activo; `movePlayer()` sigue aplicando ese movimiento sin cambiar el facing. Por fidelidad, desplazarse en sentido contrario mientras se apunta arriba no se elimina: está presente en el AS3 original. Lo que sí se corrige es el desplazamiento indebido durante `ST_WALL_TRANS`.
- Las reservas de munición se recargan al recoger `REG_missileAmmo` (+6) y `REG_homingMissileAmmo` (+2). Los drops de enemigo tienen probabilidad original del 25% y en modo clásico requieren el arma correspondiente desbloqueada. Se añadió una prueba de recogida real para ambas reservas.
- El hit-test del mástil usa el HRect real del personaje contra el trigger de 12px; ya no depende de que el punto de registro de Sophia llegue a una distancia fija.
- CI 47345872970 para `e61772e`: tests, TypeScript y build aprobados. El ajuste final del ancho del trigger de mástil está en `ca8ff5b` y requiere su propia ejecución de CI.

- Relectura de `Sophia.activateAttachToWall()`: al saltar de una pared a otra llama a `wallTransStart(..., inverted=true)`, coloca el vehículo en `ground.bottom - 8px`, conserva la velocidad tangencial y cambia el lado de escala. `attachSophiaToSurfaceImmediately()` ahora reproduce esa geometría; no basta con cambiar la orientación y el X.
- La re-adherencia tras salto comprueba también que el espacio entre la pared anterior y el bloque objetivo esté libre, como el `getGroundAt()` adyacente del original.
- CI 47346958220 para `f0df584`: 8 archivos de pruebas, 275 tests aprobados, TypeScript y build aprobados.

- Nueva comparación de `SophiaBullet.setDir()`: Normal/Hyper/Crusher comparten la orientación del cañón; Triple conserva la orientación inicial y sus proyectiles laterales aceleran hacia el eje principal sin rotar durante el vuelo; Homing usa `scaleX=1` y rota hacia el objetivo. El port conserva estas reglas.
- `drawProjectile()` no dibuja un rectángulo de debug para misiles (su fallback es circular). Si la caja visual sigue apareciendo tras el cambio de `scaleX` del Homing Missile, queda pendiente inspeccionar el alpha/mask del clip `SophiaBullet` extraído; no se declara resuelto sin la prueba visual.

- Corrección final del Homing Missile: `SophiaBullet.setDir()` fija `scaleX=1`; `updateStats()` solo actualiza `rotation` hacia el objetivo. El port ya no cambia `facing` según el signo de `vx`, que era lo que espejaba el sprite incorrectamente. Una regresión mueve el objetivo detrás del misil y verifica que la rotación llega a 180° sin invertir `facing`.
- CI 47347891324 para `79ea935`: 8 archivos de pruebas, 276 tests aprobados, TypeScript y build aprobados.

- Auditoría de seguimiento: aunque `SophiaBullet.setDir()` fijaba `scaleX=1`, `updateProjectiles()` volvía a modificar `facing` según `vx`. Se eliminó esa sobrescritura; ahora Homing solo cambia `rotationDeg`. Prueba de regresión: objetivo detrás, rotación 180°, `facing` permanece 1.
- CI 47347891324 para `79ea935`: 8 archivos, 276 tests aprobados; TypeScript y build aprobados.
- La caja visual no se dibuja desde `drawProjectile()` ni desde el fallback; si sigue presente en navegador, queda pendiente inspeccionar el alpha/mask de la imagen extraída de `SophiaBullet` con una captura del juego.


### Animación de la bandera del mástil

- `Scenery` original asigna `ANIM_SLOWEST_TMR` a `flag` y alterna `flag → flagEnd` cada 130 ms en `animate()`. El renderizador ya no deja el frame `flag` estático: usa ambos labels con esa cadencia. Regresión determinista añadida.


### Geometría real del mástil (SWF + FlagPole.as)

- El símbolo exportado `FlagPole` tiene bounds locales X=[-6,6], Y=[-300,0], confirmados desde el SWF 3.1.21. `FlagPole.initiate()` fija `ny = GLOB_STG_BOT - TILE_SIZE*3`; por tanto, en el escenario de 480px su hitbox va de Y=84 a Y=384, no hasta 480.
- `flagStopLoc = hBot - TILE_SIZE*1.25` da Y=344. La implementación anterior detenía la bandera en Y=440 (96px demasiado abajo), causando el hundimiento reportado.
- El port ahora usa el bottom real del mástil para el stop y el hitbox; además, `flagPole` y `flagPoleTop` vuelven a dibujarse como clips `Scenery` originales. El clip `FlagPole` es el objetivo de colisión, no el sustituto visual de las piezas de escenario.


### Fidelidad del impulso de salto en paredes

- Revisión directa de `Sophia.movePlayer()` confirma que la entrada tangencial sigue acelerando `vy` durante `jumpRise`; el salto solo mantiene el impulso normal en `vx` hasta completar el segmento horizontal. Se eliminó una supresión añadida en el port que congelaba el movimiento vertical durante ese segmento y se añadió regresión de aceleración tangencial.


### Máscara invisible de los proyectiles Sophia

- El SWF exporta `SkinMask` como subclip del símbolo `SophiaBullet`. `CustomMovieClip.as` asigna ese objeto como `DisplayObject.mask` del sibling anterior; Flash no lo dibuja como contenido. El renderer web estaba dibujándolo como un cuadrado al rotar misiles. Ahora `SkinMask` se excluye globalmente del renderizado, como exige la semántica de máscaras de Flash, con regresión para `SophiaBullet`.

- La misma revisión del SWF confirmó que `HRect` es geometría de colisión (CustomMovieClip.as lo convierte en `HitRectangle` y no lo rasteriza). También se excluye del dibujo; ambos subclips (`SkinMask` y `HRect`) quedan fuera de la escena visible.


### Remapeo lateral de controles Sophia

- Comparación de `pressLftBtn()`/`pressRhtBtn()` en `Sophia.as` detectó que el port tenía invertido el remapeo interno `sophiaUpBtn/sophiaDwnBtn` al pulsar izquierda/derecha sobre paredes laterales. Se corrigieron ambas orientaciones y se añadieron pruebas para los cuatro casos.


### Ajuste de transición de giro durante el retorno desde apuntado

- `Sophia.pressLftBtn()`/`pressRhtBtn()` inician `BASE_TURN_TMR`, pero cuando el label actual de `SophiaBase` no es `horz`, `turn-2` o `turnStart`, asignan `stopAnim = true`. En particular, durante `diag` la animación del chasis queda detenida mientras `MOVE_PARTS_TMR` devuelve base/ruedas a su posición horizontal.
- El render web estaba dibujando `turnStart`/`turn-2` encima de `diag`, aunque el clip original permanece detenido. Ahora la transición de giro solo se representa cuando el progreso de apuntado ya volvió a cero. Prueba ajustada para cubrir ambos fotogramas horizontales y asegurar que `diag` no se sustituye durante el retorno.


### Progresión de ItemBlocks Sophia

- Se añadieron regresiones de la secuencia natural: primer `Mushroom` y, después de elevar el power tier, `UPG_hover`/`UPG_crusher` en modo moderno o `Fire Flower` en modo Classic Upgrades. El inyector `#debug-pickups` sigue disponible para verificar individualmente el resto de pickups sin alterar el contenido de campaña.
