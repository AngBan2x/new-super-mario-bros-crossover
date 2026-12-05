# Sophia: geometría y controles

## Estado vigente — 4 de diciembre de 2026

La implementación de Sophia está conectada al runtime e incluye movimiento tangencial, hitboxes orientadas, probes de grilla, adhesión y desprendimiento en las cuatro orientaciones, transiciones temporizadas de 8/9 frames, soporte/carry de plataformas móviles, daño durante adhesión/transición y cañón orientado. Las correcciones más recientes cubren la secuencia de contacto inmediato, facing de transiciones temporizadas, giros desde plataformas laterales, persistencia de `engagedHover` y animación de apuntado/offsets de pose acuática. Las secciones tituladas como primera etapa o pendientes describen decisiones e hitos históricos, no el estado actual.

**Verificación remota del código en `9a3e0f6`:** suite completa de 8 archivos, 382/382 pruebas; `npm run lint`, build de producción y `git diff --check` correctos. El bundle principal es 504.37 kB (gzip 148.82 kB), con la advertencia de Vite por superar 500 kB. La rama `gpt/web-port` está publicada y sincronizada hasta `b62f193`. GitHub Actions CI terminó en `success` para el cambio de código `9a3e0f6` (run 695) y su documentación `b62f193` (run 696). Sigue pendiente la validación visual en navegador y la comparación de cámara/animaciones con el SWF original; no se considera demostrada todavía la fidelidad visual 1:1. La auditoría de audio confirmó que faltan los recursos exactos de sonidos Sophia de la versión objetivo.
## Modelo introducido (base de la primera etapa)

La entidad mantiene estado propio para orientación (`floor`, `left-wall`, `ceiling`, `right-wall`), eje tangencial (`sophiaVertical`), superficie de soporte, inversión visual (`sophiaReverseScaleX`) y escala base (`sophiaScaleX`). Los campos son opcionales para mantener compatibilidad con entidades anteriores; la lectura de geometría aplica valores por defecto de suelo.

`mapSophiaDirectionalInput` reproduce el remapeo direccional de `Sophia.as` según ROT_WALL_BOT/LEFT/TOP/RIGHT. Devuelve también el eje y la dirección tangencial calculada. `setSophiaGeometry` mantiene sincronizados los campos al completar una transición.

## Alcance histórico de la primera etapa

En aquel commit solo se establecieron el modelo geométrico y las pruebas unitarias; no se activaba todavía la escalada. Esa limitación quedó resuelta por las integraciones descritas en las secciones posteriores y por el estado vigente del encabezado.

## Referencia original

`src/com/smbc/characters/Sophia.as`: `ROT_WALL_BOT`, `ROT_WALL_LEFT`, `ROT_WALL_TOP`, `ROT_WALL_RIGHT`, `pressUpBtn`, `pressDwnBtn`, `pressLftBtn`, `pressRhtBtn`, `movePlayer`, `attachToWall` y `detachFromWall`.


## Movimiento orientado: primera integración (hito histórico)

La física ya consume el remapeo direccional y selecciona el eje tangencial definido por la orientación. En paredes laterales la aceleración se aplica sobre `vy`; el eje `vx` queda reservado a la normal de la pared. El movimiento tangencial usa los valores originales `ax=800`, `fx=0.001`, velocidad máxima de 185 px/s y límites acuáticos de 130/200 px/s. Al estar adherida a una pared o al techo, Sophia no recibe gravedad que la separe de esa superficie. El resto de personajes conserva la ruta de movimiento existente.

En ese hito todavía faltaban salto, hitboxes rotadas, callbacks de contacto y transiciones. Esas tareas se completaron en hitos posteriores; consultar el estado vigente y las secciones de integración para el alcance actual.


## Verificación del remapeo direccional

La tabla de controles de las pruebas debe seguir las cuatro funciones `press*Btn()` de `Sophia.as`, no confundir el botón físico con el eje tangencial. En ambas paredes, `up` se convierte en el botón local izquierdo y `down` en el derecho; los botones físicos `left` y `right` se convierten en controles locales verticales. Por tanto, `up` produce dirección tangencial `-1` en las dos paredes. La geometría heredada conserva orientación `floor`, pero el soporte permanece `none` mientras la entidad todavía no está apoyada (`onGround`/`onPlatform` falsos); no se debe simular un contacto con el suelo solo por tener orientación predeterminada.

## Contrato original de colisiones y adhesión

La inspección de las rutinas originales delimita cuatro callbacks distintos; no deben colapsarse en una colisión genérica:

- `groundOnSide(g, side)`: mientras Sophia está adherida a una pared, un contacto en el lado opuesto puede iniciar una adhesión a la cara opuesta del nuevo bloque si el bloque contiguo exterior no existe o no es visible. Si desaparece el soporte lateral, se desprende. No ejecuta este cambio durante `ST_CLIMB` ni `ST_WALL_TRANS`.
- `groundAbove(g)`: desde la orientación de suelo, solo intenta adherirse al techo al subir (`vy < 0`), con `SOPHIA_WALL_CLIMB`, `SOPHIA_CEILING_CLIMB`, sin mantener abajo ni hover, y con soporte visible. En pared lateral, este contacto es tangencial: centra el eje normal y pone `vy = 0`, no aplica el golpe de cabeza de un personaje normal.
- `groundBelow(g)`: en techo provoca desprendimiento. En pared lateral centra Sophia contra el borde superior del bloque, pone `vy = 0`, actualiza hitpoints y no llama a la rutina de aterrizaje normal. En suelo conserva el aterrizaje heredado.
- `checkWallsForClimb()`: no es una prueba simple de adyacencia. Usa probes de grilla dependientes de orientación, velocidad y botones locales; contempla huecos pequeños, superficies invisibles, plataformas y falsos rectángulos de soporte. Los offsets originales son 24 px para transición normal y 8 px para transición invertida; los umbrales de distancia observados son 20 px y 30 px. La transición requiere `SOPHIA_WALL_CLIMB`; el techo además requiere `SOPHIA_CEILING_CLIMB`.

