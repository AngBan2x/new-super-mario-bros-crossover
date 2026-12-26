# Fase 4: registro de problemas

Formato: sintoma, diagnostico, causa, solucion, verificacion, archivos. Se numera L1, L2, ...

## L1. Ciclo de animacion del Goomba y desaparicion de bolas de fuego (2026-12-10)
- **Sintoma (prueba en Brave):** el ciclo de caminar del Goomba no se parecia al original; las bolas de fuego desaparecian antes del borde de la pantalla.
- **Goomba, causa:** se usaba un reloj global (todos los Goombas en fase). En el original (`Level.renderLsr`, `MCAnimator.animate`, `Goomba.checkFrame`) cada objeto lleva **su propio** contador de frame: en cada tick del temporizador `ANIM_SLOW` (100 ms) avanza un frame (`walkStart` -> `walkEnd` -> `die`, que `checkFrame` devuelve a `walkStart` en el mismo tick), y solo mientras esta en pantalla (`AO_STG_DCT`) y el juego no esta congelado. Asi que cada Goomba empieza en `walkStart` al aparecer en pantalla, no van en fase entre si y se detienen al salir de ella.
- **Bolas de fuego, causa:** se quitaban tras recorrer 540 px desde donde se lanzaron (aproximacion de la Fase 3D). El original (`Projectile.checkDosSides`, `destroyOffScreen`) las destruye cuando **todo** su clip (68x48) queda fuera del escenario.
- **Solucion:** `Enemy.tickAnim` con contador propio sobre `World.time` (nuevo; solo avanza cuando el mundo no esta congelado); `Fireball` usa el borde de camara (`World.viewLeft`) y la mitad del ancho del clip; sin camara (pruebas) conserva el limite de 540 px.
- **Verificacion:** `tests/enemies.ts` (casos 10 y 11).
- **Archivos:** `core/enemies.ts`, `core/actors.ts`, `core/world.ts`, `graphics/actorsView.ts`.

## L2. Posicion del Goomba al morir volteado (2026-12-10)
- **Sintoma (video `goomba_dsede_abajo.mp4`):** el Goomba golpeado desde abajo se volteaba en su sitio; no se comportaba como el original.
- **Verificacion:** midiendo el video, el ciclo de caminar si coincide (cambio de frame cada ~6 frames a 60 fps = 100 ms).
- **Causa:** `Enemy.die` hace `scaleY = -1; ny -= height; y = ny`. Con `scaleY = -1` el sprite se refleja respecto a su origen (los pies) y luego se sube su altura (`height` = bitmap de 48 px), asi que el cuerpo volteado queda ~16 px **mas arriba** de donde estaba. Yo lo habia aproximado reflejando sobre el centro de la caja (en su sitio).
- **Solucion:** `Enemy.die` resta `BODY_HEIGHT` (48) a `y` y la vista refleja el sprite respecto al origen (`y - offY - h`). Las posiciones de puntos y `StarBurst` se calculan antes del desplazamiento, como en el original.
- **Verificacion:** `tests/enemies.ts` caso 9 (el Goomba muerto sube 48 px de golpe).
- **Archivos:** `core/enemies.ts`, `graphics/actorsView.ts`.

## L3. Periodo real de los timers de 100 ms: 133 ms, no 100 (2026-12-11)
- **Sintoma (videos `goombas_en_1-1.mp4` vs `goombas_en_1-1_original.mp4`, mismo lienzo 768 px = escala x1.5):** "los Goombas caminan muy rapido, se mueven muy lento".
- **Medicion:** seguimiento cuadro a cuadro del primer Goomba. Velocidad horizontal: original ~67 px/s, port ~64 px/s (esperado 65: `ENEMY_WALK_SPEED_NORMAL`; los 90 solo con el ajuste `EnemySpeed.Fast`, que por defecto es Normal) -> **iguales**. Cambio de frame de caminar: original cada **8** frames @60 fps (133 ms), port cada 6 (100 ms) -> **el port animaba 33% mas rapido**. (L1/L2 decian que coincidia: se comparo contra el valor esperado, no contra el original.)
- **Causa:** `DEL_SLOW = 100 ms` es exactamente 3 frames de 30 fps. `CustomTimer` rearma el Timer al despachar el evento (siempre algo despues del limite de frame), asi que un retardo multiplo exacto de 2+ frames pierde ese limite y espera uno mas: 4 frames. Un retardo de 1 frame (`DEL_FAST`) sigue disparando cada frame (la duracion del `StarBurst` en el original, ~200 ms, lo confirma). `ceil(100/33.33) = 3` era la formula incorrecta para ese caso.
- **Solucion:** `timerPeriod` suma un frame cuando el retardo es multiplo exacto de >= 2 frames (solo afecta a `DEL.SLOW`: Goomba, mushroom de 1UP/vida). `timerPeriodIdeal` conserva la formula anterior y la sigue usando `walkFrameTime` de Mario (sin remedir; el ciclo de caminar de Mario no ha sido objetado).
- **Muerte al golpear desde abajo:** el codigo (`Enemy.die`: vx +-100 alejandose del jugador, vy -200, `ny -= height`, gravedad 1400, sin colisiones) ya coincide con el original; no se cambio nada. Pendiente de confirmacion visual del usuario.
- **Verificacion:** `tests/timing.ts` (SLOW = 4 frames) y `tests/enemies.ts` caso 10 (cambio de frame cada ~8 pasos a 60 Hz).
- **Archivos:** `core/animTiming.ts`, `graphics/marioSprite.ts`.

