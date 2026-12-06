# Fase 3: registro de problemas, causas y soluciones

Mismo formato que `PHASE2_LOG.md`. Observaciones del usuario (Brave, Windows) del 2026-12-03.

## L1. D y fin de nivel "no hacen nada" hasta recargar la pagina
- **Sintoma:** tras cambiar la dificultad con D o terminar un nivel, el juego se quedaba parado; recargar funcionaba.
- **Causa:** `scene.restart()` reutiliza la instancia de `PlayScene`; los objetos Phaser perezosos (`inputGfx`, `inputLabels`, `outline`, `bannerTxt`) seguian apuntando a objetos destruidos y `drawInputs` lanzaba `Cannot read properties of null (reading 'drawImage')` en cada frame. Reproducido con Playwright.
- **Solucion:** `init()` reinicia esos campos. Verificado: D cambia la dificultad (tiempo 493 en facil) y el reinicio funciona.

## L2. Trozos de ladrillo "genericos"
- **Causa:** el clip `BrickPiece` no estaba en el atlas (el extractor solo leia `MovieClipInfo_*`) y yo dibujaba un cuarto del ladrillo alternando espejo, algo que el original no hace (`stopAnim = true`, sin rotacion).
- **Solucion:** `tools/extract_atlas.py` incluye `BrickPiece` (`EXTRA_CLIPS`); `actorsView` dibuja su frame `brown` centrado en el actor; sin giro. Hay que regenerar `atlas.json` (ver `docs/guide/RUNNING.md`).

## L3. Tuberias: lentitud y falta de animacion horizontal
- `vertPipeSpeed`/`horzPipeSpeed` = 50 px/s en `Character.as` y no se sobreescriben en ninguna subclase, asi que la velocidad coincide con el original; **pendiente de confirmar con el usuario** si quiere otra.
- Faltaba la animacion: Mario entra caminando en las horizontales (frames de caminar a 50 px/s).

## L4. Fin de nivel
- **Salida:** `LevelExit` tiene una caja de 32 px (HRect 4x centrada en la casilla), alto = toda la pantalla, y se activa al solaparse con Mario; yo exigia que su centro pasara el centro de la casilla (~1 tile mas tarde). Ahora basta que su borde delantero toque la casilla.
- **Tiempo a puntos:** `timeScoreConverterTmr` es un `CustomTimer` de 10 ms; yo usaba un periodo de frame de 30 fps (33 ms). Ahora una unidad por paso de simulacion (16,7 ms). Aproximacion: sin el original en ejecucion no se puede medir mas fino.

## L5. Game over
- Ahora muestra GAME OVER 4 s y reinicia desde el primer nivel con estado nuevo (antes seguia jugando automaticamente).

## L6. La flor de fuego "no hace nada"
- Faltaban la paleta de fuego y las bolas de fuego (ver 3D.4 y 3D.5). Mario sigue grande al perder el poder (el golpe lo encoge; sin enemigos aun no se puede probar hasta la Fase 4).

## L7. Segunda tanda de pruebas (2026-12-03 09:39)
- **Pose al caer tras cambiar de area / empezar nivel:** el frame "sostenido" inicial era el 0 (pequeno, sin etiqueta). En el original (`MarioBase.checkState`) salir del suelo desde la pose `stand` cambia a `jumpStart`; ahora se usa `jumpStart_x` (tamano correcto, grande o chico). En tuberias verticales se usa el frame `pipe` si el skin lo dibuja.
- **Sprite pequeno en 1-2:** era el mismo frame 0 (el poder si se conservaba); corregido con lo anterior.
- **Tiles inexistentes en 1-3:** no se dibujaban `groundMushroom*` (plataformas de hongo, solo vecinos horizontales) ni `standardPlatformStem*` (clip `SceneryThemeMc`); Mario pisaba suelo invisible. Los `movingPlatform` siguen pendientes (3H).
- **Bandera del castillo:** `Level.raiseFlag` no la sube si hay un castillo grande (`castleBig`) en el nivel; ahora tampoco aqui.
- **Grande -> fuego:** al recoger la flor siendo grande se reproduce la animacion de crecer con la paleta de fuego (`Character.getMushroom`). Siendo pequeno, la flor actua solo como hongo (`MarioBase.hitPickup`).
- **Lanzar bola:** pose `shoot_2` / `walkShoot-n_2` durante 75 ms (`SHOOT_TMR`).
- **Angulo/origen de la bola:** las constantes coinciden con `MarioFireBall.as` (x +-10, 42 px sobre los pies, vy inicial 300 hacia abajo); la diferencia percibida era la falta de la pose de lanzar. Pendiente que el usuario confirme.

