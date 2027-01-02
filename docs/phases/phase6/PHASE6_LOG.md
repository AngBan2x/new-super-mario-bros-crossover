# Fase 6: registro de problemas

## L1. Fuentes, HUD e idioma (6A, 2026-12-28)
- **Fuentes:** como el original, son celdas de la hoja de interfaz del skin, recoloreadas con su paleta. El avance de cada letra lo marca el color que mide `FontChar.calcPos` (en la de menu es la sombra).
- **Acentos:** el original no trae acentos, ene ni apertura de interrogacion/exclamacion. Se componen: marcas dibujadas sobre la letra base y `?`/`!` invertidos (la sombra se redibuja).
- **Sin coma:** la fuente del HUD no la tiene; los mensajes que la usan la omiten. `tests/bitmapFont.ts` comprueba que cubre los dos idiomas.
- **Vidas:** el HUD del original no las muestra; salen antes de cada nivel (6B). Hasta entonces no se ven en pantalla.
- **Nombres:** algunos skins cambian el nombre del heroe y de la princesa (`core/names.ts`).
- **Idioma:** ingles por defecto; se cambia en el menu de pausa y se guarda en los ajustes.

## L2. Observaciones de la prueba de 6A (2026-12-28)
- **Todos los Bill Blasters del nivel disparaban a la vez** (error de la fase 4): `Canon` es un `Ground` y el original pausa su temporizador fuera de pantalla (`Ground.checkStgPos`: 3 tiles a la izquierda, 2 a la derecha). El port no lo hacia. Prueba en `tests/hammerbro.ts`.
- **Retrato del HUD:** se recolorea con la misma columna de paleta que Mario (normal o flor de fuego), como `MarioBase.setPowerState`; no parpadea con la estrella.
- **Fuentes:** `¿` y `¡` son `?` y `!` girados 180 grados y empiezan en la columna 1; la virgulilla de la ene se centra sobre la letra.
- **HUD de depuracion:** pasa debajo del HUD del juego.
- **Controles:** `↑` ya no salta. Se usan los botones del original (Z salta, X corre y dispara; `ButtonManager`), y se mantienen Espacio y Shift. Quieto con `↑`, Mario usa `standUp` (solo algunos skins lo dibujan distinto: 6 y, en grande, 11).
- **Pausa:** el texto de ayuda menciona tambien la tecla P.

## L3. Segunda ronda de 6A: acentos y color del texto por skin (2026-12-29)
- **Acentos del color del borde y virgulilla descentrada:** la composicion tomaba como color de la letra el primer pixel opaco, que en las fuentes con contorno (skins 1, 3, 4, 10) es el borde. Ahora el estilo se lee de la hoja: color de letra (el mas claro; en la de menu de SML2 el mas oscuro), borde oscuro si lo hay y si rodea la letra o solo la sombrea. Las marcas usan el color de la letra, llevan su propio borde y se centran sobre ella.
- **Color del texto en SML2:** el original dibuja los menus en una caja del color del skin (`MessageBox.changeBackgroundColor`, pixel 219,84 de la hoja); sus letras negras son para esa caja celeste. La pausa usa ahora la caja y el cursor de hongo. En la pantalla negra de game over, SML2 usa la coloracion clara (creditos). El marco de la caja llega con 6E.
- **Skin 7 (invisible):** sin HUD ni caja, como en el original.
- Revisadas las 16 skins con un render de todas sus letras compuestas.

## L4. Objetos de nivel segun el personaje (2026-12-29)
- **Sintoma:** en 7-1 habia una fila de ladrillos de mas (dos filas donde el original tiene una).
- **Causa:** `core/levelParser.ts` solo filtraba por dificultad. El original tambien decide por personaje (`Level.determineHelperVisibility` / `getPropertyVisibility`): `charHorz`, `charVert`, `BadSwimmer` y `WideCharacter`.
- **Solucion:** se portan las cuatro reglas (`ParseOptions.traits`). Mario y Luigi tienen todo en falso, asi que no salen los objetos marcados `charHorz=Show`, `charVert=Show` ni `BadSwimmer=Hide`, ni `WideCharacter=Show`. Los demas personajes pasaran sus rasgos en la fase 7.
- **Alcance (dificultad normal):** cambian 26 de los 33 niveles de SMB (2-4 en casi todos) y muchos de Lost Levels y Special, sobre todo plataformas y suelo de ayuda.
- **Prueba:** `tests/levelVisibility.ts`.

