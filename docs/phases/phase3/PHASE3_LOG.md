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