## L4. Podoboo parpadeante, bolas de barra muy rapidas, piranha al salir de tuberia (2026-12-19)
- **Sintomas (videos del usuario):** los podoboos parpadean todo el salto; las bolas de las barras de fuego se animan mal y muy rapido; al salir de una tuberia con piranha, esta sube y daña a Mario.
- **Causas:** (1) `LavaFireBall.checkFrame` vuelve a `start` al pasar `end`, asi que el 4º frame nunca se muestra; yo ciclaba 4. (2) Igual en `FireBarChild` (`end` repite el frame 3 y se reinicia: ciclo de 4) y yo usaba el timer FAST; ahora SLOW (no verificado contra el original, ajustar si sigue mal). (3) Al cambiar de area el mundo nuevo tenia `playerX/Y = 0` hasta el paso siguiente, y la piranha veia a Mario lejos y subia; ahora la posicion del jugador se fija despues de `stepTransfer`.
- **Archivos:** `graphics/actorsView.ts`, `core/game.ts`, `tests/hazards.ts` (caso 9).

## L5. Artefactos tenues alrededor de las bolas de la barra (2026-12-19)
- **Sintoma (video `barra_port.mp4`, ampliado):** manchas rojas dispersas alrededor de cada bola mientras la barra gira.
- **Causa:** cada bola era un cuadro crudo de la hoja de sprites rotado; en ciertos angulos los bordes del cuadro muestrean las celdas vecinas de la hoja.
- **Intento descartado:** dejar de rotar las bolas (quita los artefactos pero no es 1:1: en SMBC los sprites rotan con la barra).
- **Solucion:** cada cuadro se copia a un canvas propio con 8 px de margen transparente y se rota alrededor del origen del clip. Verificado con capturas a varios angulos. Archivo: `graphics/actorsView.ts`.

## L6. Cheeps nadadores "en el cielo" en 2-3 (2026-12-19)
- **Sintoma:** al empezar 2-3 aparecian cheeps rojos o verdes (al azar) en el aire, antes de entrar en la zona de Cheeps voladores.
- **Causa:** `makeEnemy` detectaba Cheeps con `name.includes('Cheep')`, que tambien coincide con los marcadores `flyingCheepStart/End`; cada marcador creaba un Cheep nadador (con la moneda rojo/verde).
- **Solucion:** solo nombres que empiezan por `enemyCheep` / `enemyBlooper`. Test en `tests/swimmers.ts` (caso 7).

## L7. Lakitu: rebote al ir pegado al borde derecho (2026-12-19) - diferencia conocida
- **Sintoma (videos `4-1_port.mp4` vs `4-1_smbc.mp4`):** con Mario corriendo a la derecha, el Lakitu del original rebota ligeramente; el del port queda fijo.
- **Medicion (60 fps, centroide del contorno verde de la cara):** balanceo (60-390 px, medio periodo ~2.4 s), altura (y~98, 132 al lanzar) y fijacion en x~449 coinciden. Pegado al borde: original oscila 449-457 px (saltos de 2-7 px de 1-3 cuadros, +-1 px vertical); port 448.7 +-0.5.
- **Analisis:** la logica de `Lakitu.as` (recorte de borde, `vxMax = player.vx + 100`, aceleracion) coincide con `lakitu.ts`; `fx` solo lo usa Sophia. Una simulacion con Mario alternando caminar/correr solo da un desfase fijo. Hipotesis (no verificada): el original corre a 30 fps con velocidades de Mario irregulares; el port, a 60 Hz con camara perfectamente ligada a Mario.
- **Decision (usuario):** se deja como diferencia conocida; 4D cerrada. Sin cambios de codigo.