`wallTransStart()` prepara el estado transitorio (velocidades a cero, gravedad suspendida, `onGround` transitorio, destino y offset de cámara). `wallTransEnd()` aplica la posición, velocidad y orientación finales; `attachToWall()` confirma la geometría, recalcula hitpoints y cambia a `ST_CLIMB`. La transición normal dura 8 frames y la invertida 9, gobernadas por el temporizador de 25 ms. El soporte de plataforma se conserva como referencia independiente y afecta a la posición y velocidad al desprenderse.

### Diferencia que existía en la primera etapa

En la primera etapa la física TS resolvía el desplazamiento horizontal y vertical con AABB fija y aún no modelaba callbacks laterales ni adhesión. Esta descripción es histórica: la integración actual está documentada en las secciones posteriores.

### Secuencia de implementación y criterios de aceptación

1. Separar la geometría física orientada de la inversión visual: intercambiar dimensiones de hitbox al pasar a pared/techo y mantener una referencia explícita al soporte.
2. Resolver contactos por cara usando posición anterior y actual; distinguir suelo, techo, pared izquierda/derecha y plataformas sin alterar la resolución de los demás personajes.
3. Portar primero los callbacks `groundAbove`, `groundBelow` y `groundOnSide` con pruebas unitarias para cada orientación, incluida la pérdida de soporte.
4. Portar `checkWallsForClimb` y las transiciones normal/invertida, incluidos requisitos de mejoras, huecos, superficies invisibles y plataformas.
5. Validar en juego: recorrer paredes y techos sin separación ni penetración, detenerse al final de la superficie, desprenderse en los casos originales, y no permitir escalada de techo sin la mejora correspondiente.

No se debe reemplazar esta secuencia por una regla de “tile adyacente = adherir”: el original comprueba dirección, velocidad, soporte exterior, distancia, huecos, mejoras y estado de transición.

## Geometría física original: HRect y anclaje

La inspección de `HRect.as`, `AnimatedObject.setHitPoints()` y `Sophia.as` confirma cómo se orienta la colisión:

- `Sophia` conserva `hRectMainWidth` y `hRectMainHeight` como dimensiones base de la hitbox, tomadas de `hRect.width/height` al inicializar.
- `HRect.getHitPoints(nx, ny, scaleX)` calcula primero el rectángulo transformado con `getBounds(level)`. Después normaliza sus dimensiones: con rotación 0°/180° conserva ancho y alto; con rotación 90°/270° los intercambia. Los límites y el centro se derivan de ese rectángulo transformado.
- `AnimatedObject.setHitPoints()` delega en `hRect.getHitPoints` y copia sus límites a `hTop/hBot/hLft/hRht`. La colisión original, por tanto, usa el rectángulo transformado y no una AABB horizontal fija.
- La coordenada `nx/ny` es el punto de registro del objeto, no el centro de una AABB genérica. El origen del rectángulo se obtiene de la transformación del `HRect` dentro del símbolo; no debe suponerse que basta con intercambiar `width/height` manteniendo el mismo borde inferior.
- Al desprenderse de una pared, `detachFromWall()` corrige `nx` en ±`hRectMainWidth/2` y `ny` en +`hRectMainHeight/2`; desde techo también corrige `ny` en +`hRectMainHeight`. Luego vuelve a orientación de suelo y recalcula hitpoints. Estos desplazamientos son parte del contrato de anclaje, no ajustes visuales.

`Ground.setColPoints()` define el bloque sólido como un rectángulo de 32×32 px. Las plataformas mantienen su propio `HRect` y orientación/movimiento; Sophia conserva `attachedToPlatform` y coordina el desplazamiento de la plataforma al desprenderse.

### Consecuencia para el port

La primera pieza de implementación no debe limitarse a cambiar `p.width` y `p.height`: necesitamos una función de geometría orientada que devuelva los cuatro límites físicos a partir de la posición de registro y la orientación, y que pueda calcularse tanto para la posición anterior como para la nueva. El origen/offset local debe obtenerse de los datos reales del `HRect` del recurso original. Con esos límites se podrán resolver contactos por cara y mantener aislada la ruta de colisión de los demás personajes.

Hasta extraer/verificar ese offset local, no se debe aplicar un intercambio de dimensiones en producción: podría alinear el tamaño pero desplazar la hitbox respecto al sprite, reintroduciendo precisamente los problemas de colisión que ya se corrigieron.


## Transformación orientada aislada

