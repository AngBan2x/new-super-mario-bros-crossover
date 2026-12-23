# Fase 3: objetos de nivel

**Estado: cerrada (2026-12-04), con diferidos (ver casillas `[~]`).** Las preguntas abiertas fueron respondidas por el usuario (seccion 6). Las comprobaciones se hicieron con tandas de pruebas del usuario en el navegador (L1-L10 en `PHASE3_LOG.md`) en lugar de un video por subfase; los clips automaticos de Playwright no mostraban bien la accion y se descartaron.

**Orden final:** 3A -> 3B -> 3C -> 3D -> 3E -> **3G (checkpoints en la misma area)** -> 3F (tuberias/cambio de area) -> 3I (fondos y tema por area) -> 3H (plataformas/resortes); la parte de `HW_AREA` entre areas distintas de 3G se completa tras 3F.
 Fuente de los hallazgos: AS3 en `src/com/smbc` y los 3 XML de niveles (conteos medidos sobre `assets/documents/*.xml`).

## 1. Punto de partida (lo que ya existe)
- Niveles parseados y dibujados con graficos reales y paletas por skin/tema (Fase 2). Mario completo en fisica y animacion (crecer, dano, muerte).
- Colision con tiles aproximada: `isSolid` = cualquier `ground*`, `brick` o `itemBlock`. **No hay entidades de nivel**: los bloques, monedas y la bandera son solo imagenes.
- Mario reaparece siempre en `playerStart`; no hay checkpoints, bandera funcional, tuberias, items ni plataformas.

## 2. Hallazgos del original que condicionan el diseno
**Inventario de objetos (SMB, 33 niveles; `LostLevels` y `Special` similares).** Mas usados: `groundNormal` 15323, `coin` 8391, `brick` 2934, `itemBlock` 340, `itemBlockInvisible` 174, `movingPlatform` 177, `flagPole` 216, `halfwayPoint` 35, `levelExit` 32, `pipeTransporter*` ~100 (Global Vert/Horz/End, `pipeBonus` 12), `teleporter*` ~76, `springRed` 12, `pullyRope*` ~130, `bowserBridge` 104 y `bowserAxe` 8 (jefes: Fase 4).

**Contenido de bloques (`ContainedItem`, SMB):** Coin 573, Mushroom 190, MultiCoin 66, PoisonMushroom 56, Clock 45, OneUpMushroom 41, HudsonBee 32, Atom 14, Star 10, Vine 7, Wing 1 (`LostLevels` anade Hammer; `Special` ExplodingRabbit). Es decir, **hay muchos mas pickups que "hongo/flor/estrella"**: los tipos especiales pertenecen al mod Crossover.

**Propiedades de celda** usadas en los XML (conteo en SMB): `HideOnDifficulties` 27655 (ya filtrado), `ContainedItem` 1035, `shiftRight` 866, `width`/`type` 177 (plataformas), `Invisible` 174, `number` 144, `charHorz` 95, `pTransDest` 72, `shiftUp` 64, `BadSwimmer` 28, `charVert` 22, `BowserType` 12. **`shiftRight`/`shiftUp` desplazan objetos medio tile**: hoy no se aplican; afecta a como se dibuja y colisiona.

**Bloques (`ground/Brick.as`, `ItemBlock.as`).**
- Golpe desde abajo: `Brick.hitCharacter(side == "bottom")` solo cuenta si el personaje no estaba en el suelo y su `brickState` lo permite (`MarioBase`: **chico = BRICK_BOUNCER, grande = BRICK_BREAKER**). Los bloques golpeados se encolan (`level.gBounceArr`) y **se elige el mas cercano al centro del personaje** (`yPenAmt` = distancia horizontal), para que un salto bajo dos bloques solo golpee uno.
- Constantes: `GRAVITY = 1000`, `BOUNCE_PWR = 150`. Ladrillo con moneda multiple: `COIN_BRICK_MAX_COINS = 15`, temporizador de 6000 ms.
- Items del ladrillo/bloque: `MultiCoin`, `Mushroom`, `PoisonMushroom`, `OneUpMushroom`, `Star`, `Coin`, `Vine` (con destino de tuberia), `ExplodingRabbit`, `Hammer`, `Wing`, `Clock`, `Atom`, `HudsonBee`. Bloques invisibles (`itemBlockInvisible`, propiedad `Invisible`).
- Los objetos encima de un ladrillo que rebota reciben el golpe (`BOUNCE_HIT_DCT`, `standingOnGround`).