## L8. 4E: canones olvidados, parabola del martillo y salto al pisar (2026-12-20)
- **Canones:** se creyo que el mapa no tenia canones porque se busco el nombre `Canon`; son `groundBillBlasterTop/Middle/Bottom`. Se portaron (`Canon`, `CanonSmoke`).
- **Parabola del martillo:** nacia a 1,2 x 98 px sobre los pies; el `height` real del Hammer Bro es su arte (48 px; el recorte de 98 px es casi todo vacio), asi que nace a ~58 px. Lakitu usaba tambien 98 (ahora 48).
- **Pisotear un Bullet Bill:** en el original el cuerpo volteado se eleva ~30 px, no 48 (medido cuadro a cuadro en el video; el sprite negro mide 28 px). Ahora `bodyHeight() = 30`.
- **Leccion:** el `height` de un clip no es siempre la altura del recorte del atlas; hay que contrastarlo con el video del original.
- **Grafico del Top del blaster:** el tile `groundBillBlasterTop` no esta en `SimpleGroundMc` (solo Middle y Bottom); es un objeto `Canon` con el clip `CanonMc`. `levelView` lo dibuja ahora con ese clip (antes no se dibujaba la parte superior).
- **Bala de canon delante de los tiles:** el AS3 pone `behindGround` en las balas de canon, pero el original las dibuja delante de los tiles normales y solo detras del blaster (usuario). Profundidad `behindBlaster` (3.5) entre bloques (3) y tiles del blaster (3.6); la profundidad se actualiza al cruzar 1 tile.

## L9. 4F.1 Bowser: aproximaciones (2026-12-20)
- Los temporizadores de Bowser (fuego, salto, martillo) corren siempre mientras vive, no solo cuando esta cerca de la camara: el fuego fuera de pantalla (zona `bowserFireBallStart`) necesita que corran con Bowser lejos. La fisica y el movimiento si solo corren con Bowser activo.
- `onScreen` del AS3 se aproxima con "su sprite (64 px) toca los 512 px visibles".
- `BowserFakeMc` no tiene frames `die_N` sino `die`; el AS3 pide `die_4`. Se muestra el frame 15 (cuerpo revelado). **Sin verificar contra el original.**
- `sy = 400` de Bowser se interpreto como velocidad maxima de caida.
- Los objetos `poorBowserFighter` se ocultan para Mario en `parseLevel` (antes aparecian bloques de hongo de mas en 4-4, 6-4, 7-4 y 8-4).
- Camara de la arena, musica de jefe, puente/hacha: 4F.2.

## L10. Paletas de enemigos por tema (2026-12-20)
- **Sintoma:** el Blooper salia rosa oscuro en todos los niveles; en el original es blanco en el agua. Causa: la hoja de enemigos nunca se recoloreaba (solo tema y mapa).
- **Solucion:** `tools/extract_themes.py` extrae `ENEMY_INFO_ARR` (+ ids de `EnemyInfo.as`) a `web/src/data/enemyItems.json`; `recolorEnemySheet` (graphics/recolor.ts) aplica la fila de paleta `THEME_TYPE.ENEMY` del tema/set del nivel; `PlayScene.applyEnemyPalette` lo hace en cada cambio de grupo. Esto adelanta la parte principal de 4I (Goomba/Koopa/Hammer Bro azules o grises segun tema); falta revisar enemigo por enemigo y la limpieza al salir de tuberias.

## L11. Feedback de prueba de 4F.1: salto, camara, crecer bajo techo (2026-12-20)
- **Salto de Bowser muy bajo:** `Bowser.as` no fija `gravity`, asi que usa el valor por defecto de `AnimatedObject` (500), no 1400 como el Goomba. Con `jumpPwr` 280 el salto es de ~78 px. Corregido; se elimina `vyMax = 400` (el `sy = 400` del AS3 es un campo sin uso, correccion de la interpretacion de L9).
- **Camara de la arena (`core/camera.ts`, `BossCamera`):** portada la logica de `Level.scrollScreen`. Con Bowser en pantalla la camara avanza sola a 150 px/s mientras Mario este a la derecha de x=51,2 (Mario puede moverse entre 51,2 y 504), hasta `axe.x + 16 + 8 - 512`. Tras tocar el hacha (`keepPlayerOnRight`) Mario se mantiene cerca del borde derecho (`512 - ancho/2 - 8`). Sin Bowser ni hacha se mantiene la camara de siempre (centrada y solo hacia delante). Pendiente: retroceso de la camara al irse Bowser y el scroll de salida a 150 px/s.
- **Mario atrapado al crecer bajo un techo:** el original desplaza a Mario 3 px/frame contra su direccion hasta liberarlo; en el port acababa aplastado contra la pared izquierda de la camara. Correccion propia: si crece en el aire con la cabeza dentro del techo, primero baja (hasta 32 px) si hay hueco debajo; si no, se usa el desplazamiento original.
- **Sin resolver (a la espera de mas evidencia):** frecuencia de martillos y animacion de bolas de fuego (los videos no permiten medir con fiabilidad), y el desplazamiento vertical de enemigos al morir: la comparacion de celdas del atlas (48/98 px) con `bodyHeight` coincide para Goomba/Koopa; hace falta un video donde se vea una muerte concreta.

