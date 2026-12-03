# Auditoría de paridad de Sophia — 3 de diciembre de 2026

## Alcance y método

Auditoría estática del port TypeScript en `1d07ecf` contra el código AS3 de referencia `64066d6073a797e4473295d7e6561ad727f3f20c`. Se inspeccionaron `Sophia.as`, `Character.as`, `SophiaBullet.as`, `PickupInfo.as`, `HitTester.as`, `Ground.as`, `Platform.as`, `Level.as`, `src/engine/sophia.ts`, `physics.ts`, `combat.ts`, `enemies.ts`, `renderer.ts`, `camera.ts`, tipos y pruebas.

Esta auditoría no sustituye la ejecución visual del juego ni la comparación frame a frame con el SWF. Las conclusiones se clasifican como comportamiento verificado en código, diferencia confirmada o validación pendiente.

## Resultado ejecutivo

La base de geometría, orientación, hitboxes, probes y transiciones de superficie está razonablemente bien trasladada y cuenta con cobertura unitaria considerable. **No obstante, la implementación actual no es todavía un port funcional 1:1 completo.** Se han confirmado diferencias importantes en saltos desde superficies adheridas, armas secundarias y adquisición de mejoras.

CI del commit auditado `1d07ecf` hereda el resultado verde del commit funcional anterior `6b82512`: 156 pruebas aprobadas, TypeScript y build satisfactorios. La CI valida el código y sus pruebas, no la equivalencia con el SWF.

## Hallazgos confirmados

### P1 — El salto de Sophia sigue usando la física genérica

**Referencia AS3:** `Sophia.jump()` define el eje y sentido del impulso según `rotation` y `vertical`. Usa `JUMP_PWR = 400`, altura `JUMP_HEIGHT_VERT = 82` y `JUMP_HEIGHT_HORZ = 130`. En paredes, el impulso es perpendicular a la pared; en techo, es hacia abajo. El estado conserva la orientación durante el tramo de salto y se desprende al alcanzar `jumpEnd`.

**Port TS:** el bloque `Execute Jump` de `physics.ts` asigna `p.vy = -jumpSpeed` para Sophia igual que para personajes genéricos. No asigna impulso horizontal al saltar desde una pared ni impulso hacia abajo al saltar desde el techo. Además, la física de techo adherido anula `vy`, y el evaluador de superficie no reproduce el ciclo completo `ST_CLIMB_JUMP` / `jumpEnd` / `detachFromWall()`.

**Impacto:** salto desde paredes y techo no equivalente al original; salto desde suelo tampoco usa el mismo estado de altura objetivo de Sophia.

**Prueba ausente:** no hay prueba de integración que ejecute saltos desde suelo, ambas paredes y techo hasta completar el desprendimiento.

### P1 — Armas secundarias de Sophia son aproximaciones genéricas

**Referencia AS3:** `SophiaBullet.setDir()` calcula origen y velocidad según orientación y escala local. `launchMissiles()` crea tres misiles (top, mid, bottom); los exteriores curvan su trayectoria mediante aceleración y fricción. Los misiles teledirigidos seleccionan el enemigo elegible más cercano en pantalla, aceleran hacia él, verifican/cambian objetivo y pasan por estados activo/inactivo con expiración y explosión.

**Port TS:** `fireSubWeapon()` trata `sophia_missile` y `homing_missile` como un único proyectil horizontal. La actualización de `homing_missile` elige el primer enemigo activo del array y aplica una dirección interpolada fija; no reproduce selección por distancia/visibilidad, aceleración acumulada, reactivación ni expiración/explosión del original. Tampoco lanza el trío con sus tres posiciones y trayectorias.

**Impacto:** el arma secundaria de Sophia no reproduce los comportamientos de triple misil ni homing missile del original.

### P1 — La mejora Crusher no tiene una ruta de adquisición completa

**Referencia AS3:** `PickupInfo.SOPHIA_CRUSHER` corresponde a `UPG_crusher`; `SophiaBullet.setShotType()` prioriza Crusher sobre Hyper y Normal.

**Port TS:** el disparo principal comprueba `p.upgrades.includes('crusher')`, pero `applyPickupToHero()` no contiene una rama para `UPG_crusher`. La ruta inspeccionada no añade la clave interna `crusher` al recoger esa mejora.

**Impacto:** la mejora Crusher no puede activarse por su pickup dedicado aunque el proyectil principal tenga una comprobación para ella.

### P2 — Cobertura de pruebas centrada en helpers, no en secuencias completas

Hay pruebas detalladas para transformaciones de hitbox, probes, condiciones de transición, offsets, cámara y soporte de plataformas. Sin embargo, faltan secuencias de integración que cubran el ciclo completo de salto/desprendimiento, armas de Sophia y adquisición/uso de Crusher. Los tests unitarios de decisiones no demuestran por sí solos la equivalencia del runtime.