**Checkpoints (`level/Level.as`, `data/LevelData.as`).**
- Atributos del nivel: `HW_AREA` (area donde esta el punto medio) y `LOCKED_CP` (11 de 33 niveles de SMB = `True`).
- Objeto `halfwayPoint` (35): al cruzar su x se llama `STAT_MNGR.passHalfwayPoint()` (`passedHw = true`).
- `shouldStartAtCheckPoint = passedHw && (!lockedCheckpoint || Cheats.extraCheckpoints || dificultad HARD || dificultad EASY)`. Al reiniciar: `reloadLevel` carga el area `HW_AREA`; `startAtHalfwayPoint` coloca al jugador en el punto, desplaza la camara y **destruye los enemigos cercanos** (`HW_ENEMY_REMOVAL_DIST`).
- Esto explica que la **reaparicion hoy siempre sea en el inicio** (ver `PHASE2_LOG.md` P14): lo implementado es solo `playerStart`.
- Aparte existen los **teleporters** (`teleporterCheckPoint/Start/End/StartOne`, ~76): mecanismo de niveles laberinto/bucle (se agrupan por numero y se ordenan en `setUpTeleporters`); no son los checkpoints de mitad de nivel.

**Bandera (`pickups/FlagPole.as`).** Puntuacion por altura de contacto: 10 %/20 %/40 %/65 %/90 % del asta; la bandera baja a `FLAG_DROP_SPEED = 220`; el marcador de puntos sube con ella. La bandera se coloca en `nx - TILE` (ya portado).

**Tuberias (`pickups/PipeTransporter.as`).** Tipos `global` (destino de area en `pTransDest`, `0` = misma area), `globalEnd`, `local` (par por `number`), `pitTransferEnd`; eje vertical u horizontal. El destino se resuelve por pares (`globPipeExInt` <-> `pipeInt`). El cambio de area necesita **cargar otra `Area` del mismo nivel con su propio tema/fondo/camara**.

## 3. Propuesta de subfases
Orden sugerido (cada una deja el juego jugable y con pruebas; las dependencias estan indicadas).

### 3A. Modelo de entidades de nivel (base)
- [x] 3A.1 Celda -> entidad (`web/src/core/levelEntities.ts`: `LevelEntity` con tipo, posicion en px, caja 32x32, `solid`, `invisible`). `World` (`core/world.ts`) mantiene un indice de tiles solidos y Mario consulta `world.solidAt`. `isSolid(cell)` queda solo como referencia en pruebas.
- [x] 3A.2 `Level.hwArea`/`lockedCp` expuestos; entidades llevan `contained` (ContainedItem), `number`, `pTransDest`, `invisible`; `shiftRight`/`shiftUp` (medio tile, solo objetos no-suelo, como `Level.as`) se aplican a la posicion de la entidad, al `playerStart` y al dibujo de monedas. `[~]` `width`/`type` de plataformas se leen en `props` pero se interpretan en 3H.
- [~] 3A.3 La colision conserva la regla de Fase 1 (`ground*`, `brick`, `itemBlock` solidos; `itemBlockInvisible` no). `tests/entities.ts` comprueba que `World.solidAt` coincide con la regla antigua en las 123075 celdas de todos los niveles de SMB. Reglas especificas por tipo (tuberias, plataformas, golpe desde abajo) llegan con 3B/3F/3H.
- [x] 3A.4 `World.add/remove/update/setEntitySolid`: lista dinamica con hook `update(dt)` por paso fijo (llamado desde `PlayScene`) y purga de eliminados. `[~]` el criterio "on screen / off screen" se anade cuando haya entidades que lo necesiten (enemigos, Fase 4).
**Criterio:** 1-1 se juega igual que hoy pero sobre entidades; `npm test` verde. **Cumplido (2026-12-01):** `npm test` y `tsc` verdes, captura sin errores de consola. Pendiente: video de comprobacion para el usuario.

