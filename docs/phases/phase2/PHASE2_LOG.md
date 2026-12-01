# Fase 2: registro de problemas, causas y soluciones

Registro cronologico (2D-2I) de lo que fallo durante las pruebas de la Fase 2, como se diagnostico y como se corrigio. Sirve para no repetir errores y para saber que se descarto. Cada entrada: **sintoma**, **diagnostico**, **causa**, **solucion**, **verificacion**, **archivos**. Las constantes y reglas del original citan su fuente AS3 (`src/`, archivos con saltos CR: `tr '\r' '\n'`).

Observaciones del usuario: videos y capturas propias (navegador Brave, Windows, pantalla con escala ~1.25). Mis pruebas: Chromium + Playwright sin GPU (no reproduce todo; ver "Lecciones").

---

## P1. Mario parpadea al caminar/caer/agacharse (skins 0, 1, 2, 4, 5, 8, 10, 12, 13, 15)
- **Sintoma:** Mario desaparece por frames; en el skin 6 solo se ve grande.
- **Diagnostico:** el usuario supuso "frames insuficientes". Correcto: se pedian frames que el skin no dibuja (hoja vacia en esa region).
- **Causa:** el original decide por skin, con `frameIsEmpty`, cuantos frames tiene: ciclo de caminar de 3 frames si `walk-4_2` esta vacio (si no, 4), frame de caida solo si `fallStart_2` tiene pixeles, agacharse chico solo si `crouch_1` tiene pixeles (`MarioBase.setCurrentBmdSkin`). Yo usaba siempre 4 frames / caida / agacharse.
- **Solucion:** `MarioSprite.refresh()` calcula `walkLen`, `hasFall`, `hasSmallCrouch` por skin; con `hasSmallCrouch=false` Mario chico no se agacha (`Mario.canCrouchSmall`); sin frame de caida mantiene el ultimo frame de suelo (`heldFrame`/`leftByJump`).
- **Verificacion:** `tests/mario_states.ts`; revision visual por skin.
- **Archivos:** `graphics/marioSprite.ts`, `graphics/atlas.ts` (`frameIsEmpty`), `entities/mario.ts`.

## P2. Pluma en Mario (skins 2 y 14)
- **Sintoma:** aparece una pluma/capa en Mario sin haber recogido nada.
- **Causa:** el frame tiene una 2a capa (pluma) que el original solo dibuja con la flor de fuego.
- **Solucion:** `atlas.sprite(clip, i, dropLayers)`; `MarioSprite.FEATHER_LAYER` se descarta salvo con `fire`.
- **Archivos:** `graphics/atlas.ts`, `graphics/marioSprite.ts`.

## P3. Bandera desalineada
- **Sintoma:** la bandera cuelga ~8-10 px (en pantalla) mas a la derecha de lo correcto.
- **Causa:** el original coloca la bandera en `FlagPole.rcvFlag()`: `flag.x = nx - TILE` con `nx` = centro de la celda del asta; yo la dibujaba sobre la celda.
- **Solucion:** `levelView.ts`: bandera en `x - TILE/2` respecto a la celda.

## P4. Mario no podia hacer "crouch jump"
- **Solucion:** en `entities/mario.ts` saltar agachado permitido (`want = down && (onGround || crouching)`), manteniendo la reduccion de hitbox; respeta `canCrouchSmall` (P1). Pruebas en `tests/mario_states.ts`.

## P5. Indices de skin y de tema
- **Sintoma:** skins con base 0 pero temas con base 1 (confusion al reportar).
- **Decision/solucion:** los skins se muestran y seleccionan en base 0 (como los archivos `BmdInfo_*_NNN`); los temas en base 1 como `ThemeGroup(theme, set)`. El HUD debug muestra `skin N (Juego)` y `tema NOMBRE (theme,set)`. Skin 7 = skin **invisible** (sin graficos): no es un error.

## P6. Colores incorrectos por paleta (bloques `?`, fondos azul cielo fijos, arbustos invertidos, etc.)
- **Sintoma:** bloques `?` con paleta equivocada en algunos temas; tubos, castillo y suelo-nube con celeste/verde/rojo fijos en temas oscuros; arbustos con colores invertidos o ausentes.
- **Causa:** faltaba el motor de paletas: las hojas traen los colores del tema 1/set 1 y el juego recolorea en runtime.
- **Solucion (2E):** `core/paletteSheet.ts` (formato de la hoja `BmdInfo_palette_NNN`), `core/themes.ts` + `tools/extract_themes.py` (tablas de tema por skin/juego/nivel, como `Themes.determineTheme`), `graphics/recolor.ts` (reemplazo por igualdad ARGB exacta dentro de los rectangulos de cada item, como `BitmapData.threshold("==")`). Detalle en `PHASE2.md` (2E).
- **Pendiente:** fondos `bg_*`, paletas de personaje (ver "Fase 2 cerrada").