## Partes con buena correspondencia observada

- **HRect principal:** bounds locales `[-19, -31, 19, 0]` y rotaciones de 0°, +90°, 180° y −90° coherentes con el manifiesto SWF y `Sophia.getSophiaOrientedHitbox()`.
- **Vine hitbox:** bounds locales independientes `[-15.5, -38, 15.5, 0]`.
- **Consultas de grilla:** `Level.getCurrentGrid()` usa `getNearestGrid(..., -1)`, equivalente a redondear hacia el grid inferior; `getGroundAt()` consulta coordenadas exactas. El port conserva esa distinción en los probes documentados.
- **Transiciones de pared:** los planes reproducen offsets de 24/8 px, velocidades de 185, rangos de 8/9 frames y el temporizador base de 25 ms. Se corrigió el catch-up de ticks tardíos.
- **Cañón principal:** los offsets de salida observados en `SophiaBullet.setDir()` (12/25 px en disparo horizontal y 8/50 px en disparo hacia arriba, con ejes intercambiados en paredes) corresponden a la transformación de `getSophiaCannonAim()`; velocidad fuente 450.
- **Dirección visual:** el cambio `6b82512` mantiene `sophiaScaleX` sincronizada con la dirección local de movimiento, independiente de `revScaleX`.

Estas correspondencias no certifican todavía animación, colisión de proyectiles ni timing visual idénticos.

## Validación pendiente / límites

- Comparación visual en navegador con el SWF para las cuatro orientaciones, transiciones, saltos, disparos y cámara.
- Secuencias con plataformas móviles en cada tipo y con transferencias desde sus bordes.
- Daño durante salto, escalada y transición, muerte y respawn conservando/restaurando el estado de Sophia.
- Sincronía entre frames de animación del símbolo SWF y ticks físicos, más allá del temporizador de transferencia.
- Confirmar el comportamiento de las variantes de armas configurables y los recursos de munición de Sophia.

## Orden de corrección recomendado

1. Portar el salto orientado y su desprendimiento, con pruebas de integración para suelo, techo y ambas paredes.
2. Completar las rutas de pickups de Sophia y el arma Crusher.
3. Portar el triple misil y homing missile como comportamientos propios, incluyendo selección/retarget y colisiones/expiración.
4. Añadir pruebas de secuencia completa y después realizar la comparación visual del usuario en navegador.
5. Continuar la auditoría del ciclo de daño, cámara, plataformas y sincronía de animación.

## Criterio de aceptación para declarar paridad

No declarar Sophia 1:1 hasta que cada orientación y transición relevante tenga: (a) comparación con el comportamiento AS3, (b) prueba de integración de la secuencia completa, (c) CI verde y (d) validación visual en el navegador contra el original.

## Actualización de correcciones — commit fd3e962 (3 de diciembre, 16:38 UTC)

Los tres hallazgos P1 anteriores ya tienen una primera corrección en runtime:

- **Salto orientado:** `physics.ts` ahora aplica el impulso de Sophia por orientación: suelo hacia arriba, techo hacia abajo y paredes perpendicularmente. Conserva la velocidad tangencial al iniciar el salto de pared, aplica los tramos fuente de 82/130 px y ejecuta el desprendimiento con el reajuste de registro original. La evaluación de escalada se suspende durante el tramo de salto. Tres pruebas de integración cubren suelo, pared izquierda y techo; el caso de pared comprueba además que la velocidad tangencial no se anula. El lado derecho comparte la misma rama simétrica, pero todavía necesita una prueba dedicada.
- **Crusher y selección de armas:** se añadieron las correspondencias para `UPG_crusher`, `UPG_hyper`, `UPG_missile` y `UPG_homingMissile`, además de los pickups de munición de ambos misiles. La mejora Crusher ya puede llegar al estado interno que usa el cañón.
- **Misiles secundarios:** el triple misil genera tres proyectiles con componente lateral, aceleración y fricción; el homing selecciona el enemigo visible elegible más cercano, acelera, vuelve a buscar objetivo y expira con explosión tras dos segundos sin objetivo. Se respetan los límites de proyectiles simultáneos del original y se usa el origen de disparo orientado de `getSophiaCannonAim()`.

**CI del commit `fd3e962ddd8a83fcb28f7118518739e1145fd20c`:** 164 pruebas aprobadas (6 archivos), `tsc --noEmit` y `vite build` correctos; Actions run `47152846971`, job `verify`, success.

### Diferencias que siguen abiertas

