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
- [ ] 2A.1 Parser de clips en `tools/` (extiende `extract_swf.py`): leer `DefineSprite`, etiquetas (`FrameLabel`) y `PlaceObject2/3` con matriz.
- [ ] 2A.2 Emitir `atlas.json`: por clip y etiqueta -> `{sheet?, srcX, srcY, w, h, anchorX, anchorY, hitboxes[]}`.
- [ ] 2A.3 Determinar que hoja corresponde a cada clip (tema, mapa, enemigo, interfaz, personaje) a partir de `BmdInfo`.
- [ ] 2A.4 Cargador de atlas en TS (`graphics/atlas.ts`): registrar frames recortados en Phaser desde las hojas PNG.
- [ ] 2A.5 Port de la eleccion de etiqueta por vecinos (`SimpleGround.as`) a `graphics/groundLabels.ts`, con pruebas.
- [ ] 2A.6 Render de tiles de 1-1: suelo, bloques, ladrillos, bloques de item, tuberias, monedas.
- [ ] 2A.7 Render de escenario: nubes, colinas, arbustos, bandera, castillo.
- [ ] 2A.8 Eleccion del tema de 1-1 (tabla nivel -> `ThemeGroup(theme, set)`) y paleta por defecto.
- [ ] 2A.9 Pruebas: todas las etiquetas del nivel resuelven a un frame; captura visual de 1-1.
**Criterio de aceptacion:** 1-1 se ve con tiles reales, sin rectangulos de color, y `npm test` valida que no falte ninguna etiqueta.

## Subfase 2B: Mario (sprites, animacion y hitboxes)
**Objetivo:** Mario con apariencia y colision fieles al original.
- [ ] 2B.1 Extraer `MarioMc` al atlas, incluyendo `HRect` por frame y apariencias (`_1` chico, `_2` grande).
- [ ] 2B.2 Sustituir el hitbox aproximado (24x32) por el de `HRect`; ajustar `HIT_W/HIT_H` por apariencia.
- [ ] 2B.3 Maquina de animacion: estar, caminar (`walk-1..4`, velocidad segun `vx`), derrapar, saltar, caer, agacharse.
- [ ] 2B.4 Sprite orientado (`facing`), anclaje en los pies, interpolacion de render entre pasos de simulacion.
- [ ] 2B.5 Transiciones chico/grande (crecer, encoger) y estado de muerte.
- [ ] 2B.6 Pruebas: hitbox por frame, secuencia de animacion, sin cambios en la fisica (las pruebas actuales deben seguir pasando).
**Criterio de aceptacion:** Mario se ve y se anima como en el original; la fisica y las pruebas existentes no cambian.

## Subfase 2C: Paletas, temas, skins y fondos
**Objetivo:** colores correctos por mundo y skin, y fondos en capas.
- [x] 2C.1 Documentar (formato leido; el motor que lo usa sigue pendiente) y portar el formato de filas de paleta (`Palette Key`: base, nueva, extendida, flash, retardo de frame).
- [ ] 2C.2 Motor de reemplazo de paleta (shader o pre-render de texturas) con cache.
- [~] 2C.3 Temas: bloque de tema por tipo de area, ciclado manual (T, debug) y color de cielo por tema. PENDIENTE: tablas tema/set por nivel (clase Games) y cambio entre areas.
- [ ] 2C.4 Fondos `bg_*` / `fg_*` en capas con parallax segun convencion de nombres.
- [x] 2C.5 Skins (hojas `BmdInfo`): seleccion en caliente con N (debug), carga bajo demanda. La hoja Enemy se usara en la Fase 4.
- [ ] 2C.6 Efectos de paleta: parpadeo de estrella, flash al recoger poder.
- [ ] 2C.7 Pruebas: todos los niveles resuelven tema/set; comparacion visual de una muestra de mundos.
**Criterio de aceptacion:** cualquier nivel de `Smb.xml` muestra el tema correcto; los skins de Mario cambian sin recargar.

## Orden y dependencias
2A -> 2B -> 2C. 2B depende del cargador de atlas de 2A. 2C puede solaparse con 2B una vez que 2A haya fijado la ruta de hojas. Fases 3 (objetos) y 4 (enemigos) reutilizan el atlas de 2A: pueden empezar tras 2A si hace falta reordenar.

## Riesgos
- Algunas etiquetas dependen de varias capas/mascaras (`SkinMask` multiples en un mismo frame): validar con capturas.
- El formato de paletas es el mayor desconocido; 2C incluye una tarea inicial de documentarlo antes de implementar.
- Los assets no se redistribuyen: las pruebas visuales deben usar los assets locales y omitirse si faltan.

## Estado al cerrar la Fase 2
- 2A y 2B completas (atlas, sprites reales, hitboxes 26x30 / 26x56, crecer 13 frames, dano 18 frames, invulnerabilidad, muerte, pruebas de estados).
- 2C parcial: skins y temas seleccionables; **pendientes** el motor de paletas (2C.2), fondos `bg_*` (2C.4), efectos de paleta (2C.6) y las tablas tema/set por nivel (2C.3).
- Hallazgos: los niveles traen variantes por dificultad (se filtran, por defecto normal); las hojas PNG estan a 1x y el atlas a 2x (se escalan al cargar); algunos adornos (nubes, colinas) solo existen en el bloque del tema 1, por lo que desaparecen al ciclar temas hasta que existan las tablas por nivel.

## Correcciones tras la primera prueba (2D)
- Reglas por skin portadas de `MarioBase.setCurrentBmdSkin`: ciclo de caminar de 3 o 4 frames (segun `walk-4_2` vacio), `hasFallFrame` (segun `fallStart_2`), `hasSmallCrouchFrame` (segun `crouch_1`). Un frame vacio en la hoja ya no deja a Mario invisible.
- Pluma (`featherStg`, 2a capa de los frames grandes): solo con flor de fuego (`Mario.fire`, se activa en la Fase 3).
- Salto agachado: la postura se mantiene en el aire mientras siga pulsado abajo. Mario chico solo se agacha si el skin tiene `crouch_1`.
- Bandera: `flag.x = nx - TILE` con `nx = celda + TILE/2` (FlagPole.rcvFlag) => desplazada 16 px a la izquierda.
- Numeracion: skins y temas se muestran desde 0 (el indice interno de tema sigue siendo 1..16 como `GraphicsManager`).
- Depuracion: `?debug&col=N` coloca a Mario en la columna N.
- Pendiente (2C, ver arriba): motor de paletas (fondos celestes/verdes/rojos en tubos, castillo y suelo-nube, paleta de bloques `?`), tablas de tema/set por nivel (arbustos, nubes, castillo), animacion real de bloques `?`.
