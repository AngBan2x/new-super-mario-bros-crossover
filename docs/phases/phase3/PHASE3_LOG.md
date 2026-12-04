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