- No se ha comparado visualmente el salto ni las animaciones/frames de los misiles contra el SWF.
- La prueba de salto aún no cubre la pared derecha ni el salto desde una plataforma móvil.
- La simulación del homing ya retargetea, pero su rotación visual, prioridades de objetivo, colisiones exactas y ciclo de explosión requieren comparación con `SophiaBullet.as` y `SophiaExplosion.as`.
- La colisión del triple misil con ladrillos/superficies y la temporización de su animación aún no están certificadas como idénticas.
- El enfriamiento genérico del botón secundario y la interfaz de selección/munición deben contrastarse con `pressSpcBtn()`, `curSubWeapon` y los HUD originales.

La corrección reduce las diferencias conocidas, pero no cambia el criterio: no declarar paridad 1:1 hasta completar las pruebas restantes y la validación visual.


## Actualización de auditoría — trayectoria y ciclo de vida de misiles (3 de diciembre, 17:35 UTC)

Se comparó directamente `SophiaBullet.setDir()`, `updateStats()`, `getEnemyToTrack()` y `deactivateMissile()` de `src/com/smbc/projectiles/SophiaBullet.as` con `fireSubWeapon()` y `updateProjectiles()` del port.

- **Triple misil — velocidad inicial:** el original inicia el componente de velocidad hacia delante en cero y los misiles superior/inferior reciben únicamente el componente lateral de ±120 px/s. Después acelera el eje de avance a 700 px/s², limita a 425 px/s y aplica fricción 0.6 al componente lateral. El port inicializaba el avance directamente a 450 px/s. Corregido en `c1020c2`; ahora la aceleración empieza desde cero y la prueba comprueba la condición inicial.
- **Homing — vida activa:** el original no expira por una vida máxima genérica mientras conserva un objetivo. Si pierde el objetivo, pasa a inactivo y espera 2000 ms; si encuentra otro antes, se reactiva. Si no, explota y se destruye. El port aplicaba además un límite genérico de 12 s, que podía destruir un misil activo. Corregido excluyendo `homing_missile` del límite genérico y conservando su temporizador de inactividad de 2 s.
- Prueba de regresión específica para la vida activa del homing. CI del commit `425f6bd`: **172 pruebas aprobadas** en 6 archivos, `tsc --noEmit` y `vite build` correctos; Actions run `47164094521`, job `verify`, success.

### Diferencias confirmadas que siguen abiertas

- **Selección de arma clásica:** `Sophia.as` obtiene `classicWeapon` de `GameSettings.sophiaWeapon` (Triple Missile o Homing Missile). El port aún no tiene esa propiedad en `GameSettingsState` ni en `DEFAULT_SETTINGS`; la ruta clásica de Fire Flower selecciona directamente `sophia_missile`. Falta modelar la preferencia y conectarla a opciones/estado persistente.
- **Salto:** falta prueba dedicada de pared derecha, salto desde plataforma y las combinaciones con agua/hover; comparar toda la secuencia `ST_CLIMB_JUMP`, límite `jumpEnd`, desprendimiento y física posterior.
- **Armas:** la trayectoria básica ya está más cerca, pero faltan comparación de frames/rotación de los sprites, offsets en las cuatro orientaciones, hitboxes, colisiones con bricks/plataformas/enemigos, explosiones y selección/retarget del homing durante cambios de visibilidad.
- **Estado y progresión:** comprobar qué munición/mejoras de Sophia se conservan al cambiar de nivel, morir y continuar; el constructor ya admite `carryPlayer`, pero la ruta de respawn no lo pasa y el carry actual entre niveles no incluye los dos depósitos dedicados de munición. No cambiar la política de muerte sin cotejarla con el original.
- **Paridad visual:** cámara, offsets de scroll, piezas de Sophia (base/ruedas), frames y temporizadores siguen necesitando comparación lado a lado con el SWF.

La CI verde confirma las regresiones cubiertas, no la equivalencia total con el SWF.


## Actualización — preferencia de arma clásica de Sophia (3 de diciembre)

Se cerró la diferencia de `GameSettings.sophiaWeapon` tras cotejar `Sophia.classicGetFireFlowerUpgrades()`, `classicWeapon` y la rama `FIRE_FLOWER` de `hitPickup()` en AS3:

- La preferencia admite `triple_missile` y `homing_missile`; el valor predeterminado reproduce `SophiaWeapon.TripleMissile`.
- En modo de mejoras clásicas, la Flor de Fuego desbloquea el misil configurado junto con Crusher y las mejoras de escalada. La selección activa solo cambia si no había arma secundaria o si ya estaba seleccionada esa misma arma; así no se sobrescribe una selección distinta.
- Una Flor de Fuego repetida añade el doble del valor de un pickup de munición: 12 misiles triples o 4 teledirigidos, con topes de 60 y 20 respectivamente.
- La preferencia se incorpora a `GameSettingsState`, `DEFAULT_SETTINGS` y al menú General. El guardado existente de `App.tsx` la persiste junto al resto de opciones.
- Se añadieron pruebas para la selección Homing, la reposición de munición y el tope del Triple Missile.

