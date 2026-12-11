# Fase 2: Graficos (subfases y tareas)

## Hallazgos que sustentan el plan
- El SWF guarda, por cada tipo de objeto, un clip `MovieClipInfo_*Mc` con **etiquetas de frame** (ej. `GroundThemeMc`: 106, `MarioMc`: 83, `SceneryMc`: 98, `SimpleGroundMc`: 20).
- Cada etiqueta lleva una colocacion cuya traslacion es la **posicion (negativa) del grafico dentro de la hoja**, y una mascara (`SkinMask`) cuya escala es el **tamano del recorte**. Ej.: `groundBlock` = recorte 32x32 en (2, 184) de la hoja del tema.
- Los clips incluyen tambien **cajas de colision por frame** (`HRect`, `SecondaryHRect`, `ARect`).
- Las hojas ya estan a 2x (tiles de 32 px, separacion de 2 px).
- Temas, paletas y skins se resuelven en runtime (`BmdInfo`, `Palette`, `PaletteSheet`); las filas de paleta se marcan con pixeles de color en las hojas (`Info Files/Palette Key.txt`).
- Los nombres de hoja siguen `BmdInfo_theme_NNN`, `BackgroundInfo_bg_www_xx_yy_zz` (skin, tema, set, capa; ver `Info Files/bgNamingConventions.txt`).
- La eleccion de etiqueta para el suelo depende de los vecinos (`groundNormalTopMid`, `MidLft`, `BotRht`, esquinas `Cor*`...). Esa logica vive en `ground/SimpleGround.as`.

## Subfase 2A: Atlas y tiles reales en 1-1
**Objetivo:** 1-1 con graficos reales (paleta por defecto) y base reutilizable por todas las demas fases.
- [x] 2A.1 Parser de clips (`DefineSprite`, `FrameLabel`, `PlaceObject2/3` con matriz y lista de visualizacion de Flash). **Hecho distinto a lo planeado:** vive en un script propio, `tools/extract_atlas.py` (reutiliza `load_swf`/`tags` de `extract_swf.py`), no dentro de `extract_swf.py`.
- [x] 2A.2 `atlas.json` por clip y etiqueta. **Formato real:** por frame `layers[{srcX, srcY, w, h, offX, offY}]` y `boxes[{kind, x, y, w, h}]` (kind = HRect/SecondaryHRect/ARect); el "anclaje" es `offX/offY` por capa, no un par `anchorX/anchorY`.
- [x] 2A.3 Hoja de cada clip: tabla `SHEETS` en `graphics/atlas.ts` (ids de los "contenedores" del SWF -> tema, mapa, Mario, enemigos...), mas el desplazamiento por tema (`themeShift`).
- [x] 2A.4 Cargador de atlas (`graphics/atlas.ts`): hojas 1x escaladas a 2x en texturas de canvas (`sheet2x:<hoja>`), frames recortados por region; `sprite(clip, indice, capasADescartar)`.
- [x] 2A.5 Eleccion de etiqueta del suelo por vecinos (`SimpleGround.as`) -> `graphics/groundLabels.ts`, con pruebas en `tests/graphics.ts`.
- [x] 2A.6 Render de tiles de 1-1: suelo, bloques, ladrillos, bloques de item, tuberias, bill blasters, monedas (`graphics/levelView.ts`).
- [x] 2A.7 Render de escenario: nubes, colinas, arbustos, bandera, castillo (cualquier etiqueta de `SceneryMc`). Algunos adornos solo existen en el tema 1 o son fondos `bg_*` (ver 2C.4, diferido).
- [x] 2A.8 Tema de cada nivel y skin: se hizo en la subfase 2E (`tools/extract_themes.py`, `core/themes.ts`) en lugar de una tabla manual.
- [x] 2A.9 Pruebas: suelo y tuberias de **todos** los niveles resuelven a un frame (`tests/graphics.ts`); capturas visuales con Chromium durante el desarrollo.
**Criterio de aceptacion:** 1-1 se ve con tiles reales, sin rectangulos de color, y `npm test` valida que no falte ninguna etiqueta.