## L8. Tercera tanda de pruebas (2026-12-03 22:16)
- **Tiles invisibles en 1-4:** no se dibujaban `groundWideNormal` (techo del castillo; `SimpleGround.getWideGround`: damero Lft/Rht, extremo sin vecino = Sin) ni `boxGray`, pero si eran solidos. Ahora se dibujan.
- **Grande -> fuego:** el original (`Character.getMushroom`, sin `MarioBase.getMushroom`) NO usa los frames de crecer: congela 1 s en el frame actual con la paleta parpadeando. Nueva fase `powering` (1 s). Ver L9 para el parpadeo de paleta.
- **Fuego -> pequeno:** `takeDamageStart` quita el poder y `startAndDamageFcts` cambia la apariencia al inicio, asi que la paleta de fuego se pierde al empezar el golpe (antes al terminar el encogimiento).
- **Bandera en castillo pequeno:** `Level.rebuildLevel` (area ya visitada, p. ej. 1-1 tras la zona bonus) coloca la bandera con otra formula: y = GLOB_STG_BOT - 7 tiles, destino 0,85 tiles mas arriba, en vez de depender de la fila de la salida. Ahora se aplica al volver a un area visitada.
- **Frenada al entrar al castillo:** `touchLevelExit` (niveles con asta) oculta a Mario y pone vx = vy = 0 (`stopUpdate`); yo solo lo ocultaba y seguia deslizando con friccion. Corregido.

## L9. Cuarta tanda de pruebas (2026-12-03 22:55)
- **Parpadeo grande -> fuego:** debe ciclar la paleta, no el Mario completo. `Character.flash`: cada tick de `ANIM_FAST_TMR` (~33 ms) recolorea los colores por defecto (columna 0 del item 1 de la hoja de paletas de personaje) con la fila `1 + flashCtr` de la paleta power-up (item 2, columnas 1..n del set del skin). Implementado en `recolor.ts` (`marioFlashRows`, `recolorMarioFlash`) y `PlayScene` (clave de paleta normal / fuego / `f<paso>`, con cache de hojas). Al terminar la fase queda la paleta de fuego.
- **Bandera del castillo por encima del castillo:** `addChildAt(castleFlag, 1)` la deja detras de todo; ahora se dibuja detras de la escenografia.
- **Derrape en el aire:** `checkState` cambia el frame `skid` por `walkEndLab` (`walk-3` en skins de 3 frames, `walk-4` en los de 4) al estar en el aire; antes se conservaba el de derrape.
- **Salto agachado:** el frame `crouch` es un stop frame (`MarioBase.jump`); soltar abajo en el aire no levanta a Mario hasta aterrizar (`checkState` solo reevalua en el suelo). Antes se ponia de pie (y cambiaba la caja de colision) al soltar.