**Commit funcional:** `8ae6dcdf119ec2eadb4c4154bfe8f5f994496822`. **CI:** run `47183378229`, job `verify`, success; 174 pruebas aprobadas, `tsc --noEmit` y `vite build` correctos.

Esta corrección cubre la preferencia clásica de Fire Flower; no certifica todavía toda la selección/rotación de armas ni la paridad visual de Sophia.


## Verificación adicional — salto desde plataformas y agua (3 de diciembre)

Se contrastó `Sophia.jump()` con el bloque de salto de `physics.ts`:

- En el original, el salto elimina los vínculos `attachedToPlatform` y `onPlatform`; el port limpia `standingPlatformId` y sus coordenadas de carry al iniciar el salto.
- En agua, el original usa el tramo de 130 px al saltar hacia arriba salvo que esté pulsado abajo; con abajo usa 82 px. El port calcula el objetivo con la entrada direccional remapeada y mantiene la potencia de impulso de 400.
- Se añadieron tres pruebas de integración para el salto desde estado de plataforma, el salto de 130 px en agua y el salto de 82 px en agua con abajo pulsado.

No se modificó runtime porque estas rutas ya coincidían con las condiciones del original; se cerró la falta de cobertura de regresión. El salto desde plataformas móviles con movimiento/carry real y la combinación de agua con otras orientaciones aún requieren pruebas y comparación visual.

**Commit de pruebas:** `eb66ecda92f68e30c8493d72dc172e501bf8001e`. **CI:** run `47183691325`, job `verify`, success; 177 pruebas aprobadas, `tsc --noEmit` y `vite build` correctos.


## Corrección — vida de homing missile fuera de pantalla (3 de diciembre)

La revisión de `SophiaBullet.setShotType()` y `deactivateMissile()` confirmó que un homing missile activo se crea con `destroyOffScreen = false` y `updateOffScreen = true`. Al perder su objetivo, `deactivateMissile()` cambia el estado: activa la destrucción fuera de pantalla y detiene la actualización.

- El port aplicaba el límite genérico de coordenadas a todos los proyectiles, eliminando también un homing missile activo que todavía conservaba un objetivo visible.
- Se ajustó el descarte por límites para conservar el homing mientras `targetEnemyId` siga asignado. Cuando pierde el objetivo, la referencia se limpia y vuelve a aplicarse el descarte fuera de pantalla, manteniendo el ciclo de inactividad/explosión.
- La prueba coloca el misil fuera del viewport, pero dentro de los límites físicos del escenario, con un objetivo visible válido. Así aísla la regla de `destroyOffScreen` sin confundirla con los sólidos invisibles fuera del mapa.

**Commits:** corrección `361c053f6f2fbf9a2b5df6372b4a222a57ffcef1`; fixture de regresión `8f44da42c7247f1a8dd2350319fd4ba0689e9989`. **CI:** run `47184155764`, job `verify`, success; 178 pruebas aprobadas, `tsc --noEmit` y `vite build` correctos.


## Correcciones — adquisición y colisión de misiles (3 de diciembre)

Se cotejaron `Sophia.pressSpcBtn()`, `SophiaBullet.getEnemyToTrack()`, el constructor de `Projectile`, `SophiaBullet.setShotType()`, `SophiaBullet.hitGround()`, `Brick.hitProj()` y `Brick.confirmedHitProj()`:

- **Objetivos homing:** AS3 filtra `Enemy` por `stopHit` y `onScreen`, no por una etiqueta equivalente a `state === 'active'`. El original solo pone `stopHit = true` al morir el enemigo. Por eso enemigos congelados y caparazones siguen siendo candidatos; el port ahora los admite y retargetea cuando el actual deja de ser válido. Se conserva el filtro de enemigos blindados salvo con el cheat correspondiente.
- **Terreno:** `Projectile` registra `HT_BRICK` por defecto. `SophiaBullet` añade colisiones con suelo no ladrillo/plataformas solo cuando `!missile`; Homing Missile además elimina `HT_BRICK`. Por tanto ambos misiles pasan a través del suelo/plataformas; Homing atraviesa también ladrillos, mientras Triple Missile impacta bloques `Brick` y los daña sin detenerse. El port separa estas rutas y deja de hacer explotar el misil contra superficies sólidas genéricas.
- **Impacto con enemigos:** `Projectile.confirmedHit()` consume el misil tras el impacto perforante normal. `SophiaBullet.attackObjPiercing()` no crea una explosión de área; la explosión de enemigo se origina en `Enemy.die()` cuando el daño viene de `SophiaBullet`. Los enemigos blindados no seleccionables provocan la explosión no perforante del misil, salvo con `allWeaponsPierce`. El port ya no usa `triggerBombExplosion()` ni daña enemigos cercanos por radio al tocar un enemigo.
- Se añadieron regresiones para objetivos congelados/caparazones, paso por terreno, daño de ladrillos, impacto sin daño colateral y explosión contra blindados.