### 3B. Bloques y ladrillos
- [x] 3B.1 (logica) Golpe desde abajo: `Mario.headHits` registra los tiles golpeados con la cabeza y `processHeadHits` (`core/blocks.ts`) elige el bloque mas cercano al centro de Mario; rebote con `GRAVITY 1000`/`BOUNCE_PWR 150` (en pasos de 1/60 s el pico es ~12.5 px); bloque gastado. Desviacion: no se exige `!lastOnGround` (se golpea siempre que Mario sube contra el bloque). `core/game.ts` (`Game`) agrupa mundo, Mario y estado y congela el mundo durante crecer/encoger.
- [x] 3B.2 (logica) Ladrillo vacio: grande lo rompe (4 `BrickPiece`, +50 puntos, deja de ser solido), chico lo rebota. `[~]` el grafico de los pedazos no esta en el atlas (clip `BrickPiece` sin extraer); se usara un cuarto del sprite del ladrillo.
- [x] 3B.3 (logica) `FlyingCoin` (+1 moneda y +200 al golpear; explosion y `ScorePop` 200), `MultiCoin` (15 monedas o 6 s: el golpe posterior al plazo es el ultimo), `itemBlock` sin item o con `MultiCoin` = una moneda, bloques invisibles (solo reaccionan desde abajo; luego son solidos). Los demas items salen al terminar el rebote via `World.itemSpawner` (3D).
- [x] 3B.4 Animaciones y sprites de bloque golpeado (`hitMoving`/`hitResting`/`hitRestingInvisible`; el ladrillo no tiene este ultimo frame).
**Criterio:** los bloques de 1-1 se comportan como en el original (verificado con pruebas de simulacion y captura).

### 3C. Monedas, puntuacion y estado de partida
- [x] 3C.1 `core/gameState.ts` (equivalente de `StatManager`): monedas (+200 puntos, 100 monedas = vida), puntos (tope 9999999), vidas (3 al inicio, tope 99). Las monedas del nivel (`coin` en el mapa) se recogen en 3C.4 (abajo).
- [x] 3C.4 Monedas sueltas del mapa: contacto con Mario (`World.collectCoins`), +1 moneda y +200; la moneda desaparece del dibujo.
- [x] 3C.2 Puntos flotantes (`ScorePop`, digitos de `FontCharScoreMc`) y **HUD sencillo** (monedas, puntos, tiempo, vidas) con **interruptor para alternar entre HUD sencillo y HUD de depuracion** (el HUD final es de la Fase 6). Textos de jugador via `web/src/i18n/`. Hecho: HUD en texto monoespaciado (la fuente bitmap `FontCharHudMc` tiene sus 45 frames sin etiquetar; se mapeara en la Fase 6) y la tecla **U** alterna el bloque de depuracion (`?debug`); el HUD sencillo siempre se ve.
- [x] 3C.3 Reloj del nivel (`TIME` del XML; 1 unidad = 397 ms, `StatManager.TIME_LEFT_INT`; facil +100) y muerte por tiempo (mensaje `TIME UP`). La muerte cuesta una vida y **reconstruye el nivel** (bloques y monedas vuelven, puntos y monedas se conservan; sin vidas = `GAME OVER` y estado nuevo). `core/game.ts`: `Game.step/onMarioDied/restart`.