Se añadió `getSophiaOrientedHitbox(x, y, localBounds, orientation)`: transforma las cuatro esquinas del rectángulo local alrededor del punto de registro y devuelve sus límites mundiales. A diferencia de intercambiar ancho/alto, conserva los offsets asimétricos del `HRect` respecto al origen. Los ángulos siguen los valores originales de `Sophia.as`: suelo 0°, pared izquierda +90°, techo 180° y pared derecha −90°.

Esta función es una primitiva geométrica probada, todavía no conectada a la resolución de colisiones. El `localBounds` debe proceder de la geometría real del símbolo/SWF; los valores de los tests son fixtures matemáticos, no medidas atribuidas al recurso original. No se debe integrarla en física hasta extraer ese rectángulo local y validar el anclaje con el sprite.


## Auditoría del recurso HRect original (3 de diciembre)

La búsqueda recursiva del árbol Git de `gpt/web-port` (618 entradas) no encontró ningún archivo `.swf`. En particular, no está versionado el recurso que el código AS3 necesita para construir la hitbox:

```as3
[Embed(source="../assets/swfs/SmbcGraphics.swf", symbol="HRect")]
```

La fuente confirma estos hechos:

- `HRect` es un símbolo embebido de `SmbcGraphics.swf`, no una forma definida por código. Sus dimensiones y su geometría local viven en el símbolo del SWF.
- `HRect.getHitPoints(nx, ny, sx)` guarda temporalmente la posición del padre, asigna `nx/ny`, calcula `getBounds(LevObj(parent).level)` y después fuerza el ancho/alto del rectángulo según la rotación del padre: sin intercambio a 0°/180° y con intercambio a 90°/−90°. Los límites `left/top` proceden de los bounds transformados; los demás límites se calculan a partir de las dimensiones normalizadas.
- El parámetro `sx` de ese método no se usa directamente; la transformación real se obtiene de la jerarquía de DisplayObjects y sus transformaciones.
- `AnimatedObject.setHitPoints()` copia esos límites al estado de colisión. `Sophia` toma `hRect.width` y `hRect.height` al inicializar y los reutiliza en las compensaciones de adhesión/desprendimiento.
- `detachFromWall()` corrige la posición con la mitad del ancho/alto base según orientación; al salir del techo añade además la altura base completa. Estas correcciones no sustituyen los offsets reales del símbolo.

### Resultado y bloqueo

Se puede verificar la lógica de transformación y el contrato de anclaje en AS3, pero **no se pueden obtener los cuatro límites locales numéricos auténticos a partir de los archivos versionados actuales**. El árbol contiene fuentes AS3 y datos de niveles, pero no `src/assets/swfs/SmbcGraphics.swf`, el FLA/XFL original ni otro recurso que defina el símbolo `HRect`.

Por tanto, los valores de fixture de `sophia.test.ts` siguen siendo matemáticos y no deben promoverse a constantes de producción. Tampoco se debe integrar todavía `getSophiaOrientedHitbox` en la física: faltaría reproducir el origen y los bounds que Flash obtiene del símbolo real.

**Siguiente paso necesario:** localizar en el Codespace o en el archivo original del juego `SmbcGraphics.swf` (o el proyecto FLA/XFL que lo contiene). No hace falta versionarlo ni subirlo al repositorio; basta con poder inspeccionarlo localmente y extraer los bounds del símbolo `HRect`. Si el recurso no está disponible, habrá que conseguirlo desde la copia original autorizada antes de continuar con la integración exacta.


## Ruta de extracción ya disponible en el proyecto

Una revisión posterior de `scripts/extract_smbc_assets.py` encontró que no necesitamos necesariamente recuperar por separado `SmbcGraphics.swf` si conservamos el SWF compilado original que ya se utilizó para extraer los recursos.

El extractor:

- exige el símbolo `com.smbc.data.HRect` como marcador de autenticidad del SWF;
- localiza el CID de ese símbolo dentro del mapa de símbolos;
- recorre los fotogramas de cada `MovieClipInfo_*`;
- cuando encuentra el hijo `HRect`, guarda en `sprites-manifest.json` la transformación local `[tx, ty, width, height]`, calculando las dimensiones a partir de la matriz SWF (el símbolo HRect es de 8×8 unidades base);
- publica esos datos en la entrada de cada clip como `frames[].hRect`.

El clip de Sophia se registra como `Sophia`, a partir de `MovieClipInfo_SophiaMc`. Por tanto, el manifiesto generado por la extracción anterior puede contener exactamente el offset y las dimensiones locales que necesitamos, sin inventar una hitbox centrada.

### Próxima comprobación

Consultar `public/assets/extracted/sprites-manifest.json` en el Codespace y comparar los registros `frames[].label` / `frames[].hRect` del clip `Sophia`, en particular el frame etiquetado `main`. Antes de integrar esos datos hay que confirmar que el manifiesto corresponde al SWF original correcto y que el frame coincide con el estado visual/geométrico que el original usa al inicializar `Sophia`.

Esto refina el bloqueo anterior: el SWF fuente `SmbcGraphics.swf` no está en Git, pero el SWF compilado original usado en la extracción podría ser suficiente y ya se dispone de un extractor que sabe leer el HRect. No se ha afirmado todavía que los valores concretos estén recuperados; falta inspeccionar el manifiesto generado en Codespaces.

 
## Bounds auténticos extraídos del SWF (3 de diciembre)