**CI final:** run `47186228263`, job `verify`, success; **183 pruebas**, `tsc --noEmit` y `vite build` correctos. Los commits funcionales de esta tanda incluyen `ce9909e`, `ed5e935`, `71b1107` y el ajuste de tipado `5f0ab7b`; la prueba de objetivos usa el fixture corregido en `341be2f`.


## Ajuste final — rotación e inercia del Homing Missile (3 de diciembre)

La comparación de `SophiaBullet.updateStats()` confirmó dos detalles adicionales:

- El sprite orienta su rotación con el ángulo directo hacia el centro del objetivo (`atan2(yDist, xDist)`), no con el vector de velocidad resultante. El port ahora usa el mismo bearing.
- Al perder el objetivo, `deactivateMissile()` no pone `vx`/`vy` a cero. El misil conserva la inercia durante su estado inactivo; si adquiere otro objetivo antes de los 2000 ms, se reactiva con esa velocidad residual. El port ahora conserva el movimiento y deja que el temporizador expire o que el retarget lo reactive.

Se añadieron dos pruebas: rotación hacia el objetivo independientemente del momentum y desplazamiento inercial durante la búsqueda inactiva.

**CI:** run `47186521101`, job `verify`, success; **185 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.


## Corrección — orientación del cañón independiente de reverseScaleX (3 de diciembre)

La comparación de las cuatro ramas de `SophiaBullet.setDir()` con `getSophiaCannonAim()` detectó que el port multiplicaba `sophiaScaleX` por `reverseScaleX`. El original no lo hace: el proyectil usa `sophia.sophiaScaleX` directamente; `revScaleX` solo invierte el render del cuerpo/base de Sophia.

- Se eliminó la multiplicación por el flip visual del cálculo de dirección y origen del cañón.
- Se corrigieron expectativas de disparo horizontal en techo y pared derecha, donde `reverseScaleX` está activo.
- Los offsets y direcciones ahora siguen la variable de orientación local que consume AS3 en las cuatro superficies.

**CI:** run `47186863551`, job `verify`, success; **185 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos.


## Corrección visual — animación de llama de los misiles (3 de diciembre)

`SophiaBullet.animate()` alterna `missileFlameStart` y `missile` usando `AnimationTimers.ANIM_FAST_TMR` (30 fps). Si el homing queda inactivo, `stopAnim = true` y permanece en el frame `missile`.

- El renderer ya no fija permanentemente el frame `missile`.
- Los misiles activos alternan los dos labels a 30 fps usando la edad simulada del proyectil.
- Los homing inactivos mantienen el frame estático, en línea con `deactivateMissile()`.

**CI:** run `47187184019`, job `verify`, success; **185 pruebas aprobadas**, `tsc --noEmit` y `vite build` correctos. La sincronización exacta de fase con el SWF sigue pendiente de inspección visual.


## Limpieza de propiedades de proyectil

Se retiraron las etiquetas genéricas `explosive` y `pierce_armor` de la creación de ambos misiles Sophia. El comportamiento de impacto ahora se resuelve con la lógica explícita contrastada con `Projectile.confirmedHit()` y `SophiaBullet.attackObjPiercing()`; mantener esas etiquetas heredadas podía inducir a reutilizar accidentalmente la explosión de área genérica.

**CI:** run `47187501715`, job `verify`, success; 185 pruebas, TypeScript y build correctos.


## Auditoría — ciclo original de SophiaExplosion (3 de diciembre)

Se inspeccionó directamente `src/com/smbc/graphics/SophiaExplosion.as`, junto con `SimpleAnimatedObject.as`, `AnimationTimers.as` y `SoundNames.as`. El original define tres tipos que no deben colapsarse en el efecto genérico:

- **Bullet:** inicia en `bulletExplodeStart`, termina al alcanzar `bulletExplodeEnd`, usa la posición `nx/ny` del proyectil y reproduce `SophiaBulletExplodeSnd`.
- **Enemy:** inicia en `enemyDieStart`, termina en `enemyDieEnd`, usa `hMidX/hMidY`, destruye el enemigo al crear el efecto y reproduce `SophiaKillEnemySnd`. Al destruirse la propia animación al final, ejecuta `RandomDropGenerator.checkDropItem(Sophia.CHAR_NAME_CAPS, this)`; la comprobación de drop forma parte del final de la secuencia, no del instante inicial del impacto.
- **Sophia:** inicia en `playerDieStart`, termina en `playerDieEnd`, usa `nx/ny` del jugador y reproduce `SophiaDieSnd`.

Los tres usan `AnimationTimers.ANIM_FAST_TMR` (33,33 ms, 30 fps), `stopAnim = false` y `noAnimThisCycle = true`. La eliminación depende de alcanzar la etiqueta final correspondiente; no hay una duración única compartida en el código AS3.

### Diferencia actual del port

El runtime todavía representa la explosión de misiles y la muerte de enemigos con `EffectEntity.kind === 'explosion'` y el aro/partículas de `spawnExplosion()`. No existe un tipo SophiaExplosion ni se seleccionan los tres pares de etiquetas; tampoco se reproducen los tres SFX Sophia específicos ni se difiere la comprobación de drops hasta finalizar la animación.

### Datos necesarios antes de implementar la secuencia fiel

El extractor `scripts/extract_smbc_assets.py` genera `sprites-manifest.json` y el manifiesto contiene etiquetas y frames de clips extraídos del SWF. Esos manifiestos y las imágenes extraídas no están versionados en el árbol Git; se generan en el entorno local a partir del SWF fuente. El código AS3 permite confirmar los nombres de las etiquetas, el orden de vida y el temporizador, pero no permite deducir honestamente los números de frame finales ni el contenido gráfico de cada frame.

**Siguiente implementación:** utilizar el clip `SophiaExplosion` extraído del SWF, resolver las etiquetas de inicio/final por tipo, avanzar con el temporizador de 30 fps y comprobar la etiqueta final; conectar la eliminación del enemigo y la comprobación de drops al mismo ciclo. Añadir pruebas con un manifiesto fixture que contenga las etiquetas reales antes de modificar la duración. Hasta disponer de esos datos no se sustituirá el efecto genérico por frames o duraciones inventados.


### Precisión sobre drops al morir un enemigo

La revisión adicional de `Enemy.die()` aclara que hay dos comprobaciones distintas y no deben confundirse: primero, `Enemy.die()` ejecuta la comprobación de drop general con el personaje actual antes de crear el efecto; después, `SophiaExplosion.destroy()` ejecuta otra comprobación específica con `Sophia.CHAR_NAME_CAPS` cuando termina la animación `enemyDieEnd`. Por tanto, el port debe conservar la comprobación general existente y añadir la comprobación específica de Sophia al final del clip, sin reemplazar una por otra ni duplicar accidentalmente la primera.

Además, la ruta de muerte normal de Sophia crea `SophiaExplosion(this)` y oculta el vehículo; la ruta `initiatePitDeath()` observada reproduce el sonido de muerte directamente y no crea ese clip en el fragmento inspeccionado. La implementación deberá mantener esa distinción.


## Port funcional de SophiaExplosion

El runtime ya modela las tres variantes del clip con `EffectEntity.kind = 'sophia_explosion'` y resuelve los fotogramas inicial/final desde las etiquetas del `SophiaExplosion` extraído:

- `bulletExplodeStart → bulletExplodeEnd`
- `enemyDieStart → enemyDieEnd`
- `playerDieStart → playerDieEnd`

Los índices del manifiesto son 1-based y se convierten a índices 0-based para el renderer. La secuencia avanza a 30 fps, conserva el fotograma terminal durante un tick y usa el efecto circular genérico únicamente como fallback cuando faltan el clip o las etiquetas. No se codifican duraciones ni números de frame arbitrarios.

### Rutas conectadas

- Los disparos normales de Sophia generan la variante bullet al chocar con terreno distinto de ladrillos; los ladrillos intactos se ignoran como en `SophiaBullet.hitGround()`.
- Triple missiles generan la variante bullet al expirar; los homing missiles generan la misma variante al completar sus dos segundos sin objetivo.
- El impacto de un disparo normal genera el efecto bullet. Los misiles generan el efecto bullet al chocar con enemigos blindados no perforables.
- Cuando una SophiaBullet mata a un enemigo, se genera la variante enemy en el centro de su hitbox y el enemigo se retira inmediatamente, en lugar de reproducir el lanzamiento físico genérico de muerte.
- La muerte normal de Sophia genera la variante player y oculta el sprite del vehículo. La ruta de muerte forzada (incluida la de pozo/lava del port) conserva el sonido sin inventar la animación normal.
- Se conectaron los SFX extraídos `SophiaBulletExplodeSnd`, `SophiaKillEnemySnd`, `SophiaDieSnd` y `SophiaHitEnemySnd` con fallback sintetizado.