### 3D. Pickups de Mario
- [x] 3D.1 `core/pickups.ts`: hongo (crece, +1000), 1UP (+1 vida, pop-up "1UP" con `OneUpMc`) y flor de fuego (+1000; activa `Mario.fire`, que se pierde al recibir un golpe; si Mario es chico crece y obtiene fuego). `ContainedItem=Mushroom` da hongo a Mario chico y flor a Mario grande (`generateNextUpgrade`). Los proyectiles de fuego son de la Fase 4.
- [x] 3D.2 Salen del bloque a 40 px/s por detras del suelo; el hongo camina a 120 px/s, invierte en paredes, cae (gravedad 5000, vy max 340) y salta (vy -350) si se golpea el bloque donde esta (`World.hitObjectsAbove`). La flor no se mueve. Caja de colision 26x28 supuesta (no extraida del original).
- [ ] 3D.3 **Decidido:** estrella, hongo venenoso, reloj, martillo, atomo, abeja Hudson, ala y Exploding Rabbit pasan a la **Fase 4** (junto a enemigos y proyectiles). En la Fase 3 solo hongo, 1UP y flor de fuego.
- [x] 3D.4 Paleta de Mario de fuego: se recolorea la hoja de Mario con la columna 3 de `BmdInfo_mario_palette.png` (hoja de paletas de *personaje*: 1 tipo por columna, fila = skin; entrada = columna 0, salida = columna del estado; item `IND_CI_Mario`=1 sobre 3 rectangulos de la hoja). `recolorMario` en `graphics/recolor.ts`, `PaletteSheet.inOutCharacter`, `PlayScene.applyMarioPalette`.
- [x] 3D.5 Bolas de fuego (`MarioFireBall.as`): con la flor, el boton de correr/atacar lanza una (maximo 2, no agachado); velocidad 475 px/s, gravedad 1350, rebote 270, explota contra paredes/techos (frames blowUp). Aun sin dano a enemigos (Fase 4).

### 3E. Bandera, salida y fin de nivel
- [x] 3E.1 `core/flag.ts` (`FlagPole`): contacto con la caja del mastil (12 px de ancho, 9.3 tiles de alto sobre el bloque base), puntos por altura (100/400/800/2000/5000), bandera baja a 220 px/s hasta 1.25 tiles sobre la base, el texto de puntos sube en espejo y Mario se desliza (`Mario.phase = 'flagSlide'`, frame `climbStart`). Reloj detenido. Tras 300 ms Mario se suelta y camina solo hacia la derecha.
- [x] 3E.2 Maquina de estados `Game.stage` (`play -> flag -> walk -> timeScore -> castle -> complete`): Mario entra por `levelExit` y desaparece; el tiempo restante se convierte en puntos (50 por unidad, 1 unidad por frame de 33 ms); sube la bandera del castillo (90 px/s) y a los 2 s el nivel termina. La escena muestra `COURSE CLEAR` y pasa al siguiente nivel de la lista conservando puntos, monedas, vidas y poder. `?debug&level=2-1` elige nivel. Si Mario no llega a la puerta en 20 s, se completa igual.
- [~] 3E.3 Fuegos artificiales: **diferidos** (decorativos; requieren sus sprites y `FireworkLocations`).
- [x] 3E.4 Fin de nivel de castillo preliminar (sin Bowser): hacha -> Mario camina solo -> Toad/Peach -> mensaje -> siguiente nivel (`Game.stage` `axe/exit/thanks`, L13). Bowser y la rotura del puente son de la Fase 4.

### 3F. Tuberias y cambio de area (despues de 3G)
- [x] 3F.1 Tuberias globales (`pipeTransporterGlobalVert/Horz`): zona de 18 px (vertical, Mario centrado) o 32 px (horizontal) sobre la casilla; abajo sobre la tuberia / derecha en la boca la inician; Mario se hunde a 50 px/s detras del suelo (profundidad 1.9), el reloj se detiene y 0.5 s despues se cambia de area. `pTransDest` = letra de area (`0` = la misma) o un nivel (`2-1`, warp: la escena lo carga con el estado). `number` > 0 enlaza con la `...GlobalVertEnd` de igual numero (Mario sale subiendo); sin `number` aparece en el `playerStart` del destino. Pozos de transferencia (`pitTransferStart/End`): caer por debajo del area lleva al `pitTransferEnd`. Las tuberias *locales* no se usan en SMB (no implementadas). Probado en `tests/pipes.ts` y en el navegador (1-1: tuberia -> sala de monedas).
- [x] 3F.2 Cambio de `Area` dentro del nivel: `Game` guarda un `World` por area visitada (ladrillos rotos, monedas, etc. se conservan al volver, como `areaStatsArr`), `Game.changeArea`, `onAreaChange` (la escena rehace vista y camara). Tras morir se reconstruye todo desde `MAIN_AREA` (o `HW_AREA` si el punto medio cuenta). El tema/fondo por area sigue pendiente (3I: hoy la sala de bonus conserva el cielo del area principal).
- [~] 3F.3 Enredaderas (`Vine`) hacia areas de bonificacion: **diferidas a la Fase 4** (necesitan el estado de trepar `ST_VINE` de Mario con sus sprites, el crecimiento del `Vine` y el cambio de area al llegar arriba; solo 7 bloques de SMB las usan).