## L5. Power-up y pisoton en el mismo paso (2026-12-29)
- **Sintoma:** al tomar un power-up y pisar un enemigo a la vez, Mario recibia dano y perdia el power-up.
- **Causa:** `Game.step` cortaba el paso en cuanto `collect` congelaba el mundo, sin resolver el pisoton; al terminar de crecer, Mario ya estaba dentro del enemigo. El original resuelve todas las colisiones del fotograma antes de `freezeGame()`.
- **Solucion:** el paso en que se recoge el power-up resuelve igualmente los contactos.
- **Prueba:** `tests/pickupStomp.ts`.

## L6. HUD, pantalla de entradas y selector de niveles (2026-12-29)
- **TIEMPO pegado al borde:** la posicion del original es para "TIME". Un texto mas largo deja ahora 16 px de margen y el numero queda centrado debajo (desviacion deliberada por la traduccion).
- **Pantalla de entradas (debug):** muestra tambien la flecha arriba y traduce SALTO/CORRER (`t('input.jump')`, `t('input.run')`); el resto del HUD de depuracion sigue sin traducir.
- **Selector de niveles de la pausa:** la octava columna se salia de la caja. Ahora hay un mundo por fila (4 columnas) y las filas se encogen para que quepan los 13 mundos de Lost Levels.

## L7. Mundos A-D, 9-1 y HUD de depuracion (2026-12-29)
- **HUD mostraba "13-":** se cortaban los tres primeros caracteres del nivel. `levelLabel` (`core/names.ts`) muestra los mundos 10-13 como A-D en el HUD, el selector y la pantalla "WORLD".
- **9-1 de SMB:** es el mapa del selector de personajes; `selectableLevels` lo quita del selector y de la progresion (despues de 8-4 ya no se entra en 9-1). `?level=9-1` sigue sirviendo para depurar.
- **HUD de depuracion:** se traduce como el resto (decision del usuario; cambia la regla anterior).

## L8. Pantallas "WORLD x-y" y "TIME UP" (2026-12-29)
- Duran 2,5 s (campana de un personaje) y detienen la simulacion, sin musica. "WORLD x-y" sale al empezar cada nivel (inicio, muerte, tuberia de salto, nivel superado, continuar y selector); no al cambiar de area. "TIME UP" va antes de comprobar las vidas.
- Posiciones de `InformativeBlackScreen` leidas del SWF. El HUD muestra el tiempo total del nivel, como el original.
- La figura es el personaje de la skin con su estado (pequeno, grande o de fuego, con su paleta), centrado en (206, 232) como en el original (ver L10).
- Las traducciones van centradas donde queda el texto ingles.

## L9. Textos de las warp zones (2026-12-29)
- **Sintoma:** no salian "Welcome to Warp Zone!" ni los numeros de las tuberias.
- **Causa:** son objetos de decorado `sceneryText_*` cuyo clip esta vacio; el original les anade el texto al crearlos (`Scenery.as`) y el port no lo hacia.
- **Solucion:** `core/sceneryText.ts` da texto y posicion (numeros media casilla mas arriba) y `LevelView` lo escribe con la fuente del HUD. Traducido; el cambio de idioma reconstruye la vista. Prueba: `tests/sceneryText.ts`.

## L10. Figura de la pantalla "WORLD x-y" (2026-12-29)
- **Sintoma:** Mario salia unos 20 px mas abajo que en el original y siempre pequeno.
- **Causa:** se centraba el rectangulo completo del cuadro, que incluye margen transparente, y se forzaba el cuadro pequeno con paleta normal.
- **Solucion:** `core/spriteBounds.ts` calcula los limites de lo dibujado a partir del PNG (sin leer el canvas) y la figura usa el cuadro y la paleta del estado actual. Prueba: `tests/spriteBounds.ts`.