La inspección del manifiesto generado en Codespace confirmó la entrada `Sophia`, símbolo `com.smbc.data.MovieClipInfo_SophiaMc`, con 28 fotogramas. Los bounds locales almacenados por el extractor son:

| Fotograma | Etiqueta | HRect [x, y, ancho, alto] | Bounds locales [left, top, right, bottom] |
|---:|---|---|---|
| 1 | `main` | `[-19, -31, 38, 31]` | `[-19, -31, 19, 0]` |
| 2–18 | `wallTransStart` a `wallTransInvEnd` | `[-19, -31, 38, 31]` | `[-19, -31, 19, 0]` |
| 20–27 | `vineTransStart` a `vineTransEnd` | `[-19, -31, 38, 31]` | `[-19, -31, 19, 0]` |
| 28 | `climbVine` | `[-15.5, -38, 31, 38]` | `[-15.5, -38, 15.5, 0]` |

El frame 1 está etiquetado `main` y coincide con el estado que `Sophia` selecciona mediante `gotoAndStop(FL_MAIN)` antes de copiar `hRect.width/height` a `hRectMainWidth/Height`. Por tanto, sus valores son la geometría base correcta para la locomoción normal y las transiciones de pared. `climbVine` tiene bounds distintos y debe mantenerse separado.

El manifiesto almacena [tx, ty, 8*a, 8*d]; al convertirlo a límites se obtiene right = x + width y bottom = y + height. Se añadieron `SOPHIA_MAIN_HITBOX_LOCAL` y `SOPHIA_VINE_HITBOX_LOCAL` como constantes inmutables y las pruebas de rotación ahora usan el dato auténtico de `main`, no un fixture inventado.

**Alcance:** este cambio fija y prueba la fuente geométrica, pero todavía no conecta el HRect a la resolución de colisiones del juego. La física debe integrarlo en una etapa separada, con colisiones por cara y anclaje normal, sin afectar a otros personajes. Los apartados anteriores que indicaban que los bounds estaban pendientes describen el estado previo a esta extracción y quedan superados por esta sección.


## Anclaje de las cuatro orientaciones confirmado en Sophia.as

La geometría extraída permite traducir directamente las coordenadas de registro que el original asigna durante las transiciones:

- Suelo (0°): `wallTransEndNy = g.hTop`. El HRect local termina en `bottom = 0`, así que su borde inferior coincide con el borde superior del soporte.
- Pared izquierda (+90°): `wallTransEndNx = g.hRht`. Al rotar el HRect, su límite izquierdo queda en el punto de registro; el rectángulo se extiende 31 px hacia la derecha, alejándose del bloque.
- Techo (180°): `wallTransEndNy = g.hBot`. El HRect rotado se extiende 31 px hacia abajo desde el punto de registro, alejándose del bloque superior.
- Pared derecha (−90°): `wallTransEndNx = g.hLft`. El límite derecho del HRect queda en el punto de registro y el rectángulo se extiende 31 px hacia la izquierda.

Esto coincide con `wallTransEnd()` y `attachToWall()` de `Sophia.as`: primero se establece rotación/orientación, luego se recalculan los hitpoints. También explica los anclajes tangenciales de los callbacks: en pared, `groundAbove()` coloca `ny = g.hBot + hHeight/2`, y `groundBelow()` coloca `ny = g.hTop - hRectMainWidth/2`. Con el HRect auténtico, ambos semiejes valen 19 px y el contacto queda alineado con el borde del bloque.

Por tanto, el helper de rotación ya produce los límites que necesita el port para esos cuatro anclajes. La siguiente integración puede apoyarse en límites mundiales explícitos y no en offsets aproximados ni en el ancho/alto genérico de `HeroEntity`. La resolución de contactos y la lógica de transición siguen pendientes.


## Primera integración física del HRect orientado (3 de diciembre)

Se añadió `getSophiaWorldHitbox(player)`, que resuelve los límites mundiales usando la orientación persistida y selecciona `SOPHIA_VINE_HITBOX_LOCAL` únicamente durante `climbingVine`. La física consulta estos límites para los contactos horizontales y los límites globales; los personajes distintos de Sophia conservan su AABB anterior.

Para Sophia adherida a una pared lateral, la pasada vertical ahora se interpreta como movimiento tangencial: comprueba el borde delantero del HRect rotado contra la fila de tiles y corrige la coordenada de registro para detener ese borde exactamente en el límite del bloque. El contacto no se convierte en `onGround`, y la gravedad continúa suspendida mientras exista soporte lateral. En el techo se mantiene bloqueado el eje normal vertical; el desplazamiento tangencial horizontal sigue su ruta normal.

Se añadió una prueba de física que coloca a Sophia en una pared izquierda, hace avanzar su HRect hacia un bloque inferior y comprueba que el borde se detiene en el límite exacto sin declarar un aterrizaje. También se prueba que el resolver selecciona el HRect de enredadera y respeta la orientación.

**Validación CI:** ejecución 172 (`7556ff7`) completó tests, type-check y build satisfactoriamente. La ejecución 171 falló únicamente porque el fixture inicial de la nueva prueba empezaba antes de alcanzar el obstáculo; se corrigió la posición inicial en el commit siguiente y la ejecución 172 pasó completa.