## Subfase 2B: Mario (sprites, animacion y hitboxes)
**Objetivo:** Mario con apariencia y colision fieles al original.
- [x] 2B.1 `MarioMc` en el atlas, con `HRect` por frame y apariencias `_1` chico / `_2` grande.
- [x] 2B.2 Hitbox: 26x30 chico y agachado, 26x56 grande (`DEFAULT_HITBOXES`, tomados del `HRect` de `stand_1`/`stand_2`/`crouch_2`), en vez del 24x32 aproximado.
- [x] 2B.3 Maquina de animacion: estar, caminar (3 o 4 frames segun el skin, periodo segun |vx|), derrapar, saltar, caer, agacharse (2D, 2F, `marioSprite.ts`).
- [~] 2B.4 Sprite orientado (`facing`, imagenes por orientacion) y anclaje en los pies: hecho. **Interpolacion de render entre pasos de simulacion: no implementada** (se dibuja el ultimo paso; con topes de fps bajos se nota). Diferida a la Fase 8 (modernizacion).
- [x] 2B.5 Transiciones chico/grande (crecer 13 frames, dano 18 frames, invulnerabilidad 1.25 s) y muerte (congelado 250 ms, impulso, caida, reaparicion a los 3 s).
- [x] 2B.6 Pruebas: hitboxes por estado, transiciones, agacharse/salto agachado, muerte y numero de frames de crecer/dano (`tests/mario_states.ts`); las pruebas de fisica de Fase 1 siguen pasando.
**Criterio de aceptacion:** Mario se ve y se anima como en el original; la fisica y las pruebas existentes no cambian.

## Subfase 2C: Paletas, temas, skins y fondos
**Objetivo:** colores correctos por mundo y skin, y fondos en capas.
- [x] 2C.1 Documentar y portar el formato (`core/paletteSheet.ts`, 2E) de filas de paleta (`Palette Key`: base, nueva, extendida, flash, retardo de frame).
- [x] 2C.2 Motor de reemplazo de paleta (pre-render de texturas) para hojas de tema y mapa. Paletas de personaje/enemigos: diferidas (2C.6, Fase 4). Sin cache por (skin,grupo): se recalcula al cambiar de tema/skin (aceptable por ahora; optimizar si molesta).
- [x] 2C.3 Tema y set por nivel y skin: tablas extraidas del AS3 (`tools/extract_themes.py` -> `web/src/data/themeTables.json`), busqueda como `Themes.determineTheme`. Cambio de tema entre areas: pendiente (Fase 3, al haber tuberias).
- [~] 2C.4 Fondos `bg_*` / `fg_*` en capas con parallax segun convencion de nombres. **Diferido a la Fase 3** (cuando haya areas y cambio de tema por area); el cielo sigue siendo un color provisional por nombre de grupo.
- [x] 2C.5 Skins (hojas `BmdInfo`): seleccion en caliente con N (debug), carga bajo demanda. La hoja Enemy se usara en la Fase 4.
- [~] 2C.6 Efectos de paleta: parpadeo de estrella, flash al recoger poder y paletas de personaje/enemigos. **Diferido a la Fase 4** (pickups/enemigos); necesita las entidades que los usan.
- [x] 2C.7 Pruebas: tablas de tema/set (`tests/palette.ts`), decodificador PNG (`tests/png.ts`), tiempos (`tests/timing.ts`) y revision visual del usuario skin por skin y tema por tema (videos 2G-2I).
**Criterio de aceptacion:** cualquier nivel de `Smb.xml` muestra el tema correcto; los skins de Mario cambian sin recargar.

## Orden y dependencias
2A -> 2B -> 2C. 2B depende del cargador de atlas de 2A. 2C puede solaparse con 2B una vez que 2A haya fijado la ruta de hojas. Fases 3 (objetos) y 4 (enemigos) reutilizan el atlas de 2A: pueden empezar tras 2A si hace falta reordenar.

## Riesgos
- Algunas etiquetas dependen de varias capas/mascaras (`SkinMask` multiples en un mismo frame): validar con capturas.
- El formato de paletas es el mayor desconocido; 2C incluye una tarea inicial de documentarlo antes de implementar.
- Los assets no se redistribuyen: las pruebas visuales deben usar los assets locales y omitirse si faltan.

## Estado al cerrar la Fase 2
**FASE 2 CERRADA (2026-12-01)**, con los diferidos de abajo. El historial detallado de problemas, causas y soluciones esta en [`PHASE2_LOG.md`](PHASE2_LOG.md); las secciones 2D-2I de este archivo son el diario original (algunas hipotesis allí quedaron superadas: lo vigente es `PHASE2_LOG.md`).