## L11. Titulo y menu de inicio (2026-12-30)
- Fondo: nivel 1-1 con Mario solo (`TitleLevel.gameLoop`/`checkForJump`): espera 5 s, camina a 110 px/s, salta paredes y pozos, no recibe dano; al acabar el nivel o caer, empieza otra vez (`core/titleDemo.ts`). Los recorridos grabados de los demas personajes llegan con ellos (Fase 7).
- Logo `TitleBmp` en y=60, centrado por lo dibujado (el cuadro trae margen transparente a la derecha); version en (16, abajo-26) hasta que a los 5,5 s aparece "Click screen or press any key to begin", parpadeando cada 0,5 s (`core/titleScreen.ts`).
- Cualquier tecla o clic abre el menu (`ButtonManager`); arriba/abajo, salto para elegir, ataque para cerrar. Caja con el marco `MessageBoxBackground` y el color de la skin, que crece desde el centro (`graphics/titleOverlay.ts`). Ese marco queda para reutilizar en 6E.
- Musica `TITLE_SCREEN` del juego de la skin (`extract_music.py` la incluye ahora como `title`). El navegador no deja sonar nada hasta la primera tecla.
- No portado: el mensaje "usa las flechas" al hacer clic con el menu abierto. La version mostrada es la del port (`package.json`).

## L12. El logo quedaba fijo y el recorrido llegaba hasta el castillo (2026-12-30)
- El logo y la version se anaden al nivel (`addChild`), asi que se van con la camara; solo el aviso y el menu quedan fijos en pantalla.
- `Character.flagDelayTmrLsr` marca el nivel del titulo como superado al soltarse del mastil: el recorrido reinicia ahi, sin caminar al castillo (`TitleDemo.over`).

## L13. Cartel del titulo (2026-12-30)
- `NewsTicker`: caja de 450x18 centrada en y=40, texto del menu que entra por la derecha a 75 px/s y se repite 10 px detras, recortado a la caja. No se reinicia cuando el recorrido vuelve a empezar (`core/newsTicker.ts`, `graphics/newsTicker.ts`).
- El original descargaba el texto de su web; el port muestra un credito fijo elegido por el usuario (`title.ticker`, en/es).

## L14. Opciones de nueva partida (2026-12-30)
- "new game" abre `NewGameOptionsMenu` (antes empezaba directamente): Map Set (Smb, Special, Lost Levels), Map Difficulty, More Settings, pantalla completa y Start Game. Salto o derecha: valor siguiente; izquierda: anterior; ataque: volver. Cada submenu es una caja nueva que crece.
- More Settings (modo clasico): Lives (1, 3, 5, 7, 10), Attack Strength (x0,66 a x3 sobre `int(dano)`; con Mario solo se nota en Bowser), When Hit, Piranhas (6 variantes; "All Pipes" pone una en cada boca sin piranha), Replace Goombas (Buzzy Beetle, Spiny, Spike Top) y Enemy Speed (65 o 90). El nivel del titulo fuerza piranhas y goombas normales, como `Level.buildLevel`.
- Los ajustes se guardan en `smbc.settings` (`pack`, `rules`). Special y Lost Levels se pueden elegir, pero su revision a fondo es de la Fase 9.
- La pantalla completa usa la del navegador, sin el aviso "como salir" del original.

## L15. Con la flor, un golpe no encogia a Mario como el original (2026-12-30)
- Causa: `Mario.hit` pasaba de fuego a chico. `Character.takeDamage` (clasico, "Previous State", por defecto) quita solo la flor: Mario sigue grande, con el destello de color y sin animacion de encoger (`MarioBase.takeDamageStart`). Corregido; la prueba de `tests/pickups.ts` afirmaba el comportamiento erroneo.

## L16. El titulo usaba las opciones de la partida y la D lo reiniciaba (2026-12-30)
- La D (depuracion, dificultad) no comprobaba la pantalla: en el titulo recargaba la escena sin el y empezaba la partida. Ahora en el titulo todas las teclas son del menu, y la D solo vale con depuracion y fuera de las pantallas negras.
- El fondo del titulo se construia con la dificultad elegida. `TitleLevel`/`Level.buildLevel` fuerzan SMB, NORMAL, "Some Pipes" y Goombas (`titleChoices`, `core/newGameMenu.ts`); la velocidad de enemigos no se fuerza, como en el original. Las opciones del menu no se reinician: el original solo las restablece al arrancar (`setDefaults`); el port las recuerda entre sesiones.