### Límite pendiente: drops

El original conserva dos comprobaciones independientes al matar enemigos: la general de `Enemy.die()` al inicio y la comprobación adicional de Sophia desde `SophiaExplosion.destroy()` al alcanzar `enemyDieEnd`. El port actual aún no tiene una implementación equivalente completa de `RandomDropGenerator`; por eso esta entrega no finge que los drops ya estén sincronizados con el final de la animación. La siguiente tarea es portar el generador/las tablas de drops y disparar su comprobación específica al terminar el efecto enemy, evitando duplicar la comprobación general.


## Auditoría y corrección del salto de Sophia

La comparación de `Sophia.jump()`, `Sophia.setJumpRise()` y el bloque de gravedad/fricción de `Sophia.checkState()` confirmó estos valores y reglas originales:

- `JUMP_PWR = 400`, `GRAVITY = 1050`, `VY_MAX_PSV_DEF = 500`, `GRAVITY_WATER = 400` y `vyMaxPsvWater = 250` (este último se hereda de Character).
- El salto de Sophia es un segmento fijo: 82 px en suelo, 130 px al saltar hacia arriba bajo el agua si no se mantiene Down, y 82 px con Down.
- `frictionY` es fuerte tras soltar Jump (`FY_DEF = 1e-11)) y suave si se mantiene pulsado (`FY_HOLD_JMP = 0.5)); ambos multiplicadores se aplican exponencialmente con `dt` después de terminar el segmento fijo. `relJmpBtn()` cambia a fricción fuerte al soltar el botón durante el salto.
- Sophia no comparte el salto variable de Mario; el cambio de `sophiaJumpReleased` conserva además el gating original del hover.
- Bajo el agua, Sophia conserva la gravedad desactivada por `defyGrav` y limita la caída pasiva a 250; no usa la gravedad de agua genérica del resto de personajes.

### Cambios aplicados

- Corregidos los metadatos Sophia de `jumpPower: 400`, `gravity: 1050` y `maxFallSpeed: 500`.
- La fricción vertical post-salto ahora distingue salto mantenido y liberado, solo en la orientación de suelo y fuera del agua/hover.
- La bandera de salto liberado se inicializa según el estado real del botón al despegar, también cuando el salto se ejecuta desde el buffer.
- Sophia usa el límite de caída de 250 en agua y no recibe gravedad genérica en ese estado.
- Pruebas añadidas para gravedad terrestre, límite de caída en agua y diferencia de fricción entre mantener/soltar Jump.

Pendiente de validación visual: los offsets/animaciones de base y ruedas durante el salto y la transición `ST_CLIMB_JUMP`; la física numérica corregida no demuestra por sí sola la paridad visual completa.


## Auditoría de pose visual de ruedas y base

La revisión de `Sophia.as` y `SophiaWheel.as` confirmó que el vehículo modifica los transforms de sus subclips, no solo sus etiquetas:

- Posición de referencia de ruedas: `WHEEL_DEF_Y = -8`; durante `moveWheelsDown()` ambas pasan a `y = 0` (desplazamiento local +8 px).
- Al caer, cuando `vy >= 0` y la orientación es suelo, `moveWheelsUp()` restaura las ruedas a `-8` y aplica `BASE_VERT_OFS_FALL = 2` a la base horizontal.
- Base horizontal: `BASE_DEF_Y = -4`; base orientada hacia arriba: `BASE_UP_DEF_Y = -16` (diferencia local -12 px).
- Hover: alterna `hoverBigFlame` y `hoverSmallFlame` con `DEL_HOVER_FLAME = 25 ms`; la transición inicial usa `hoverTrans` y no se ha simulado como una secuencia temporal independiente en este bloque.
- Agua: la rueda delantera usa `start`; la trasera alterna `water-1` / `water-2` a 60 ms o 30 ms según velocidad. En modo clásico o una vez terminado el segmento fijo de salto, `checkState()` restablece la base a `horz` y los transforms de agua.
- La rueda trasera se coloca un fotograma detrás de la delantera en el ciclo normal; `SophiaWheel.checkFrame()` implementa ese desfase con `gotoAndStop(currentFrame - 1)`.

### Cambios aplicados