## L12. Puente, cadena, hacha con Bowser y camara fija al morir (2026-12-21)
- **Camara fija al morir Bowser:** `Level.screenMaxRightScroll` limita la camara a `axe.x + 16 + 8 - 512` mientras el hacha exista, tambien sin Bowser en pantalla. El port solo aplicaba el limite en la arena; ahora se aplica siempre que haya hacha (`PlayScene`).
- **Secuencia del hacha con Bowser vivo** (`Game`, etapa `bridge`): Mario se congela (`freezePlayer`), desaparece la cadena (`bridgeChain`), las piezas del puente se rompen de derecha (hacha) a izquierda, una por tick del temporizador (75 ms; el port lo redondea a fotogramas de 30 fps = 100 ms) con la animacion `BowserBridgeMc` 1..9 a 50 ms por fotograma; el hacha muestra su fotograma `hitStart`. Bowser (`breakBridgeStart/Inc/End`) se queda flotando alternando los fotogramas 11/12 (sin IA, intocable) y cae al terminar la ultima pieza; despues Mario recoge el hacha (etapa `axe` de siempre).
- **Camara tras el hacha:** Mario se mantiene cerca del borde derecho; en la salida `rightScrollPos` baja a 150 px/s hasta 256 y solo entonces aparece el texto de agradecimiento (`exitCameraDone`).
- **Musica de jefe:** movida a la fase de sonidos (decision del usuario, 2026-12-21); no se hace en 4F.
- **Muerte de enemigos (video 1-2):** el Goomba volteado coincide con la formula del original (`ny -= height`, celda de 48 px); sin evidencia de error medible, queda abierto hasta tener otro caso concreto.
- Pruebas: `tests/bridge.ts`, `tests/camera.ts`.

## L13. Correcciones de camara tras la prueba de L12 (2026-12-21)
- **Hacha cortada al entrar Bowser:** `screenMaxRightScroll` usa `bowserAxe.x + width/2 + 8 - 512` con `x` en el centro del hacha; el port usaba el borde izquierdo de la celda (faltaban 16 px). Corregido: `axe.x + 16 + 16 + 8 - 512`.
- **Camara general (`core/camera.ts`):** `BossCamera` pasa a portar todo `Level.scrollScreen`. Con la pared invisible activada (`screenScrollsLeft` falso) la camara solo avanza y Mario la empuja en x=240 (`DEFAULT_RIGHT_SCROLL_POS_NO_LEFT_SCROLL`, antes 256) y no hay desplazamiento automatico en la arena; con la pared desactivada la camara centra a Mario en 256 en ambos sentidos (acotada a [0, final]) y la arena avanza sola a 150 px/s. Al irse Bowser la camara re-centra a Mario suavemente (`playerUncentered`). El limite del hacha aplica siempre. Mientras cae, Bowser sigue contando como presente.
- **Puente:** una pieza cada 75 ms exactos (sin redondeo a 30 fps), por peticion del usuario.
- **Pendiente:** la velocidad de la camara al final (el usuario pide que coincida con la de Mario; el original usa 150 px/s en el deslizamiento de salida y Mario camina a 175 px/s): sin medir aun.

## L14. Empujon de la camara al frenar Mario en la salida (2026-12-21)
- Causa: el port activaba el deslizamiento de salida (`rightScrollPos -= 150*dt`) en cuanto empezaba la etapa `exit`, aunque Mario aun se desacelerara; la camara sumaba su velocidad a la de Mario y daba un empujon momentaneo. El original solo desliza con `player.touchedExit && player.vx == 0` y, mientras Mario aun se mueve, la camara solo lo sigue a su misma velocidad. Corregido en `PlayScene` (`atExit` exige `vx === 0`): el movimiento es continuo (Mario a su velocidad, luego 150 px/s).

## L15. Camara de salida continua y retroceso suave tras Bowser (2026-12-21)
- **Salida:** decision del usuario (prevalece sobre el original, que desliza a 150 px/s solo tras detenerse Mario): la camara conserva la velocidad con que seguia a Mario (su velocidad de caminata) hasta dejarlo centrado, frene o no Mario. `BossCamera` recuerda `walkSpeed` y, en la etapa de salida, avanza a esa velocidad constante; `exitDone` al centrarlo (o al llegar al limite del mapa). Prueba en `tests/camera.ts`.
- **Retroceso brusco al volver sin Bowser:** `PlayScene` llamaba `bossCam.reset()` en cada fotograma fuera de la secuencia del hacha, borrando el estado `playerUncentered`/`leftScrollPos` que da el retroceso suave (150 px/s). El reset ahora solo ocurre al crear/reiniciar/teletransportar.

## L16. Camara brusca tras el hacha con la pared activada (2026-12-21)
- Con la pared (`screenScrollsLeft` falso) `scrollScreen` fuerza `rightScrollPos = 240` tambien tras el hacha, asi que la camara saltaba de golpe (Mario estaba hacia x=450 en pantalla). Decision del usuario: tras el hacha se usa el mismo seguimiento por el borde derecho que sin pared; el 240 solo aplica fuera de esa secuencia. El destino final de la camara de salida con pared sigue siendo Mario en x=240. Prueba en `tests/camera.ts`.