## L17. Los Buzzy Beetle que sustituian a los Goombas se veian como Koopas verdes (2026-12-31)
- Causa: `Koopa` elige el clip por el nombre de la celda, y la sustitucion dejaba `enemyGoomba`. La fabrica ahora crea el Beetle con nombre `enemyBeetle`; prueba del clip en `tests/rules.ts`.

## L18. Menu de pausa y opciones (2026-12-31)
- Igual que `MenuBox`: el cursor tambien se posa en las lineas en gris (no las salta) y el boton de pausa cierra desde cualquier pagina. La pagina de pausa recuerda la linea (`PauseMenu.lastIndex`).
- Anadidos del port: reiniciar nivel, FPS, frameskip, pared izquierda e idioma. La seleccion de nivel sigue siendo la rejilla del port y disponible sin truco hasta 6E.3.
- Sonido de moneda (normal/bajo/no): como el original, solo actua fuera de la pausa (los menus suenan a volumen normal).
- Textos en espanol: "Goomba será" y "Velocidad enemiga"; el ingles queda como en el original.

## L19. Ajustes tras probar 6E.1 (2026-12-31)
- Sonido de moneda: en juego si se aplicaba (medido: ganancia 0.55 / 0.25 / 0), pero los menus suenan siempre a volumen normal y el cambio no se oia al elegirlo. Anadido del port: al cambiar ese ajuste, el timbre suena ya con el volumen nuevo.
- "Volver" (y "cancelar") suenan a golpe de bloque, igual que la tecla de correr; tambien al salir de la rejilla de niveles.
- Elegir nivel conserva puntos, monedas, vidas y poder actuales. Reiniciar nivel vuelve a los de la entrada al nivel (`StatManager.startLevelStats`, `core/levelStats.ts`).

## L20. Skins (6E.2, 2026-12-31)
- Dos numeraciones: skins de mapa (17) y skins de Mario (16) no coinciden (mapa 7 es "invisible", Mario 7 es el de SMB2). La tecla N de depuracion cargaba la misma para ambos; ahora solo cambia el mapa.
- Cada parte usa su skin: tema y mapa (con su paleta), Mario, enemigos (con la paleta y el tema de su juego) e interfaz. Al azar: el mapa se sortea en cada carga de nivel; enemigos e interfaz tambien.
- Las elecciones se guardan en los ajustes (`validSkins` corrige valores imposibles). El titulo usa las guardadas; el original sortea un skin al arrancar, y eso no se porto.
- No portado: la caja de descripcion que desfila bajo la rejilla (`SkinDescriptionBox`) y el sonido propio del cursor de las rejillas (se usa el de los demas menus).
- En las rejillas, la tecla C es el boton especial del original (skin al azar).

## L21. Volumen de monedas en los menus y scroll clasico (2026-12-31)
- El ajuste "sonido de moneda" no se oia en los menus: el port copiaba que el original los hace sonar siempre a volumen normal. A peticion del usuario, ahora el ajuste vale en todas partes (incluido "no"). Sustituye lo dicho en L18 y L19.
- La opcion "pared izquierda" pasa a llamarse "scroll clasico" (`classic screen scroll`, en el original un truco de `CheatMenu`; `Cheats.classicScreenScroll`). El comportamiento ya era el mismo: activado, la camara solo avanza y empuja a Mario en x=240; desactivado, lo sigue en ambos sentidos. Sigue en Opciones > General y activado por defecto (decision anterior del usuario; en el original viene desactivado). La eleccion guardada como `leftWall` se conserva.

## L22. Moneda del HUD, cursor de SMW y nombres de las rejillas (2027-01-01)
- Moneda del HUD: el original salta los cuadros vacios del final de la animacion (`CoinSymbol.setUpStatics`); el port reproducia los cuatro y en SML2 la moneda desaparecia a ratos (igual en SMB SNES, un cuadro). Las monedas y bloques del nivel ya lo hacian.
- Cursor de SMW: la animacion del cursor usaba segundos donde el temporizador va en milisegundos y cambiaba de cuadro cada ~133 s. SMW tiene dos cuadros en blanco, asi que quedaba invisible varios minutos. Ahora parpadea como en el original. El mismo error dejaba quieto el marco de las rejillas.
- Rejilla de skins de mapa: el nombre de arriba es el del juego (`MapSkinMenu.generateTopText`), no la etiqueta corta del menu. Las lineas "skin de enemigos/interfaz" conservan la corta, como el original (`SkinNames`).