### 3G. Checkpoints y reaparicion (antes de 3F; primero en la misma area)
- [x] 3G.1 `halfwayPoint` (x del objeto, y = base de su casilla), `Game.passedHw` (se activa al cruzar x; sobrevive a las muertes; game over lo borra), regla `shouldStartAtCheckpoint = passedHw && (!LOCKED_CP || cheat || facil || dificil)`, reaparicion en el punto medio con la camara centrada alli (`Game.spawnPoint`). Pendiente de Fase 4: `destroyNearbyEnemies` (6 casillas) cuando existan enemigos; y `HW_AREA` distinta de la principal llega con 3F (cambio de area). Probado en `tests/checkpoint.ts`.
- [x] 3G.2 **Selector minimo de dificultad**: tecla `D` cicla facil/normal/dificil, se guarda en `smbc.settings` y recarga el nivel (la dificultad decide objetos `HideOnDifficulties`, +100 de tiempo en facil y el checkpoint bloqueado). El tipo `Difficulty` se unifico en `levelParser.ts`. El menu real llega en la Fase 6.
- [x] 3G.3 `teleporter*` (`core/teleporters.ts`, `Teleporter.as`/`Level.setUpTeleporters`): columnas `start`/`checkPoint`/`end` fusionadas por tipo+numero+columna; `start` teletransporta a Mario `end.x - start.x` en horizontal si ya tocó todos sus `checkPoint` (cualquiera en `startOne`; sin checkpoints siempre activo) y reinicia los checkpoints; la camara salta a Mario (`Game.onTeleport`). Probado en `tests/teleporters.ts` (4-4).
- [x] 3G.4 Revision de P14: la reaparicion usa punto medio / `playerStart` / area (`Game.spawnPoint`), con pruebas en `tests/checkpoint.ts` y las pruebas manuales de las tandas L1-L10 sin repetirse el sintoma; se mantiene el HUD debug por si vuelve.

### 3I. Fondos `bg_*`/`fg_*` y tema por area (subfase propia, tras 3F)
- [x] 3I.1 Tema por area al cambiar de `Area`: `PlayScene.syncArea` recalcula el grupo con `themeFor(skin, nivel+area, tipo)` y recolorea (1-1 area b = subterraneo, cielo negro). Verificado en el navegador.
- [~] 3I.2 Fondos `bg_*`/`fg_*`: el skin NES (0) solo usa rellenos planos de color (ya cubiertos por el cielo del tema, `applySky`); los fondos con parallax (`BackgroundInfo.addBg`, velocidades 0 / .25 / .525 / .8 / 1) son de los demas skins y se **difieren a la Fase 7** (skins/personajes) junto con 2C.4.
- [x] 3I.3 Fondos sin parallax (L19): capas fijas en pantalla (`NO_SCROLL`) y que se mueven con el nivel (`REG_SCROLL`), `bg_*` y `fg_*`, de todas las skins (`tools/extract_backgrounds.py`, `graphics/backgrounds.ts`, `BackgroundView`). Quedan en 3I.2 solo las capas con parallax y las animadas.
- [ ] 3I.4 Recoloreado Game Boy de fondos y sprites (el original usa una paleta propia en modo GB, `GraphicsManager`): diferido a la **Fase 7** (3I.2 pasa a la Fase 10) (skins). No esta implementado.