## L17. 4G.1 Estrella y poder de estrella (2026-12-21)
- **Pickup `star`** (`core/pickups.ts`, `Star.as`): sale del bloque como los demas, camina a 120 px/s, rebota con vy -500 cada vez que pisa el suelo, gravedad 1400 sin tope de caida, da la vuelta en paredes y se detiene en techos; caja 28x31 (`StarMc`). Animacion de 4 fotogramas al ritmo FAST (el quinto vuelve al primero). No salta cuando se golpea el bloque de debajo. Da 1000 puntos.
- **Poder de estrella en Mario** (`Character.activateStarPwr`): 9,5 s de parpadeo rapido de paleta, 1,2 s de parpadeo lento y 1,3 s mas hasta terminar (12 s en total); mientras dura, `hit()` no hace dano (enemigos, proyectiles, barras de fuego), tocar un enemigo lo mata con `scoreStar` y `StarBurst` por cualquier lado, y morir lo termina. El parpadeo usa la fila de paleta 3 de la hoja de personajes (`MARIO_STAR_ITEM`); verificado en captura.
- **Pendiente de 4G:** sonido/musica de la estrella (fase de sonidos), icono de mejora en la interfaz (`updateUpgIcons`), bolas de fuego infinitas con estrella (`starPwr` en `Character`, sin comprobar con el jugador de fuego), y el resto de pickups.

## L18. 4G.2 Hongo venenoso, reloj, atomo y abeja de Hudson (2026-12-21)
- **Hongo venenoso** (`Mushroom.ST_POISON`): igual que el hongo (camina, rebota, mismos tiempos) con los fotogramas 5-9 de `MushroomMc`; al tocarlo no da puntos y Mario recibe dano (`Character.hitPickup` -> `takeDamage`), salvo con poder de estrella.
- **Reloj** (`Clock.as`): +100 de tiempo (`TIME_TO_ADD`) y 1000 puntos. **Atomo** (`Atom.as`): 1000 puntos y `Level.killAllEnemiesOnScreen`: cada enemigo vivo en pantalla da su `scoreStar` y muere (sin StarBurst); `Game.viewLeft` lo fija la escena. **Abeja de Hudson**: 8000 puntos. Los tres son estaticos (no caminan), caja 31x31, animacion de 4 fotogramas a ritmo MODERATE.
- **Pendiente de 4G:** ala (activa nivel de agua + temporizador; necesita la fisica de nado de Mario), martillo (`HammerWeapon`), Exploding Rabbit (1 uso en los niveles), sonidos (fase de sonidos), icono de mejora en la interfaz. Esos items siguen sin aparecer (el bloque se gasta igual).

## L19. Pickups aplazados de 4G (2026-12-22)
- **Ala:** `forceWaterLevel` + temporizador de ala; depende de la fisica de nado de Mario (fase aparte). **Martillo:** `HammerWeapon` no define `mainAnimTmr`, por lo que el ritmo con que alterna los fotogramas `above`/`side` no esta claro en el codigo; ademas depende de reglas de dano por propiedades (`PR_PIERCE_AGG` 11). Hay que verificarlo contra el juego original antes de portarlo. **Exploding Rabbit:** 1 solo uso en los niveles (`fullyPowerup`). Se aplazan para no inventar comportamiento; los bloques siguen gastandose sin soltar nada.

## L20. Piranhas se reinician al volver a un area (2026-12-22)
- Al salir de una tuberia y volver a un area ya visitada, la planta piraña seguia en su ciclo (podia estar fuera del tubo y danar a Mario al salir). En el original `Level.rebuildLevel` llama `rearm()` a cada objeto, y `PiranhaGreen.rearm` la deja en estado `below`, dentro del tubo (`y = inY`), `readyToRise = true`, `vy = 0` y el temporizador de espera reiniciado. `Piranha.rearm()` lo reproduce y `Game.changeArea` lo aplica a las pirañas de un area que se vuelve a entrar.

## L21. 4H Enredaderas (2026-12-22)
- **Liana de bloque** (`Vine.as`, `core/vine.ts`): sale por detras del ladrillo a 60 px/s y anade un segmento de 32 px cada vez que la cabeza sube lo que mide la liana, hasta quedar 2 casillas sobre el borde superior de la pantalla; siempre dibujada detras del suelo, 4 fotogramas a ritmo SLOWEST. Solo se puede agarrar con los pies a la altura del bloque o por encima (`yStart`). Datos: 7 ladrillos en 2-1, 3-1 (dos, segun dificultad), 4-2, 5-2 y 6-2 (dos), con `pTransDest`.
- **Mario en la liana** (`Character.getOnVine/checkVineBtns/checkVinePosition`): fase `vine`, centrado en la liana, sube/baja a 130 px/s con arriba/abajo (nueva tecla `up`; el salto sigue en Espacio/flecha arriba), quieto sin entrada. Izquierda/derecha solo suelta la liana tras haberlas soltado (`exitVine`). Por debajo de 2 casillas del borde superior entra el modo de observacion (`watch`: sin control, sube solo; el reloj se detiene) y al salir completamente de la pantalla pasa al area `pTransDest`. Limite inferior: 2 casillas sobre el borde de abajo mientras hay control. Fotogramas `climbStart`/`climbEnd` alternando a ritmo SLOW mientras se mueve.
- **Llegada** (`vineStart` en el area de destino, fila 14, col 4): la liana crece desde el borde inferior hasta 5 casillas con Mario oculto debajo; al terminar Mario aparece y trepa solo hasta el final, se baja a la derecha (+5 px) y recupera el control.
- **Pendiente:** sonido de la liana (fase de sonidos), color azul (el atlas solo trae el verde), mundos sin datos de destino y volver desde el area de destino.