## L23. El demo sigue detras de las opciones del titulo (2027-01-01)
- El port congelaba la simulacion con cualquier menu abierto. En el original solo `pauseGame` detiene el nivel; las opciones del titulo no, y `TitleLevel` vuelve a empezar al terminar aunque esten abiertas (`allowRestart`).
- `PauseState.freezesWorld` distingue ambos casos. Al reiniciarse el demo, el menu abierto pasa a la escena nueva.

## L24. Muro derecho y animacion al volver de las opciones (2027-01-01)
- Se podia pasar del final del nivel y caer. Faltaba el muro de `Level.checkCollisions`: 6 px (`SCREEN_UNWALKABLE_BUFFER`) dentro del borde derecho del desplazamiento, que es el fin del nivel o, mientras esta el hacha, 8 px despues de ella. `Game` lo fija cada paso (`mario.wallRight`). La excepcion del original (seleccion de personajes) no esta portada.
- Al cerrar las opciones del titulo, el menu de inicio no volvia a crecer: `TitleScreen.optionsClosed`.

## L25. Trucos, primera tanda (2027-01-01)
- Como en el original: empiezan bloqueados (`? ? ?`, con su condicion al elegirlos), se desbloquean jugando o con el codigo, y "elegir nivel" solo sale en la pausa ya desbloqueado. `LevelSelectMenu` sustituye a la rejilla de niveles propia del port. El scroll clasico pasa de General a Trucos (sigue activado por defecto en el port).
- Con efecto: todo atraviesa, romper siempre, pozos elasticos, Hammer Bros malos, puntos medios extra, vidas y tiempo infinitos, invencible. En gris: los de otros personajes (Fase 7) y, hasta la segunda tanda, suelo de ladrillos, todos Hammer Bros y modo agua.
- `MenuBox` muestra 9 lineas y desplaza el resto.
- Diferencias: al ingresar el codigo no suena la musica de Contra; los contadores de desbloqueo se guardan en el navegador (no por partida, eso llega en 6G).

## L26. Observaciones de la primera tanda de trucos (2027-01-02)
- HUD y opciones en vivo: con el mundo congelado no se llamaba a `updateHud`; ahora cada cambio en el menu redibuja la escena (`redrawFrozen`).
- Invencible: `forceTakeNoDamage` deja al personaje con alfa .75 (`marioAlpha`), tambien en la pantalla de inicio si el truco esta activo. La invencibilidad propia del demo sigue opaca (`TitleLevel` no la toca).
- Tiempo infinito: `StatManager.convertTimeToScore` no cuenta los segundos restantes; iza la bandera del castillo directamente. El port los estaba convirtiendo con el reloj oculto.

## L27. Trucos, segunda tanda (2027-01-02)
- Nombres en espanol cambiados a pedido del usuario: "rebote en pozos" y "armas perforantes" (el ingles original se conserva).
- Suelo de ladrillos (`brickGround`): como `Level.buildLevel`, quedan fuera tuberias, cañones, ladrillos irrompibles y todo lo que esta de la bandera (o una baldosa antes del hacha) en adelante; el original arma el mapa fila por fila, asi que el techo de filas anteriores al hacha tambien cambia. Bajo el costado de una tuberia el ladrillo guarda una moneda. Se aplica al construir el nivel.
- Todos Hammer Bros: cada enemigo del mapa menos Bowser; tambien los sustituyen las zonas de Bullet Bill (cada 2 s), los cañones, los Cheep Cheeps voladores y Lakitu. Los lanzados no chocan con otros enemigos hasta tocar suelo.
- Modo agua: fisica de agua en cualquier nivel, activable en plena partida; los enemigos derrotados no saltan hacia un lado (`Enemy.die`, ahora tambien en las areas de agua).
- La pantalla de inicio aplica estos trucos, como en el original.
- `Game` recibe los trucos en sus opciones: el mapa y los enemigos se crean antes de que la escena pudiera asignarlos.