### 3H. Plataformas y resortes
- [x] 3H.1 `movingPlatform` (`type`, `width`), poleas (`pullyRope*`), resortes (`springRed`/`springGreen`). Ver L10 (cuerda de poleas aproximada; lados del resorte no bloquean).
- [~] 3H.2 Canones/Bill Blaster: el suelo ya se dibuja; los proyectiles/spawners se dejan para la Fase 4.

## 4. Fuera de alcance de la Fase 3
Enemigos, jefes (`bowserBridge`, `bowserAxe`), proyectiles y bolas de fuego (Fase 4); audio (Fase 5); menus, seleccion de personaje y HUD final (Fase 6); otros personajes (Fase 7).

## 5. Dependencias y riesgos
- 3A es requisito de todo. 3B -> 3D (los items salen de bloques). 3F depende de 3A y desbloquea 2C.3/2C.4. 3G (en la misma area) depende solo de 3C (estado de partida); `HW_AREA` en otra area necesita 3F. 3I depende de 3F.
- Riesgo: mucha logica de `Level.as` (3879 lineas) esta entrelazada; se portara por sistemas con pruebas por cada uno y se documentara la fuente AS3.
- Riesgo: sin enemigos, algunos niveles no son comprobables de punta a punta; se usara `?debug&col=N` y niveles de prueba.
- Riesgo: la mezcla de skins y paletas (efectos de estrella/fuego) exige la parte de paletas de personaje diferida.

## 6. Preguntas y respuestas (usuario, 2026-12-01)
Respuestas: 1 Si (hongo/1UP/flor en la 3, el resto en la 4). 2 Si (3G antes de 3F). 3 Interruptor HUD sencillo <-> depuracion. 4 Subfase propia (3I). 5 Selector minimo. 6 Si (video corto por subfase). 7 Ver `I18N.md` (decidido).

Texto original de las preguntas:
1. **Alcance de pickups:** ¿hongo, 1UP y flor de fuego en la Fase 3 y todo lo demas (estrella, veneno, reloj, martillo, atomo, abeja, ala, conejo) en la Fase 4? ¿O prefieres otros?
2. **Orden:** ¿checkpoints (3G) antes de tuberias/areas (3F)? Las reapariciones raras que viste apuntan a que el estado de partida y los checkpoints se prioricen; pero `HW_AREA` necesita el cambio de area.
3. **HUD y estado de partida:** ¿solo depuracion en la Fase 3 y el HUD real en la Fase 6, o un HUD sencillo (monedas, puntos, tiempo, vidas) ya en la 3?
4. **Fondos `bg_*` y tema por area:** ¿en 3F (propuesto) o como subfase propia antes?
5. **Dificultad:** ¿selector minimo (debug) en la 3 o esperar a los menus?
6. **Pruebas:** ¿te sirve que grabe un video corto por subfase, o prefieres probar tu primero?
7. **Idioma / traducciones:** ver [`I18N.md`](../../architecture/I18N.md) (propuesta de en que fase hacerlo).


## Pruebas del usuario (2026-12-03) y correcciones
Resultado de la primera tanda de pruebas en Brave. Detalle de causas en `PHASE3_LOG.md`.
- Reinicio de escena roto (D, fin de nivel): corregido (L1).
- Trozos de ladrillo: ahora usan el clip real `BrickPiece` (L2).
- Tuberias: animacion de caminar en las horizontales (L3); la velocidad (50 px/s) coincide con el AS3, pendiente de confirmar con el usuario.
- Salida de nivel y conversion de tiempo (L4); game over con pantalla y reinicio (L5); flor de fuego (L6).
- Segunda tanda (09:39): poses, plataformas de hongo, bandera de castillo, transicion a fuego, pose de lanzar (L7).
- Tercera tanda (22:16): tiles de 1-4, transiciones de fuego, bandera de castillo en areas revisitadas, parada en la salida (L8).
- Cuarta tanda (22:55): parpadeo de paleta en grande->fuego, bandera detras del castillo, derrape en el aire y salto agachado (L9).