## L10. Quinta tanda de pruebas (2026-12-04 06:03) y plataformas/resortes
- **Moneda justo encima de un bloque:** `Brick.standingOnGround` -> `BOUNCE_HIT_DCT` -> `hitObjectsAbove` -> `Coin.gBounceHit`: al golpear el bloque la moneda de encima se cobra (sale como `FlyingCoin` y cuenta como moneda). `World.hitObjectsAbove` lo hace.
- **Bandera del castillo pequeno:** en el original el sprite del castillo es opaco (azul cielo entre las almenas), asi que la bandera solo se ve cuando supera el borde superior del castillo; `LevelView.syncCastleFlag` recorta la bandera por debajo de ese borde.
- **Bandera "area ya visitada":** la formula de `rebuildLevel` se aplicaba ya en el primer `changeArea` (el mundo inicial esta en `worlds`); ahora solo si el area se abandono antes (`Game.leftAreas`).
- **Plataformas moviles (3H.1):** `core/platforms.ts` (`Platform.as`): origen x = centro, y = parte superior de la caja de 16 px, ancho en medios tiles (dificil -2, minimo 2); aterrizaje de un solo sentido. Tipos: ConstantRise/Fall 110 px/s con envoltura, StepFall 225 px/s mientras Mario esta encima, StepConstantRight 120 px/s tras pisarla, WaveHorizontal +-60 px a 1,5 rad/s, WaveVertical +-150 px a 1 rad/s, Pully (pares unidos por `pullyCorner*`; el lado cargado baja con ay 200, vmax 275; si el jinete llega al fondo la cuerda se rompe y caen con ay 500). Mario es arrastrado (`dx`) y pegado a la parte superior (`dy`). Se dibujan con `PlatformMc normal-N`; la cuerda de las poleas es un rectangulo de 2 px (el clip `PullyRope` no esta en el atlas; color rosa/gris por nombre de la esquina, aproximado).
- **Resortes (3H.1):** `Spring` (`SpringRed.as`): Mario aterriza encima, queda quieto (vx = 0, x fija) mientras se comprime (frames a 20 Hz; alturas visibles 62/46/30/46/46 px medidas del sprite) y al llegar a `brownEnd` sale con vy -500 (-1000 si pulso salto durante la compresion; verde: -2750) y recupera su vx de contacto. Mientras esta encima no cuenta como "en el suelo" (no puede saltar), como en `AnimatedObject.groundBelow`. Limitacion: los lados del resorte no bloquean.
- **Vista:** `rebuildView` tambien reinicia `ActorsView` (los sprites compuestos mueren al recolorear las hojas).
- **Teleporters (3G.3):** ver `PHASE3.md`. Las columnas de un mismo tipo/numero/x se fusionan en una (alto = de la primera a la ultima casilla); `hitDistOver` del original es solo una optimizacion de pruebas de colision y no se porta.


## L11. Sexta tanda de pruebas (2026-12-04 22:38)
- **CRITICO - crash al coger la flor siendo grande (niveles distintos de 1-1):** `Atlas.invalidate()` borraba *todas* las texturas compuestas al recolorear la hoja de Mario (paleta de fuego / parpadeo), incluidas las de otras vistas que seguian en pantalla (flor, plataformas); Phaser fallaba al dibujarlas (`Cannot read properties of null (reading 'resolution')`) y el lienzo quedaba azul. Ahora solo se invalidan los sprites de clips que usan la hoja cambiada. En 1-1 no se notaba porque no habia compuestos visibles.
- **Espacios de un tile a maxima velocidad:** al cruzar el hueco Mario se hundia unos px y el borde del otro lado actuaba como pared; `Mario.moveX` ahora lo sube al borde si esta a <= 6 px (`SINK_FORGIVENESS`). `tests/gap.ts` (4-2, x 720 -> > 1000).
- **Tiles de castillo invisibles (4-4 y demas):** `groundSinglePiece` (1177 celdas solidas en SMB) no se dibujaba; ademas faltaban `groundCoral` (acuaticos) y `groundRail` (mushroom). Ahora se dibujan (`GroundThemeMc`; coral por vecinos verticales, riel por horizontales).
- **Arbustos delante del castillo:** en el original `Scenery.FRONT_LAYER_DCT` (castillos y `railing`) se dibuja *despues* del resto del escenario, asi que el castillo tapa los arbustos; `BACK_LAYER_DCT` (olas, rellenos de color) va detras. Replicado en `LevelView` (profundidades).
- **Plataformas de 4-2 "teletransportan al techo":** una plataforma ascendente arrastraba a Mario a traves de los tiles del techo y, al dar la vuelta a la pantalla, lo movia de golpe al fondo. Ahora la plataforma suelta a Mario si el salto es > 24 px o si la posicion arrastrada choca con un solido.
- **Poleas lentas:** el lado cargado ahora aplica la aceleracion dos veces por paso (`PULLY_RIDE_STEPS`); es un ajuste empirico (en el original `setCharOnPlat` se dispara desde la colision de Mario y parece ejecutarse mas de una vez por cuadro). Pendiente de confirmar contra el original.
- **Medidor `x` en 4-4:** es la posicion real en el mundo; un teleporter acertado salta *hacia delante* (`end.x - start.x > 0`) y uno equivocado hacia atras, asi que ver `x` crecer indica el camino correcto. El HUD debug ahora muestra tambien `y` y `vy`.
- **Menu de pausa (Esc/P):** Continuar, Reiniciar nivel y Selector de niveles (`scenes/pauseMenu.ts`; textos en `i18n`). La simulacion y las vistas quedan congeladas mientras esta abierto.
- **Sin cambio (sugerencia):** transicion grande->fuego sin parpadeo; el original alterna paletas, se mantiene el 1:1 y la variante suave va al backlog de funciones modernas.
- **Pendiente de verificar:** "la bandera del castillo se corta aun mas" (el recorte por el castillo es intencional; no se pudo contrastar con el original).