Diferidos (con destino):
- Fondos `bg_*`/`fg_*` y tema por area -> Fase 3.
- Paletas de Mario (fuego/estrella), enemigos y efectos de paleta -> Fase 4 (y Fase 7 para personajes).
- Reapariciones raras (P14), sin reproducir -> se revisa con el HUD debug si vuelve a ocurrir.
- Checkpoints, bandera, tuberias -> Fase 3.

- 2A y 2B completas (atlas, sprites reales, hitboxes 26x30 / 26x56, crecer 13 frames, dano 18 frames, invulnerabilidad, muerte, pruebas de estados).
- 2F: velocidad corregida, animaciones con tiempos del original y HUD ajustado (ver abajo).
- 2C: skins, temas y motor de paletas para hojas de tema y mapa (ver 2E); diferidos fondos `bg_*` (2C.4), paletas de personaje y efectos de paleta (2C.6).
- Hallazgos: los niveles traen variantes por dificultad (se filtran, por defecto normal); las hojas PNG estan a 1x y el atlas a 2x (se escalan al cargar); algunos adornos (nubes, colinas) solo existen en el bloque del tema 1, por lo que desaparecen al ciclar temas hasta que existan las tablas por nivel.

## Correcciones tras la primera prueba (2D)
- Reglas por skin portadas de `MarioBase.setCurrentBmdSkin`: ciclo de caminar de 3 o 4 frames (segun `walk-4_2` vacio), `hasFallFrame` (segun `fallStart_2`), `hasSmallCrouchFrame` (segun `crouch_1`). Un frame vacio en la hoja ya no deja a Mario invisible.
- Pluma (`featherStg`, 2a capa de los frames grandes): solo con flor de fuego (`Mario.fire`, se activa en la Fase 3).
- Salto agachado: la postura se mantiene en el aire mientras siga pulsado abajo. Mario chico solo se agacha si el skin tiene `crouch_1`.
- Bandera: `flag.x = nx - TILE` con `nx = celda + TILE/2` (FlagPole.rcvFlag) => desplazada 16 px a la izquierda.
- Numeracion: skins y temas se muestran desde 0 (el indice interno de tema sigue siendo 1..16 como `GraphicsManager`).
- Depuracion: `?debug&col=N` coloca a Mario en la columna N.
- Pendiente (2C, ver arriba): motor de paletas (fondos celestes/verdes/rojos en tubos, castillo y suelo-nube, paleta de bloques `?`), tablas de tema/set por nivel (arbustos, nubes, castillo), animacion real de bloques `?`.

## Subfase 2E: motor de paletas y tablas de tema (hecho)
Hallazgos (fuente AS3):
- `ThemeGroup(theme, set)`: `theme` = bloque (1..16) de la hoja de tema **y** columna de la hoja de paletas; `set` = fila de la hoja de paletas. El juego de cada skin tiene su propia tabla (`Game*.as`, `setUpLevelThemes`); clave de busqueda: id completo (`1-1a`), mundo+tipo (`1normal`), tipo (`normal`), primero en el pack de mapas activo y luego en la general. SMB: subterraneo = tema 1 set 6 (el mismo bloque de tema recoloreado, no otro bloque).
- Hoja de paletas `BmdInfo_palette_NNN` (por skin): por columna de tema, 3 tipos (mapa/enemigos/interfaz) de 21 px; fila y = numero de item + 100*set. Primer color de fila = indicador (Palette Key). Se recolorea solo si la fila de salida empieza por amarillo o rojo.
- Items < 40 pertenecen a la hoja de tema (entrada = set 0 del tema, salida = set del grupo); items >= 40 a la hoja de mapa (entrada = set 0 tema 0). Rectangulos por item: `GraphicsManager.MAP_INFO_ARR` -> `web/src/data/mapItems.json`.
- Reemplazo = `BitmapData.threshold("==")` sobre el ARGB completo, item por item, solo dentro de sus rectangulos. Un color de salida ausente se trata como 0 (transparente), igual que `uint(undefined)`.
- Bug propio corregido: la textura 2x de una hoja se creaba con el tamano de la primera skin; al cambiar a una hoja de otro tamano se recortaba (explicaba tiles ausentes, p. ej. skin 7). Ahora se recrea al cambiar de tamano.
Implementacion: `core/paletteSheet.ts`, `core/themes.ts`, `graphics/recolor.ts`, `PlayScene.useSkin/applyGroup`. Pruebas: `tests/palette.ts`.
Comportamiento: al cambiar de skin (N) se elige el tema que ese juego asigna al nivel; T recorre todos los grupos de tema del juego del skin (el HUD muestra juego, nombre y (tema,set)).
Pendiente (ver "Estado al cerrar la Fase 2"): fondos `bg_*` (el cielo sigue siendo un color provisional segun el nombre del grupo; hills/nubes que en algunos skins son fondos no aparecen), paletas de Mario (fuego/estrella) y tema por area al cambiar de area (Fase 3). El ciclo real de animacion de bloques `?` se hizo en 2F/2G.