**Límites pendientes:** esta integración no implementa todavía la búsqueda de superficies de `checkWallsForClimb()`, los probes de huecos/soportes invisibles, las transiciones temporizadas de 8/9 frames con destino de anclaje, la adhesión a paredes opuestas ni el desprendimiento con transferencia de velocidad de plataformas. Tampoco se ha cambiado la detección de daño/proyectiles para usar el HRect orientado. No se debe considerar completado el port de Sophia hasta implementar y validar esos caminos.


**Nota histórica de esta etapa inicial:** en ese momento `setSophiaGeometry()` todavía no tenía un punto de llamada desde la simulación. Las secciones posteriores de este documento registran la integración progresiva de adhesiones, callbacks y transiciones al runtime.


## Destinos de transición extraídos de wallTransStart()

Se añadió `planSophiaWallTransition()` como traducción pura de los cálculos de destino de `Sophia.wallTransStart()`. Recibe la orientación de origen, la cara de destino y los límites mundiales del bloque; devuelve punto de registro final, velocidad tangencial, inversión visual y duración (8 frames normal / 9 invertida).

La tabla de cálculo reproduce los offsets del original: 24 px en transición normal y 8 px en transición invertida, con velocidad tangencial de 185 px/s. Para paredes laterales el punto normal se ancla a `ground.right` (pared izquierda) o `ground.left` (pared derecha); para suelo/techo se ancla a `ground.top` o `ground.bottom`. El eje tangencial y el signo de velocidad dependen de la orientación anterior y de si la transición es invertida.

La función rechaza pares de orientaciones que el bloque de código original no contempla (suelo↔techo y pared↔pared). No inicia por sí misma una transición: los requisitos `UPG_wallClimb` / `UPG_ceilingClimb`, la detección de soporte, el temporizador de 25 ms y los callbacks de colisión siguen siendo responsabilidad de la integración de runtime. Las pruebas cubren los ocho sentidos válidos y ambos tipos de transición.

**Alcance:** esto verifica la aritmética del destino, no activa todavía la escalada durante la partida.


## Requisitos de mejoras de escalada

Se añadieron los identificadores exactos de `PickupInfo.as`: `UPG_wallClimb` y `UPG_ceilingClimb`. `canSophiaTransitionToSurface()` replica la condición de entrada de `wallTransStart()`: todas las transiciones requieren la mejora de escalada de pared y el destino techo requiere además la mejora de escalada de techo. La función rechaza personajes que no sean Sophia.

Esto evita que una futura detección de soporte active adhesión por geometría solamente. Las pruebas verifican la ausencia de mejoras, la mejora de pared, el requisito adicional del techo y el aislamiento por personaje. Todavía no hay punto de llamada desde runtime.


## Probes de grilla para desplazamiento vertical en pared

Se añadió `getSophiaVerticalWallProbePlan()`, una extracción pura de las coordenadas que consulta la rama vertical de `checkWallsForClimb()`. Calcula el probe normal a 24 px, el contacto actual, la comprobación diagonal, el espacio necesario para la transición normal y la secuencia de probes invertidos a 8 px (soporte, hueco de una baldosa, lateral y hueco de dos baldosas con su comprobación posterior).

La dirección se determina primero por `vy`; solo con velocidad cero y `checkZeroVelocity` activo se usa el signo de `sophiaScaleX`, igual que en AS3. La grilla se redondea siempre hacia abajo, reproduciendo `Level.getNearestGrid(value, -1)`, incluso con coordenadas negativas.

El helper devuelve coordenadas candidatas, no una decisión de adhesión. El original decide qué consulta hacer después según visibilidad, botones, soporte actual, distancia y estado de transición. Esa evaluación queda deliberadamente fuera para no convertir una coordenada cercana en una adhesión automática. Las pruebas cubren ambas paredes, ambas direcciones y el caso de velocidad cero.

**Alcance:** es la primera extracción de la secuencia de probes de pared vertical; no está conectada al runtime y no implementa todavía las ramas de suelo/techo, callbacks de soporte ni transición.


### Precisión de coordenadas X/Y de los probes

La inspección de `GroundNestedColumnDictionary.getGroundAt()` confirma que las columnas se consultan con la clave X exacta del diccionario (`COL_DCTS[_x]`); no se redondea X. Por otro lado, `checkWallsForClimb()` llama a `getNearestGrid(value, -1)` explícitamente para Y en los probes normales e invertidos. El helper conserva ahora esta asimetría: los bordes HRect usados como X se mantienen exactos y solo las coordenadas Y / probes derivados de `getCurrentGrid()` se alinean a 32 px. Los fixtures usan bordes alineados como los de los bloques originales.


## Probes de grilla desde suelo y techo

Se añadió `getSophiaHorizontalSurfaceProbePlan()` para la rama no vertical de `checkWallsForClimb()`. La orientación `floor` consulta soporte en `ny - TILE_SIZE`; `ceiling` consulta en `ny` y conserva por separado los probes del contacto actual y de su diagonal. Ambos usan 24 px para la búsqueda normal y 8 px para la búsqueda invertida. El plan incluye la casilla de espacio para la esquina, el candidato de soporte falso y las comprobaciones de huecos de una y dos baldosas usadas por la rama de techo.