- `AssetRegistry.drawClipFrame()` admite offsets locales por subclip y los aplica una sola vez al dibujar el árbol de clips.
- Nuevo helper puro `getSophiaRenderPose()` resuelve frame de base, frames de ruedas, desfase de rueda trasera y offsets según salto, caída, hover, agua y modo clásico.
- El renderer aplica los offsets medidos y resuelve el frame numérico anterior de `SophiaBackWheel` desde las etiquetas del manifiesto, sin asumir números fijos.
- Pruebas cubren ruedas bajas durante el ascenso (incluido el tramo después de `jumpRise` mientras `vy < 0`), ruedas elevadas al caer, base mirando arriba, hover, agua y desfase de rueda trasera.

### Diferencias todavía abiertas

- La rodadura normal ya usa un acumulador de temporizador equivalente a `WHEEL_TMR`: 100/70/45 ms según velocidad tangencial (suelo/techo usan `vx`, paredes usan `vy`). En agua, la secuencia usa 60/30 ms según velocidad y respeta la rueda trasera de agua.
- No se ha portado la transición inicial `hoverTrans` ni el rebote temporizado de la base al despegar/aterrizar.
- Los offsets se basan en constantes AS3 y el transform base del clip extraído; falta una comparación visual con el SWF en el entorno del usuario.

### Aclaración de gravedad bajo el agua

Aunque `Sophia.enterWater()` asigna `GRAVITY_WATER = 400`, `Sophia.checkState()` mantiene `defyGrav = true` mientras el vehículo está bajo el agua (al comenzar el salto y cuando `classicMode || !jumpRise`). Por ello el port mantiene desactivada la aceleración gravitatoria de Sophia en agua y aplica el límite pasivo `VY_MAX_WATER = 190` / `vyMaxPsvWater = 250` según la ruta del original; la prueba actual cubre el límite pasivo de 250.


### Temporización de rodadura normal

Se completó también el ciclo normal de `SophiaWheel`: `checkStats()` selecciona 100 ms por debajo de 40 px/s, 70 ms desde 40 hasta menos de 120 px/s y 45 ms a partir de 120 px/s. El eje de velocidad es tangencial: `vx` en suelo/techo y `vy` en paredes. El port usa un acumulador independiente de `animTimer` genérico y conserva el frame al detenerse, como `stopWheelAnimation()`. En agua, el ciclo trasero usa 60 ms hasta 130 px/s y 30 ms por encima.

CI del commit de temporización: 200 pruebas aprobadas en 7 archivos, `tsc --noEmit` y `vite build` correctos (run `47194784952`).


## Auditoría del generador de drops de Sophia

Se rastreó `RandomDropGenerator.checkDropItem()`, `Enemy.die()`, `SophiaExplosion.destroy()`, `Sophia.updDrops()`, `SophiaPickup` y `Pickup.appearFromObject()`. Reglas confirmadas:

- La probabilidad base de personaje es `dropRate = 0.25`; se suma `GameSettings.itemDropRate.dropRateOffset`.
- Los offsets son: VeryLow `-0.05` (20%), Low `-0.025` (22.5%), Normal `0` (25%), High `+0.075` (32.5%) y VeryHigh `+0.15` (40%).
- Tras superar la tirada de probabilidad se hace una segunda tirada para seleccionar la entrada de `dropArr`. En modo moderno Sophia usa `[[0, REG_missileAmmo], [0.5, REG_homingMissileAmmo]]`: 50/50. En modo clásico solo cae munición del arma activa (`UPG_missile` tiene prioridad sobre `UPG_homingMissile`); sin ninguna de las dos no hay drop.
- `Enemy.die()` realiza el primer intento si `dropsItems` es true, antes de crear `SophiaExplosion`.
- `SophiaExplosion.destroy()` realiza un segundo intento con la etiqueta `enemyDieEnd`; es independiente del primero y no debe sustituirlo.
- La clase es `SophiaPickup`, clip `SophiaPickup`, con labels `missileAmmo` y `homingMissileAmmo`. Al recogerlo reproduce `SophiaGetPickupSnd`.
- `Pickup.appearFromObject()` sitúa el pickup en `source.hMidX`, `source.hMidY + height/2`, conserva la velocidad del `AnimatedObject` de origen y desactiva gravedad. Desaparece tras 4 s y destruye el objeto 3 s después; durante esos últimos 3 s usa alpha `0.65`.

### Estado del port

- La recogida ya está implementada en `applyPickupToHero()`: +6 municiones de misil o +2 de homing, respetando los topes 60/20.
- Falta la generación aleatoria, el render del clip `SophiaPickup`, el sonido de recogida, la vida/fade y las dos comprobaciones independientes. El port no debe crear drops hasta que estas rutas estén conectadas.
- Próximo bloque: añadir el setting `itemDropRate` con sus cinco offsets, una función de selección testeable con RNG inyectable, crear el pickup en la muerte inicial y marcar `dropOnComplete` solo en la secuencia enemy de Sophia para el segundo intento al finalizar el clip.