## Segunda ronda de pruebas (2F): velocidad, animaciones y HUD
**Velocidad.** Causa: con `fps.limit`, el `delta` de Phaser llega inflado (medido: la simulacion iba hasta 1.8x el tiempo real). Ahora `PlayScene.update` mide el tiempo con `performance.now()`. Verificado en Chromium: sim/real = 1.00 con frameskip ON y OFF (con frameskip OFF y sin tope de rAF baja a 0.70 a proposito: el juego se ralentiza).

**Ciclos de animacion (original).** Usan `CustomTimer` (Timer de Flash, ms reales) que solo dispara en limites de frame del reproductor; el original corre a 30 fps (`FRAME_RATE_LOCKED = 30`, 60 desbloqueado), asi que el periodo efectivo es `ceil(retardo / 33.33) * 33.33` (excepto los retardos multiplo exacto de 2+ frames, p. ej. 100 ms -> 4 frames; ver PHASE4_LOG L3) (`core/animTiming.ts`, constante `ANIM_FRAME_MS`; si se prefiere el comportamiento a 60 fps basta cambiarla).
| Timer | Retardo (ms) | Periodo efectivo | Uso |
|---|---|---|---|
| FAST | 33.3 | 33 | caminar >220 px/s |
| MIN_FAST | 50 | 67 | caminar 165-220 |
| MODERATE | 75 | 100 | caminar 100-165 |
| SLOW | 100 | 100 | caminar 50-100 |
| VERY_SLOW | 115 | 133 | caminar <=50 |
| SLOWEST | 130 | 133 | bloques ?, ladrillos, monedas, bandera |
| SUPER_SLOWEST | 280 | 300 | arbustos |
Skins 4 y 5 usan una escala de caminar mas lenta (un escalon por tramo). El primer frame de `?`, moneda y ladrillo se mantiene N ticks extra, donde N sale de la fila turquesa (frame delay) de la hoja de paletas del skin (`frameDelay`). Antes todo iba a ~60 fps. Pruebas: `tests/timing.ts`.

**HUD.** Fuente 12 px con ajuste de linea (`wordWrap`), cabe en 512 px; se agregaron skin y tema en el modo debug.

**Reaparicion.** En 1-1 solo hay un `playerStart`; en pruebas automaticas (400 saltos, ~10 muertes) Mario siempre reaparece en el inicio con la camara en 0. El reporte de reapariciones en otros sitios **no se pudo reproducir**: se agrego el contador/causa de muertes al HUD debug para capturarlo. No hay checkpoints ni bandera/tuberias aun (Fase 3); al pasar el final del nivel Mario cae en x~2836 y muere.

**Barra vertical a la izquierda de Mario.** (Superado: corregida en 2H, ver `PHASE2_LOG.md` P12.) Estado entonces: sin resolver. No aparece en ~2000 capturas (1x y 1.25x, Mario chico/grande); los frames de Mario no tienen pixeles en los bordes ni columnas sueltas (114 frames MarioMc del skin 0). En la captura del usuario la barra es ~34 px a la izquierda de Mario (coincide con el borde izquierdo del marco del sprite, de 68 px). Tecla V (debug) dibuja el marco para ayudar a localizarla.