La dirección prioriza `vx`; el signo de `sophiaScaleX` solo se usa en la llamada `checkZeroVelocity`. En suelo, cuando la velocidad es cero y no se está en ese modo, los botones izquierda/derecha proporcionan el fallback original. El indicador `allowWallTransition` requiere que el botón correspondiente sea exclusivo, evitando interpretar dos direcciones simultáneas como una orden de giro.

Al igual que el helper vertical, esto solo genera coordenadas candidatas. No sustituye las condiciones originales de visibilidad, pequeños huecos, plataformas, distancia o estado. Las pruebas cubren suelo, techo, direcciones opuestas y fallback de velocidad cero.


## Consulta de soporte visible con semántica del diccionario original

Se añadió `getSophiaVisibleGridGround()` para resolver un candidato de grilla usando la misma semántica de `GroundNestedColumnDictionary.getGroundAt(x,y)`: X e Y deben coincidir exactamente con una clave de baldosa, sin redondeo. El helper devuelve solo tiles sólidos visibles; los bloques ocultos sin revelar, rotos, fluidos y coordenadas fuera del área no son soporte para `checkWallsForClimb()`.

Las plataformas no se consultan aquí porque el original las almacena en una colección off-grid separada y `checkWallsForClimb()` tiene ramas explícitas para `onPlatform` / `attachedToPlatform`. Se mantiene esa separación para no confundir una baldosa con una plataforma móvil. Las pruebas verifican coincidencia exacta, visibilidad y descarte de candidatos no válidos.


## Ramas de plataformas móviles en checkWallsForClimb()

Se añadieron dos cálculos puros para conservar la ruta especial de plataformas del original. `planSophiaPlatformEdgeAction()` traduce el probe adelantado de 8 px y el borde de la plataforma: desde suelo, mantener abajo solicita la transición a la pared correspondiente; desde techo, el botón horizontal hacia el borde solicita el giro y, si no se solicita, Sophia se detiene en el borde con el offset original de 8 px. En el port, `MovingPlatform.x` es el borde izquierdo, por lo que el cálculo AS3 `platform.x ± platform.width/2` se expresa como `left` o `left + width`.

`getSophiaWallPlatformTransition()` traduce la rama vertical: izquierda exclusiva solicita techo y derecha exclusiva solicita suelo. No se mezclan estos soportes off-grid con `getSophiaVisibleGridGround()`; tampoco se inicia aquí una transición ni se altera la velocidad de una plataforma. Las pruebas cubren ambos extremos, ambas orientaciones y entradas exclusivas.


## Evaluación ordenada de la rama vertical

Se incorporó `evaluateSophiaVerticalWallClimb()` como capa de decisión pura sobre `getSophiaVerticalWallProbePlan()`. Ya no se limita a enumerar coordenadas: reproduce el orden de comprobación de contacto actual/diagonal, soporte normal, espacio de esquina, falso rectángulo, búsqueda invertida de 8 px, huecos de una y dos baldosas, back-check y umbrales de distancia de 20/30 px. También distingue la dirección de transición normal (pared a techo/suelo) de la invertida (pared a suelo/techo), y respeta entrada exclusiva y `disallowWallTrans`.

El evaluador recibe un callback de soporte visible y devuelve una decisión declarativa (`transition`, `snapY`, detención vertical y ruta elegida); no modifica la entidad, no inicia el temporizador y no resuelve plataformas. Esto permite probar el árbol de decisiones sin introducir mutaciones parciales en el motor. **Estado histórico:** la conexión inicial al runtime todavía no cubría soporte de plataformas ni callbacks completos; las secciones posteriores registran cómo se completaron esas integraciones.


## Evaluación ordenada de suelo y techo

Se añadió `evaluateSophiaHorizontalSurfaceClimb()` para la rama no vertical de `checkWallsForClimb()`. La evaluación usa el plan de probes ya extraído y separa soporte normal, falso soporte por hueco, contacto actual/diagonal del techo, esquina libre, búsqueda invertida y los umbrales de 20/30 px. Conserva la diferencia de comportamiento entre suelo y techo: el techo corrige el eje X contra el borde; el suelo solo continúa a la búsqueda invertida cuando la velocidad tangencial se detiene o existe un falso rectángulo.

La rama de plataforma se evalúa primero mediante `planSophiaPlatformEdgeAction()`: desde suelo, abajo en el borde solicita el giro; desde techo, el botón hacia el borde solicita el giro y, si no se solicita, aplica el snap de 8 px. El evaluador devuelve una decisión declarativa y no modifica el jugador ni inicia transiciones. **Estado histórico de esta etapa:** el evaluador ya estaba conectado, pero aún faltaban callbacks y temporizador; la integración posterior habilitó las cuatro orientaciones.


## Decisiones de callbacks de contacto

Se añadió `evaluateSophiaGroundContact()` como traducción pura de las condiciones principales de `groundOnSide()`, `groundAbove()` y `groundBelow()`. Distingue la adhesión a una pared opuesta (incluida la comprobación del tile exterior), la adhesión al techo con sus condiciones de velocidad/mejoras/hover, el desprendimiento al tocar desde abajo el techo y los ajustes de posición en paredes laterales. Los estados `climb` y `wall-transition` conservan sus retornos tempranos.

El resultado declara la acción y los ajustes necesarios; no cambia la entidad ni sustituye los callbacks base de los demás personajes. **Estado histórico:** en esta etapa aún faltaba enlazar las decisiones con la resolución de colisiones; la sección posterior registra los callsites conectados.