## L22. 4I Limpieza de enemigos al salir de una tuberia y paletas (2026-12-22)
- `Level.changePlayerLoc` termina con `destroyNearbyEnemies(true)`: al aparecer en el extremo de una tuberia o de un foso de transferencia se eliminan los enemigos a menos de 6 casillas (`HW_ENEMY_REMOVAL_DIST`) salvo plantas piraña. `Game.changeArea` lo aplica (el punto medio ya lo hacia). Test en `tests/pipes.ts`.
- **Paletas por tema:** ya se resuelven con `recolorEnemySheet` para todos los enemigos (comprobado: Goomba azul-verdoso en subsuelo, gris en castillo, marron en superficie); no queda trabajo propio.
- **Liana azul:** el color solo se elige con `fLab` (`...Blue`) y no hay ni un solo caso en `levelDataSmb.xml` (7 lianas, todas sin color); `VineSegment` tiene comentado el `gotoAndStop(color)` y el atlas solo tiene el fotograma `green`. El azul, si existe, llega por la paleta de tema del mapa (`Vine` esta marcado `recolor`). No hay arte azul que recuperar.

## L23. 4G.3 Conejo explosivo, martillo y ala (2026-12-22)
- **Exploding Rabbit** (`fullyPowerup`, modo clasico): hongo + flor de fuego a la vez (chico -> grande con fuego, grande -> fuego), 1000 puntos.
- **Martillo** (`HammerPickup` + `HammerWeapon`, `core/hammer.ts`): 1000 puntos; el arma sigue a Mario 10 s alternando el fotograma `above` (sobre la cabeza, x = nx, y = hTop) y `side` (delante, y = hBot - 16, espejado segun hacia donde mira) y mata a todo enemigo que toca (dano `int.MAX/4`, puntos de ataque + StarBurst). Sigue a Mario entre areas, se acaba con su muerte y recoger otro martillo reinicia el arma. **Suposicion:** el original no define temporizador de animacion para el arma; la alternancia va a ritmo FAST (comprobar contra el juego).
- **Ala** (`Wing`): 1000 puntos y temporizador de 10 s (`Character.WING_TIMER_DURATION`, `Game.wingTime`). **Efecto basico:** todavia no hay fisica de nado, asi que `forceWaterLevel` aun no cambia el movimiento de Mario; cuando se porte el nado solo habra que leer `wingTime > 0`.
- Con esto todos los `ContainedItem` de `levelDataSmb.xml` generan su pickup. `tests/pickups3.ts`; `tests/pickups.ts` usa ahora un item inexistente para comprobar que un item no soportado gasta el bloque.

## L24. Cambio de skin que podia quedarse bloqueado (2026-12-22)
- **Sintoma (usuario):** no se podia cambiar de skin y se quedaba en el de SMB NES.
- **Diagnostico:** la tecla N (skin siguiente) es solo de depuracion (`npm run dev` o `?debug`); con todas las hojas presentes cambia bien de 0 a 15 y vuelve a 0, y el skin se conserva al morir y al cambiar de dificultad (comprobado con Playwright). Si faltaba el archivo de alguna hoja del skin, `useSkin` fallaba en silencio con `loadingSkin = true` para siempre (selector bloqueado) y N siempre reintentaba el mismo skin.
- **Solucion:** `useSkin` captura el error, desbloquea y avisa por consola (`[smbc] skin N ...`); N avanza un cursor propio, asi que un skin que no carga se salta. `window.__smbc` expone `skin` y `loadingSkin`. Sigue sin haber selector de skin para el jugador (Fase 6).
- **Verificacion:** probado quitando `BmdInfo_Mario002.png`: 0 -> 1 -> (2 falla, se queda en 1) -> 3 -> 4.

## L25. Estrella, caparazon y parakoopa (2026-12-22)
- **Bola de fuego con estrella:** las bolas usan la hoja `mario`, que el destello de estrella recolorea. Ahora hay una copia propia (`sheet2x:mariofx`, `Atlas.fxSprite`) con la columna de fuego de la paleta del personaje; no cambia con los destellos.
- **Caparazon pateado:** `KoopaGreen.kickShell` anade `HT_CHARACTER` a sus tipos, y `Level` empareja dos objetos solo si ambos se prueban entre si; por eso un caparazon pateado alcanza tambien a los enemigos que ignoran a los demas (pirana, Blooper, Cheep, Bullet Bill, Lakitu, Hammer Bro y Bowser) y `enemy.die()` los mata sin resistencia. En reposo no los toca. `tests/shell.ts`.
- **Parakoopa que empuja un caparazon (sin cambios):** segun el codigo, el original hace lo mismo: el caparazon en reposo sigue siendo `HT_ENEMY` y `Enemy.shiftHit` mueve a ambos la mitad de la penetracion. Los voladores con trayectoria fija siguen avanzando y lo arrastran. Pendiente de comparar con el juego original.
- **Ala:** es intencional que no haga nada visible: solo hay temporizador (L23); el efecto requiere la fisica de nado.