## Tercera ronda de pruebas (2G)
- **Parpadeo de bloques/ladrillos/monedas (causa encontrada).** El original anima solo `NUM_ANIM_FRAMES = 4` frames desde el inicial y recorta los vacios del final (`frameIsEmpty`, en `Brick/ItemBlock/Coin.changeMapSkinHandler`). Yo recorria hasta la etiqueta `end`, incluyendo frames vacios o de otra animacion. Ahora `LevelView.animate` usa 4 frames recortados. Arbustos y bandera siguen usando sus etiquetas `<label>`..`<label>End`. Verificado en Chromium: la secuencia de frames de skins 0-4 es ciclica y regular.
- **Cambio de tecnica de dibujo (hipotesis para la barra).** Ya no se cambia la textura de una imagen viva (`setTexture`): cada frame de animacion y cada (frame, orientacion) de Mario tiene su propia imagen que se muestra/oculta. La barra vertical (columna de 1 px con colores de Mario, de ~150 px de alto, vista en el video a la izquierda de Mario al frenar y girar) tiene pinta de UV obsoletos al cambiar de frame en WebGL; no se reproduce en el Chromium sin GPU de las pruebas, asi que **queda por confirmar en el equipo del usuario**.
- **Skin 7**: es el skin invisible (sin graficos); no es un error.
- **Skin 3 (puntos raros en nivel y tuberias)**: (superado: causa en 2I / `PHASE2_LOG.md` P13) entonces sin diagnosticar; pendiente que el usuario indique tema concreto (puede ser un efecto/decoracion de paleta aun no implementado, 2C.6).

## Cuarta ronda (2H): barra vertical y puntos del skin 3
- La barra siguio apareciendo tras 2G, asi que el cambio a una imagen por frame no era la causa. Nueva hipotesis (mas solida): **posiciones fraccionarias**. La camara (`cameraX = x - 256`) y Mario (`m.x`) tienen decimales; con muestreo NEAREST el borde del quad cae entre texeles y se lee la columna del frame vecino en la hoja (colores de Mario/otros objetos, tan alta como el frame). Los puntos verdes sueltos del skin 3 aparecen en el video solo con Mario corriendo (vx 270-300, camara en movimiento) y en frames de arbusto/tubo: mismo mecanismo (bordes de frames vecinos), no una paleta incompleta (no se reproducen con la camara quieta).
- Correccion: `scrollX` redondeado y posicion de Mario redondeada al pixel. **No reproducible en el Chromium sin GPU de las pruebas**; pendiente de confirmar en el equipo del usuario. Si persiste, el siguiente paso es extruir 1 px de borde (gutter) a cada frame de las hojas `sheet2x`.
- Nueva pantalla de entradas (debug, tecla I): flechas, SALTO y CORRER iluminados segun lo que lee la simulacion.

## Quinta ronda (2I): puntos sueltos = lectura de canvas alterada por el navegador
- **Barra vertical: corregida** (confirmado por el usuario tras 2H: posiciones enteras de camara y Mario). Se marca como cerrada por ahora.
- **Puntos sueltos / parpadeantes (skins 0, 3, 5, 6, 8, 10, 11, 12, 14, 15, en arbustos, tuberias y nubes):** causa encontrada y reproducida. El navegador del usuario (Brave) altera ligeramente los pixeles que devuelve `getImageData` ("farbling" anti-huella). El recoloreado por paletas compara colores ARGB exactos, asi que algunos pixeles dejaban de coincidir y quedaban sin recolorear (puntos del color original dentro de formas que debian ser negras); al animarse arbustos/tuberias parpadeaban. No eran sprites ni fondos sin implementar.
- Reproduccion: Chromium con un `getImageData` que cambia 1 bit en ~1 de cada 150 pixeles; el build anterior muestra los puntos verdes dentro de arbustos y tuberias del tema `TG_OVERWORLD_NIGHT` del skin 3, igual que en el video.
- Correccion: `core/png.ts` decodifica los PNG sin canvas (`DecompressionStream`); la paleta, el recoloreado y `Atlas.frameIsEmpty` trabajan sobre esos pixeles exactos (`Atlas.raws`). Los canvas solo se usan para escribir (`putImageData`/`drawImage`), que no se altera. Con la alteracion simulada el build nuevo se ve limpio; sin ella el render es identico al anterior (diferencia cero). Prueba: `tests/png.ts`.
- **Regla**: no leer pixeles de canvas para logica de juego (`getImageData`/`toDataURL`); usar siempre datos decodificados.