## Conexión al runtime y transición temporizada

`evaluateSophiaSurfaceMovement()` se ejecuta al final de la resolución de movimiento de Sophia. Usa la geometría orientada actual, los controles remapeados, tiles visibles de grilla y, cuando existe, el rectángulo de la plataforma que la sostiene. Aplica los snaps normales de pared/techo y entrega el soporte que provocó una transición.

`startSophiaWallTransition()` aplica el offset inicial original (24 px normal / 8 px invertido), valida las mejoras y verifica que los labels SWF tengan exactamente 8/9 fotogramas. La entidad conserva el destino final y el índice de frame. El temporizador `BASE_VERT_TMR` avanza a intervalos de 25 ms; durante la transición se omite la física normal del jugador, pero las plataformas siguen actualizándose y su desplazamiento se aplica al jugador y al destino pendiente. Al terminar se aplican posición, velocidad, orientación y `revScaleX` finales.

El renderer usa el índice de frame real del clip `Sophia` durante la transición y vuelve al label `main` al completarse. Los labels se obtienen del manifiesto cargado (`wallTransStart/End` y `wallTransInvStart/End`), no de números de frame inventados.

**Estado histórico de esta etapa inicial:** el ciclo de `checkWallsForClimb` ya podía iniciar y completar transferencias desde la física, pero todavía faltaban el soporte persistente de plataformas, las colisiones con HRect orientado y la respuesta al daño. Las secciones posteriores documentan esas integraciones y el estado que queda pendiente.


## Desprendimiento por pérdida de soporte (3 de diciembre)

Se conectó al ciclo físico el escaneo de soporte que Sophia ejecuta al final de cada actualización en estado `ST_CLIMB`. Se consultan tres puntos del borde de apoyo (extremos y centro) para pared izquierda, pared derecha o techo; solo si los tres carecen de un tile visible se ejecuta el desprendimiento. Esto evita soltar a Sophia por un hueco puntual cuando todavía queda soporte en otra parte de su HRect.

`detachSophiaFromSurface()` replica la conversión del punto de registro del original: en paredes laterales aplica ±19 px en X y +15.5 px en Y; en techo desplaza +31 px en Y y restaura la escala horizontal invertida. Mantiene la velocidad vertical existente, limpia el estado de plataforma, vuelve a la orientación de suelo y registra el desplazamiento de cámara. El soporte lateral de plataformas, el carry durante transiciones y la adhesión al techo desde la cara inferior de plataformas móviles se integraron en las secciones posteriores.


## Hitbox orientado en contactos de daño y recogida (3 de diciembre)

Se centralizó `getHeroCollisionBounds()`: Sophia devuelve el HRect SWF transformado por orientación y los demás personajes conservan su AABB original. La resolución física, el contacto jugador-enemigo, las barras de fuego, los proyectiles enemigos y la recogida de objetos ya consultan estos límites. Las hitboxes de los ataques del jugador y el daño de proyectiles propios a enemigos no cambian; el alcance aquí es la forma de recibir impactos y recoger objetos mientras Sophia está orientada.


## Daño durante adhesión y transición de Sophia (3 de diciembre)

Se portó el inicio de daño de `Sophia.takeDamageStart()`: si Sophia está adherida a una pared/techo o en una transición temporizada, primero cancela la transferencia y la desprende; solo en suelo aplica el impulso horizontal de daño original. La cancelación limpia el estado del timer y el frame pendiente para impedir que una transición completada tarde vuelva a imponer la orientación anterior. Se añadieron pruebas de daño en pared y durante transición.


## Hitbox en interacciones y armamento

`getHeroCollisionBounds()` devuelve el HRect rotado de Sophia para enemigos, firebars, proyectiles recibidos, recogida de objetos, teletransportadores y otros contactos; para los demás personajes conserva el AABB histórico. El stomp se restringe a la orientación de suelo para no interpretar el movimiento tangencial de pared/techo como caída.

El disparo del cañón usa el remapeo de botones propio de Sophia y los offsets originales de `SophiaBullet` (12/25 px en disparo horizontal y 8/50 px al apuntar hacia arriba), con velocidad de 450 px/s. La dirección respeta `sophiaScaleX` y `revScaleX`.


## Cañón de Sophia: orientación y offsets SWF (3 de diciembre)

El vector del cañón ahora sigue el remapeo específico de los botones de Sophia, que no es idéntico al remapeo de movimiento. Se portaron las direcciones locales de disparo para las cuatro orientaciones y los offsets originales de `SophiaBullet`: disparo horizontal `(12,25)`, disparo hacia arriba `(8,50)`, con signos derivados de `sophiaScaleX`, `revScaleX` y la orientación. La velocidad vuelve a los 450 px/s del original. Las pruebas cubren dirección y posición de salida en las cuatro superficies.


## Soporte persistente de plataformas en paredes y transiciones (3 de diciembre)

Las plataformas móviles ahora continúan actualizándose durante la transición temporizada de Sophia. Cuando la transición parte de una plataforma, el desplazamiento de esta se aplica tanto a la posición actual como al destino pendiente; al completar la transición se conserva el vínculo de soporte. En orientación lateral/techo se preserva dicho vínculo durante la resolución física y se aplica el desplazamiento post-colisión de la plataforma, igual que el carry de suelo. Se añadieron pruebas de movimiento durante transición y de carry tras adhesión lateral.