## P7. Tiles ausentes en algunos skins (temas > 9 del skin 3; "skin 7 sin tiles")
- **Causa:** la textura `sheet2x:<hoja>` se creaba con el tamano de la hoja del primer skin; al cambiar a una hoja mayor se recortaba.
- **Solucion:** `Atlas.scaleSource` recrea la textura si cambia el tamano. (El skin 7 sin tiles en realidad es el skin invisible, P5.)

## P8. El juego va demasiado rapido
- **Sintoma:** velocidad muy superior a la del original.
- **Diagnostico:** se midio tiempo simulado vs. real con Playwright (`window.__smbc.sim`): 1.8x.
- **Causa:** Phaser con `fps.limit` entrega un `delta` inflado a `update`; la simulacion de paso fijo acumulaba de mas.
- **Solucion:** `PlayScene.update` calcula `delta` con `performance.now()`. Con el original: bucle `Level.LOOP_TMR` 1000/60, `dt` real capado a `DT_MAX=.045`, stage a 30 fps por defecto (`GameSettings.FRAME_RATE_LOCKED=30`).
- **Verificacion:** sim/real = 1.00 con frameskip ON y OFF. Con frameskip OFF y sin tope la simulacion se ralentiza a proposito (0.70x medido).
- **Opciones del usuario (mantenidas):** FPS maximo seleccionable (<=60, teclas `[` `]`), frameskip (F).

## P9. Animaciones (bloques, monedas, bandera, arbustos, caminar) demasiado rapidas
- **Diagnostico:** el original usa `CustomTimer` (Timer de Flash, tiempo real) que solo dispara en limites de frame del reproductor; a 30 fps el periodo efectivo es `ceil(retardo/33.33)*33.33` ms.
- **Retardos (`AnimationTimers`):** FAST 33.3, MIN_FAST 50, MODERATE 75, SLOW 100, VERY_SLOW 115, SLOWEST 130, SUPER_SLOWEST 280. Caminar de Mario segun |vx|: <=50 VERY_SLOW, <=100 SLOW, <=165 MODERATE, <=220 MIN_FAST, >220 FAST (skins 4 y 5: un escalon mas lento). Bloques/ladrillos/monedas/bandera: SLOWEST; arbustos: SUPER_SLOWEST.
- **Primer frame retenido:** `?`, moneda y ladrillo mantienen el frame 1 `animStartFrameDelay` ticks extra; sale de la fila turquesa ("frame delay") de la hoja de paletas: `GraphicsManager.getFrameDelay` -> `paletteSheet.frameDelay()`.
- **Solucion:** `core/animTiming.ts` (`ANIM_FRAME_MS`, `timerPeriod`, `cycleFrame`, `tickAt`), `LevelView.update(timeMs)` por ticks, `marioSprite.walkFrameTime`. `ANIM_FRAME_MS` es una constante: si se quisiera el ritmo de 60 fps basta cambiarla (decision abierta con el usuario).
- **Verificacion:** `tests/timing.ts`; el usuario confirmo que el ciclo de los `?` es correcto.

## P10. HUD cortado
- **Causa:** texto largo en una linea. **Solucion:** fuente 12 px + `wordWrap` (`useAdvancedWrap`) al ancho de la vista; en debug se muestran skin, tema, x, camara y muertes.

## P11. Bloques y ladrillos parpadean en la mayoria de skins
- **Diagnostico:** la secuencia de frames no era ciclica: incluia frames vacios o de otra animacion.
- **Causa:** `Brick/ItemBlock/Coin` animan solo `NUM_ANIM_FRAMES = 4` frames desde el inicial y recortan los vacios del final (`frameIsEmpty`); yo recorria hasta la etiqueta `end`.
- **Solucion:** `LevelView.animate` usa 4 frames recortados; arbustos y bandera conservan `<etiqueta>`..`<etiqueta>End`. Cada frame es una imagen propia que se muestra/oculta (no se cambia la textura de una imagen viva).
- **Verificacion:** secuencias regulares por skin en Chromium (`0123...`).