## L12. Poleas y bandera del castillo (2026-12-05)
- **Poleas, caida lenta (correccion de L11):** al romperse la cuerda (`pullyFall`) el controlador del par (`Pulley.drive`) seguia aplicando el frenado de `updatePully` a la `vy` de las plataformas, que se quedaba en ~8 px/s en vez de acelerar (ay 500, tope 350). Ahora un par roto no se controla mas. Se elimina el ajuste empirico x2 de L11 (era un diagnostico equivocado). Al romperse se otorgan `PULLY_FALL` = 1000 puntos con su `ScorePop` (`Platform.setCharOnPlat`). Test en `tests/platforms.ts`.
- **Bandera del castillo cortada:** el recorte por el borde superior del castillo (L10) era innecesario y erroneo: el sprite del castillo ya es opaco (azul cielo entre almenas, desde 8 px bajo su borde) y se dibuja *delante* de la bandera, asi que oculta justo lo que oculta el original. Se elimina el recorte; la bandera final queda completa (paño y asta visibles hasta el borde del castillo).

## L13. Septima tanda de pruebas (2026-12-05 09:04)
- **Bloques de la barra de fuego no solidos:** el bloque es `boxGray`; `Level.as` convierte en `SimpleGround` todo nombre que contenga ground/block/cloudFace/platform/box, pero `classify` solo consideraba "ground*". Ahora `boxGray` (31 celdas en los castillos) y `bowserBridge` (`BowserBridge extends Ground`) son solidos (`core/levelEntities.ts`, `core/tiles.ts`).
- **Plataformas descendentes / "teleport a y = -16":** `Platform.as` reaparece/desaparece a `GLOB_STG_TOP - hHeight` (-16 px) en todos los niveles **excepto los castillos (x-4)**, donde usa `GLOB_STG_TOP + 2 tiles`. Yo usaba -16 siempre (era el "teleport al techo" de 4-2). `Game` recibe `levelId` y `MovingPlatform` usa `wrapTop`. **Separacion desigual en 1-2:** viene de los datos y del codigo originales: las dos plataformas estan a 192 px y el ciclo es `480 + 16 = 496` px, asi que la separacion alterna 192 / 304 px. Se mantiene 1:1; una variante con separacion uniforme queda para el backlog de mejoras modernas.
- **Transicion grande -> fuego:** la fila de paleta del primer paso del ciclo (`flashPoweringUp`) empieza con el marcador FLASH (verde), no NEW_ROW, y `replacementsFor` la rechazaba: ese paso no recoloreaba y Mario "parpadeaba" entero. `recolorMarioFlash` ahora no valida el marcador (`Character.flash`/`setFlashArr` sustituye los colores por indice). Los 4 pasos del ciclo se aplican en orden, como el original. `tests/palette.ts` comprueba los 4 pasos con la paleta real.
- **Nubes sobre los troncos de plataforma:** los troncos (`standardPlatformStem*`) no estan en `BACK_LAYER_DCT`, asi que `Level.setIndexOfStgObjs` los coloca *encima* de nubes, colinas, arbustos y arboles. Replicado (profundidades de `LevelView`; los arbustos vuelven a la capa de fondo).
- **Fin de nivel de castillo (preliminar, sin Bowser):** `bowserAxe` es un pickup (`kind 'axe'`). Al tocarlo (`BowserAxe.touchPlayer` sin Bowser) se detiene el reloj, el hacha desaparece y Mario camina solo hacia la derecha (`Character.getAxe`: vx = vxMax + derecha); tras 300 ms, si sigue a la izquierda del hacha, se coloca a su derecha. Al llegar a `levelExit` suelta los botones y se detiene (visible, sin convertir el tiempo en puntos: `enterLevelExit` solo lo hace con bandera). Luego `ScreenManager.displayThankYouText`: "Thank you MARIO!" (y=150), 1,5 s despues "But our princess is in another castle!" (y=220; en el ultimo mundo "Your quest is over."), 3,5 s y se pasa al siguiente nivel. Estados `Game.stage`: `axe -> exit -> thanks -> complete`. Toad/Peach se dibujan como NPC con el clip de iconos del personaje (`MarioBaseIconMc` `toad`/`princess`, anclado abajo-centro) y no como el tile de escenario. El puente de Bowser se dibuja como suelo y el hacha se anima (`BowserAxeMc`). `tests/castle.ts`.
- **Pendiente (Fase 4):** Bowser, rotura del puente (cadena `bridgeChain`, 75 ms por pieza), musica `WIN_CASTLE`, desplazamiento de camara final (`SCROLL_SPEED_BEAT_DUNGEON`), creditos tras 8-4.

