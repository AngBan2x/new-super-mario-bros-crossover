# Auditoría de animaciones de escenario — 2026-12-10

## Alcance y resultado

Se contrastaron src/com/smbc/graphics/Scenery.as, src/com/smbc/level/Level.as, src/com/smbc/data/AnimationTimers.as, src/com/explodingRabbit/utils/CustomTimer.as, los manifiestos extraídos y el renderer TypeScript.

**Resultado:** hay dos discrepancias de paridad confirmadas en el renderer: la animación de arbustos y la selección alterna de ondas diurnas. No se aplica todavía una corrección visual aproximada: el ciclo AS3 está gobernado por temporizadores compartidos y por el ciclo de vida del nivel, aspectos que GameState.elapsedTime no representa por sí solo.

## 1. Arbustos verdes

### Evidencia original

- Scenery.as: bushGreen, bushGreenLeft, bushGreenMid, bushGreenRight y bushGreenSmall.
- Scenery.checkIfAnimated(): registra ANIM_SUPER_SLOWEST_TMR para bushGreen, bushGreenLeft, bushGreenMid y bushGreenRight. bushGreenSmall no está en esa condición.
- AnimationTimers.as: DEL_SUPER_SLOWEST = 280 ms.
- Scenery.animate(): al alcanzar bushGreenLeftEnd, bushGreenMidEnd, bushGreenRightEnd o bushGreenSmallEnd, vuelve al label inicial correspondiente.
- Level.as, autoDetectScenery(): clasifica bushGreen como izquierda, centro, derecha o aislado (bushGreenSmall) según vecinos a una baldosa. El objeto se registra como animado durante su construcción antes de esta reclasificación.
- sprites-manifest.json, SceneryTheme: cada variante ocupa cuatro frames consecutivos. Los frames 1–4, 5–8, 9–12 y 13–16 corresponden a izquierda, centro, derecha y pequeña.

### Diferencia del port

renderer.ts::drawSceneryItem() traduce bushGreen directamente a bushGreenSmall y dibuja un label fijo para las variantes. No reproduce la secuencia de cuatro frames ni el timer de 280 ms.

### Por qué no se parchea con elapsedTime todavía

El original no calcula el frame a partir de un reloj local de cada objeto: Level despacha ticks desde ACTIVE_ANIM_TMRS_DCT hacia los objetos registrados en ALWAYS_ANIM_DCT. CustomTimer es compartido, y el despacho de animaciones está condicionado por GS_MNGR.gameState != "freeze". Por tanto, floor(elapsedTime / 0.28) puede desfasarse respecto al timer compartido y avanzar en estados en los que el original congela las animaciones. Hace falta modelar el reloj/tick de animación y su pausa antes de afirmar paridad.

## 2. Ondas diurnas

### Evidencia original

- Scenery.lastWaveStr es una variable static de clase.
- En el constructor, cualquier stopFrame que contenga WAVE_BASE_STR (wavesDay) alterna el estado entre wavesDayEven y wavesDayOdd antes de gotoAndStop.
- checkIfAnimated() asigna ANIM_SLOWEST_TMR a ambas variantes.
- AnimationTimers.as: DEL_SLOWEST = 130 ms.
- Scenery.animate() vuelve de wavesDayEvenEnd a wavesDayEven y de wavesDayOddEnd a wavesDayOdd.
- El manifiesto Scenery confirma las secuencias de 8 frames para ambas variantes (frames 50–65).

### Diferencia del port

renderer.ts::drawSceneryItem() traduce todo wavesDay a wavesDayEven; no conserva la alternancia de construcción ni el estado estático compartido.

### Restricción para una corrección fiel

No basta con alternar por índice del array de renderizado. En AS3 la elección ocurre durante la construcción de cada instancia, en el orden en que Level recorre y crea los objetos; lastWaveStr sobrevive a la creación de instancias posteriores porque es estático. Una solución correcta debe preservar ese orden y la continuidad entre áreas/niveles de la misma sesión, además de no alterar el resultado por renders repetidos, reinicios de componentes o vistas previas del editor.

## 3. Estado y siguientes pasos

| Comportamiento | Estado | Acción requerida |
|---|---|---|
| Arbustos bushGreen* | Discrepancia confirmada; causa temporal identificada | Introducir un reloj de ticks compartidos compatible con freeze, o una representación equivalente fiel; probar límites de 280 ms. |
| Ondas wavesDay | Discrepancia confirmada; semántica estática identificada | Modelar la secuencia de construcción de Scenery a nivel de sesión y asignar odd/even una sola vez al crear cada instancia. |
| wavesNight, wavesLava | Animación AS3 identificada; fuera del alcance de esta auditoría | Comparar sus frames y temporizadores con las implementaciones actuales en una pasada posterior. |

### Validación pendiente

- Comparación visual en navegador contra el original para las cuatro variantes de arbusto, en estado normal y congelado/pausado.
- Comparación de dos o más instancias wavesDay en una misma área y entre transiciones de área, verificando continuidad de lastWaveStr.
- Tests deterministas de límites (279/280 ms y 129/130 ms), sin sustituir la comparación visual.
- No se declara paridad 1:1 de estas animaciones.

## Referencias de código

- Original: src/com/smbc/graphics/Scenery.as (constructor, checkIfAnimated, animate).
- Original: src/com/smbc/level/Level.as (autoDetectScenery, creación de Scenery, despacho ALWAYS_ANIM_DCT).
- Original: src/com/smbc/data/AnimationTimers.as (DEL_SLOWEST, DEL_SUPER_SLOWEST).
- Original: src/com/explodingRabbit/utils/CustomTimer.as (ciclo de vida del timer).
- Port: src/engine/renderer.ts (drawSceneryItem).
- Port: src/engine/levels.ts (construcción de GameState.scenery).
- Assets: public/assets/extracted/sprites-manifest.json (Scenery, SceneryTheme).

## 4. Flagpole flag: correction applied

The same clip review confirmed that Scenery.flag has four timeline frames, not two. In sprites-manifest.json, label flag starts at SWF frame 94 and flagEnd is SWF frame 97; frames 95 and 96 have no label of their own but contain distinct images. Scenery.animate() returns to label flag when it reaches flagEnd, so the complete cycle takes four ANIM_SLOWEST_TMR ticks (130 ms each).

The port helper getFlagpoleFlagFrame() previously alternated between labels flag and flagEnd, skipping both intermediate frames. It now selects zero-based frame indices 93-96 at 130 ms intervals. The regression test checks all four frame boundaries and the loop at 520 ms. This corrects the clip's frame sequence; exact synchronization with the shared timer and freeze states still requires manual validation.
