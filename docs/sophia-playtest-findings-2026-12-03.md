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