## L14. Octava tanda de pruebas (2026-12-05 22:19)
- **Plataformas descendentes siguen "teletransportando":** causa real distinta del wrap (L13): `MovingPlatform.advance` calculaba `dy = y - lastY` *a traves del salto de reaparicion* (~±496 px) y `Mario.landOnPlatform` usa `tol = 4 + |dy|` como tolerancia de aterrizaje; justo tras el wrap la tolerancia era ~500 px y Mario "aterrizaba" en una plataforma lejana (salto brusco). Ahora la reaparicion actualiza `lastY`, de modo que no cuenta como movimiento. `tests/platformFuzz.ts` (fuzz determinista en 1-2 y 4-2, falla si Mario sube > 25 px de golpe sin muelle).
- **Parpadeo de Mario en grande -> fuego:** no era la paleta. Cada cambio de paso recolorea la hoja y `MarioSprite.refresh()` destruye sus imagenes; `PlayScene` aplicaba la paleta *despues* de `marioSprite.update`, asi que en ese render Mario no se dibujaba. Ahora se redibuja en el mismo frame (`marioSprite.update(0)`). La alternancia de paletas (4 pasos de `flashPoweringUp`) no cambia.
- **Donde frena Mario en el final de castillo:** el original lo deja en el borde izquierdo de la celda `levelExit` (medido en 1-4: centro de Mario 4864,7 vs exit.x 4864; Toad en 4912), no encima de Toad. Yo soltaba los botones al tocar la celda y la inercia (`vx *= 0.075^t` hasta 40 px/s, ~52 px) lo llevaba a ~4904. Ahora se sueltan cuando `x + castleSlide(vx) >= exit.x` (`castleSlide = (vx-40)/ln(1/0.075)`), y Mario queda a ~1 px del borde (4863,2). Es una aproximacion empirica: el mecanismo exacto del original (contacto ~45 px antes) no se ha localizado. `tests/castle.ts` lo comprueba.