## L26. Ritmo del martillo (2026-12-23)
- **Problema:** en el port el arma alternaba `above`/`side` cada 33 ms (30 cambios por segundo); se veia como un parpadeo.
- **Causa:** se habia supuesto que `HammerWeapon` no tenia temporizador. Si lo tiene: hereda el `mainAnimTmr = ANIM_SLOW_TMR` (100 ms) de `CustomMovieClip`, y su `animate` marca el cambio en cada tick.
- **Solucion:** `DEL.SLOW` (periodo efectivo 133 ms). Prueba en `tests/pickups3.ts`.
- **Niveles con martillo:** LostLevels 2-1 (area c), 2-2, 4-2, 6-1, 11-1 y 13-1 (solo dificil); Special 3-4 y 5-1 (todas), 4-2 (area c) y 7-4 (area c) (solo dificil). Smb no tiene.

## L27. 4J Nado (2026-12-23)
Fuentes: `Character.as`, `MarioBase.as`, `PitVacuum.as`, `Level.setUpPitVacs`, `Bubble.as`, `Scenery.as`.
- **Fisica:** bajo el agua gravedad 350 y caida maxima 250; cada pulsacion de salto da una brazada (vy -200), sin altura variable; en el fondo se camina a 90 como maximo; nadando el maximo es la velocidad de caminar (175) y se puede girar en el aire.
- **Superficie:** con la cabeza a menos de 2 tiles del borde superior Mario sale del agua: gravedad 700, caida maxima 400 y no hay brazada.
- **Pozos:** cada casilla vacia de la fila inferior de un area de agua succiona a cualquier altura (600 px/s2 hacia abajo y 400 hacia el centro del pozo).
- **Sin pisoton:** bajo el agua tocar un enemigo hace dano.
- **Ala:** 10 s de agua forzada. **Rareza del original que se replica:** al terminar, la gravedad queda en 1400 (no 1500) hasta cambiar de area o perder una vida (`MarioBase.forceNonwaterStats`).
- **Graficos:** `swimStill` y `paddleSlow`/`paddleFast` (75 ms), burbujas (`BubbleMc`) y olas de superficie (`wavesDay` alterna el arte par/impar; antes no se dibujaban). No hace falta regenerar el atlas.
- **Pendiente:** sonido de la brazada (fase de sonidos).

## L28. 4I: hoja de enemigos de cada skin (2026-12-23)
- **Sintoma:** en SMB SNES los Goomba y Cheep eran los de NES y no salian las estrellas al golpear un enemigo.
- **Causa:** el puerto cargaba solo `BmdInfo_Enemy000.png` y lo recoloreaba con la paleta de la skin 0. El `StarBurst` esta programado, pero su dibujo en la hoja NES esta vacio.
- **Solucion:** `graphics/skinSheets.ts` anade `BmdInfo_EnemyNNN.png` a las hojas de cada skin (la 11 comparte bitmap con la 0) y se recolorea con la paleta y el tema de esa skin, como `GraphicsManager.recolorItems`. Prueba `tests/skinSheets.ts`; capturas con las skins 0, 1, 3, 10 y 11.
- **Nota:** el Blooper rosa de SMB SNES es el color del original (la paleta de agua no lo cambia). La skin 7 (`Invisible`) trae los enemigos vacios a proposito.

## L29. 4J: velo de agua por encima de los personajes (2026-12-23)
- **Sintoma:** en el original Mario y los enemigos se ven tenidos de azul bajo el agua (SMB SNES, SMB2 SNES); en el puerto no.
- **Causa:** las capas `fg` (`LevelForeground`) se dibujaban a profundidad 5, debajo de enemigos (6) y Mario (10).
- **Solucion:** `FG_DEPTH = 13` (`graphics/backgrounds.ts`): sobre enemigos, Mario y efectos, debajo del HUD.