## Estado verificado (3 de diciembre, commit a02f529)

- Escalada, transiciones y callbacks de contacto conectados al runtime.
- Soporte lateral de plataformas móviles, carry durante la transición y carry después de la adhesión.
- Daño cancela transferencias y desprende a Sophia de paredes/techo.
- HRect orientada para colisiones recibidas, recogidas e interacciones; cañón con remapeo y offsets SWF.
- Pendiente: adhesión desde la cara inferior de plataformas al techo, prueba visual del usuario y comparación final de cámara/animaciones.
- CI: 153 pruebas aprobadas, TypeScript y build correctos.


## Adhesión al techo desde la cara inferior de plataformas (3 de diciembre)

Se conectó `groundAbove()` al contacto ascendente con la cara inferior de plataformas móviles. Se exige solapamiento horizontal y cruce real del borde inferior durante movimiento ascendente; el evaluador mantiene las mismas condiciones de upgrades, velocidad, down y hover que para tiles. Si se permite la adhesión, Sophia se coloca en el borde inferior de la plataforma y conserva su ID/posición como soporte persistente. Si no se permite, se resuelve el golpe inferior sin atravesar la plataforma. También se eliminó un bloque duplicado de evaluación de contacto con tiles.

## Temporizador de transición: recuperación de ticks atrasados (3 de diciembre)

El acumulador de `BASE_VERT_TMR` procesa ahora todos los intervalos completos de 25 ms que hayan transcurrido en una actualización. Si el navegador entrega un frame tardío (por ejemplo, 50 ms), se avanzan dos eventos del temporizador en lugar de perder uno y alargar la transición. La finalización sigue ocurriendo en el evento posterior al fotograma final del label, como en `baseVertTmrHandler()`. Se añadió una prueba de regresión para el caso de 50 ms.


## Escala de orientación y dirección local (3 de diciembre)

La escala local de Sophia (`sophiaScaleX`) se mantiene sincronizada con la dirección de movimiento local en cada actualización, igual que `Sophia.movePlayer()` en AS3. Esto es independiente de `revScaleX`, que sigue representando la inversión visual asociada a la orientación de pared/techo. La sincronización evita que, después de una transición, el sprite y el cañón sigan usando una dirección anterior mientras `facing` ya cambió. Una prueba de integración cubre la inversión de dirección tras inicializar la geometría de superficie.


## Verificación de escala local (3 de diciembre)

La prueba de integración añadida para el commit `6b82512` confirma que cambiar de dirección actualiza `facing`, `sophiaScaleX` y la escala devuelta al renderer. CI: 156 pruebas aprobadas, comprobación TypeScript y build satisfactorios.


## Salto orientado y armas secundarias — 3 de diciembre de 2026

- El salto de Sophia utiliza `JUMP_PWR = 400`, tramos de 82 px en suelo/techo y 130 px en paredes. En el techo el impulso es descendente; en paredes es perpendicular y conserva la velocidad tangencial. El desprendimiento reutiliza la conversión de hitbox/registration point de `detachSophiaFromSurface()`.
- Durante `jumpRise` no se ejecuta el evaluador de escalada, evitando que la lógica de adhesión corrija la trayectoria de salto.
- Los pickups originales `UPG_crusher`, `UPG_hyper`, `UPG_missile`, `UPG_homingMissile`, `REG_missileAmmo` y `REG_homingMissileAmmo` se traducen a las claves/armas internas del port.
- El triple misil usa tres trayectorias (central y dos laterales); el homing usa selección de objetivo visible por distancia, aceleración, retarget y expiración sin objetivo.
- Verificación remota en `fd3e962`: 164 pruebas aprobadas; TypeScript y build correctos. La comparación visual y la paridad exacta de colisiones/animaciones siguen pendientes.


## Movimiento acuático vertical de Sophia (4 de diciembre de 2026)

La función TypeScript `updateSophiaWaterMovement()` se añadió en `c96d90e` para reproducir la aceleración vertical original de 900 px/s², la fricción exponencial asimétrica (`FY_WATER_PSV = 0.0000001` al descender y `FY_WATER_NGV = 0.01` al ascender) y el desplazamiento neutral de un píxel por actualización. La segunda inspección afinó el límite: `Sophia.enterWater()` asigna `VY_MAX_WATER=190` en agua normal y `MAX_SPEED_CLIMB_WATER=80` mientras `cState == ST_CLIMB`. El port selecciona 80 px/s con `wallClinging` (representación TS del estado `ST_CLIMB`) y 190 px/s en los demás estados acuáticos. `climbingVine` representa el estado AS3 distinto `ST_VINE`, por lo que no selecciona el límite de escalada de pared. El límite no depende de `sophiaVertical`. El comportamiento solo se aplica en agua, sin apoyo en suelo y fuera del tramo fijo de salto (`jumpRise`), respetando los controles ya remapeados por orientación.

Las pruebas cubren aceleración y límite, fricción y deriva neutral, y las exclusiones de suelo/salto. Este cambio corrige el movimiento vertical de nado; no certifica todavía toda la física acuática (entrada/salida del agua, límites de velocidad horizontal, colisiones ni animación de ruedas).