## P12. Barra vertical a la izquierda de Mario (1+ frames)  [corregida]
- **Sintoma:** una columna fina (colores de Mario, mas alta que su frame) aparece a la izquierda de Mario, sobre todo al frenar y girar; en cualquier tamano y skin.
- **Descartado:** relleno/borde del frame de Mario (114 frames del skin 0 sin pixeles en los bordes ni columnas sueltas); composites de capas (ninguno en Mario); intercambio de textura de la imagen viva (P11, el cambio de tecnica no la arreglo). No se reproducia en Chromium sin GPU (~2000 capturas).
- **Causa:** la camara (`cameraX = x - 256`) y Mario (`m.x`) tienen decimales; con muestreo NEAREST el borde del quad cae entre texeles y se muestrea la columna del frame vecino de la hoja.
- **Solucion:** `cameras.main.scrollX = Math.round(...)` y posicion de Mario redondeada (`Math.round` en `marioSprite.update`). Confirmado por el usuario. Si volviera: extruir 1 px de borde por frame en `sheet2x`.
- **Ayudas de depuracion creadas:** tecla V (marco del sprite y borde de camara), tecla I (pantalla de entradas) -> `RUNNING.md`.

## P13. Puntos sueltos/parpadeantes en arbustos, tuberias y nubes (skins 0, 3, 5, 6, 8, 10, 11, 12, 14, 15)
- **Sintoma:** pixeles con el color original dentro de formas recoloreadas a negro; parpadean con la animacion. Se penso en sprites/fondos sin implementar.
- **Diagnostico:** no aparecian en Chromium con la misma build; el usuario usa Brave. Se simulo alteracion de `getImageData` (1 bit en ~1/150 pixeles) y el build anterior mostro exactamente los puntos del video.
- **Causa:** Brave altera ("farbling") los pixeles leidos de un canvas. El recoloreado compara ARGB exacto, asi que algunos pixeles dejaban de coincidir y quedaban sin recolorear. Tambien afectaba a `frameIsEmpty`.
- **Solucion:** `core/png.ts` decodifica los PNG sin canvas (`DecompressionStream` + des-filtrado); `PlayScene` carga tambien los PNG como binarios (`bin:src:*`) y recolorea sobre esos pixeles; `Atlas.raws`/`frameIsEmpty` usan los datos exactos. Los canvas solo escriben.
- **Verificacion:** con la alteracion simulada, build nuevo limpio y sin ella identico al anterior (diferencia 0); `tests/png.ts` (5 filtros PNG). Confirmado por el usuario.
- **Regla:** nunca leer canvas para logica (`getImageData`/`toDataURL`).

## P14. Reapariciones en sitios raros / "aparezco dentro de bloques" (**sin reproducir**)
- **Observacion del usuario:** al morir reaparece en distintos lugares, a veces dentro de bloques; una vez al completar el nivel aparecio en un sitio vacio.
- **Investigacion:** 1-1 tiene un solo `playerStart`; en pruebas automaticas (~400 saltos, ~10 muertes, y Mario cayendo al final del nivel en x~2836) siempre reaparece en el inicio con la camara en 0. No hay checkpoints (campo `LOCKED_CP` del XML, Fase 3), ni bandera/tuberias aun.
- **Instrumentacion:** HUD debug con muertes y causa/posicion de la ultima, y registro `[smbc] muerte #N` en consola.
- **Estado:** abierto; reabrir si el usuario lo vuelve a ver (pedir el texto del HUD debug en ese momento).

---

## Lecciones
1. **El navegador del usuario importa:** Brave altera canvas; usar un Chromium sin GPU no reproduce todo. Para sospechas de entorno, simular la diferencia (como el `getImageData` alterado) en vez de adivinar.
2. **No leer pixeles de canvas para logica.**
3. **Posiciones enteras en pantalla:** camara y sprites en px enteros.
4. **No cambiar la textura de imagenes vivas** si se puede evitar: una imagen por frame.
5. **Portar tiempos reales del original** (timers de Flash a 30 fps) y medir sim/real con `window.__smbc` en vez de estimar.
6. **Instrumentar antes de adivinar:** el HUD debug, la tecla V/I y `window.__smbc` salieron de problemas no reproducibles.
7. **Reportes del usuario:** videos con el HUD debug visible aceleraron todos los diagnosticos.