## L30. 4K: enemigos que faltaban (2026-12-24)
Fuentes: `Barrel.as`, `Crab.as`, `Fly.as`, `FireEnemy.as`, `Icicle.as`, `SpikeTop.as`, `HealthValue`, `ScoreValue`, `BarrelSpawner.as`.
- **Barrel:** camina como un Goomba (4 fotogramas); sin pisoton, inmune al fuego; un golpe de bloque desde abajo lo hace rebotar.
- **SpikeTop:** camina hacia Mario al aterrizar; sin pisoton, inmune al fuego, rebota con el bloque.
- **Crab:** la primera bola de fuego o un golpe de bloque lo enfada (1.66 veces mas rapido, hacia Mario); la segunda bola lo mata.
- **Fly:** espera 150 ms en el suelo y salta hacia Mario (vy -240, gravedad 560); sin pisoton.
- **FireEnemy:** cada 250 ms elige izquierda, derecha o quieto; ninguna bola de fuego lo mata (la estrella si).
- **Icicle:** cuelga hasta que Mario esta a 3 tiles (o se golpea el ladrillo del que cuelga) y cae a traves de todo; no interactua con enemigos ni caparazones.
- **Donde:** en SMB y Lost Levels solo aparecen en dificultad dificil; en Special tambien en facil y normal.
- `barrelSpawner` esta en el codigo original pero ningun nivel lo usa: no se porto.

## L31. Observaciones tras 4K (2026-12-24)
- **Martillo al terminar el nivel:** seguia visible junto a la puerta. Ahora desaparece cuando Mario entra al castillo. En el AS3, `touchLevelExit` oculta a Mario y no destruye el `HammerWeapon`, asi que es un ajuste deliberado del puerto.
- **Caida de las Fly al morir:** caen con su gravedad de salto (560). Es igual que en el original (`Enemy.die` no restaura la gravedad): sin cambios.
- **`?debug&col=N`:** podia dejar a Mario dentro del suelo, sobre un enemigo o en un pozo. `core/debugStart.ts` busca el suelo mas bajo con dos celdas libres en la columna usable mas cercana (sin enemigos ni barras de fuego a 6 columnas). Pruebas `tests/debug_start.ts`.

## L32. Tocar el mastil limpia la pantalla (2026-12-25)
- `EventManager.touchedFlagPole` llama a `destroyAllEnemiesAndProjectilesOnScreen`: al tocar el mastil desaparecen, sin puntos, los enemigos y proyectiles en pantalla. El `HammerWeapon` es un proyectil, asi que desaparece en ese momento. **Corrige L31**, que decia que el original no lo eliminaba y lo quitaba en la puerta del castillo.

## L33. Mario herido no parpadea (2026-12-25)
- El puerto lo hacia parpadear cada 80 ms. En el AS3, Mario solo queda translucido (`TD_ALPHA` = .65) desde el golpe hasta que termina la invulnerabilidad; `flickerStart` solo lo llaman Samus y Mega Man (tenerlo presente al portarlos). Ahora tampoco parpadea y la transparencia incluye la animacion de encogerse. Prueba `tests/damage_alpha.ts`.

## L34. Corte entre las olas y el agua velada (2026-12-25)
- **Sintoma (SMB2 SNES, tambien SMB SNES):** el velo no tenia la superficie: corte duro entre las olas y el agua de abajo.
- **Original:** `Scenery.WATER_LAYERED_SKIN_NUM = [1, 13]` pone las olas de dia y la lava `inFrontOfEverything` del nivel. Por el codigo, el velo (`WaterHaze.MASK_RECT`, desde y=80) tampoco las tiene alli (no comprobado ejecutandolo).
- **Solucion:** las olas van delante de los personajes (como el original) y, por peticion del usuario, se les aplica encima el color superior del velo en modo screen (`graphics/levelView.ts`, `HAZE_TOP_COLOR`). Es un ajuste deliberado. Verificado con captura.

## L35. Cortes en la superficie del agua en otras skins (2026-12-26)
- **Sintoma:** en Super Mario World un corte bajo las olas; en SMB3 SNES no se veia superficie; en SMB SNES el ajuste de L34 creo un corte nuevo (las olas tenidas quedaban mas claras que el agua). Ese tinte no debio aplicarse a SMB SNES.
- **Causa:** faltaban las capas de fondo de agua (parallax y animadas), que estaban pendientes para la fase 10. Ademas `extract_atlas.py` omitia 15 clips animados (SymbolClass exporta el mismo sprite tambien como `BackgroundInfo_*`) y leia mal los PlaceObject3 con `HasImage` sin nombre de clase.
- **Solucion:** en areas de agua se dibujan ya las capas con parallax y las animadas (`backgroundLayers(..., atlas)`, `BackgroundView.update`); el atlas anota la imagen de cada clip de fondo (`bitmap`). `waveVeil`: solo SMB2 SNES tine las olas, con un color calculado para igualar el velo sobre las rocas de debajo. `WaterShiftingBg` se dibuja quieto (la distorsion sigue en la fase 10).
- **Requiere** volver a ejecutar `extract_atlas.py`. Verificado con capturas de las 16 skins en 2-2.

## L36. La bandera quedaba detras del asta al bajar (2026-12-26)
- **Causa:** la bandera y las celdas del asta compartian profundidad; las filas de abajo se crean despues y la tapaban.
- **Solucion:** la bandera va en `DEPTH.scenery + 0.2` (`graphics/levelView.ts`).
