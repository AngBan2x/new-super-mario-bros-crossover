# Investigación comparativa: SMBC 3.1.21 y 4.0 Experimental

Fecha: 2026-12-04  
Rama examinada: `gpt/web-port`  
Objetivo: identificar evidencia técnica reutilizable de 4.0 sin desplazar a 3.1.21 como referencia de paridad funcional.

## 1. Conclusión ejecutiva

La versión 4.0 no es una actualización menor del ejecutable Flash. Es una reconstrucción de la aplicación sobre Unity WebGL, con código C# compilado mediante IL2CPP y una arquitectura basada en entidades, componentes, configuraciones/blueprints y servicios. El paquete archivado contiene recursos de juego y metadatos de tipos, pero no contiene el código fuente C# legible de la implementación. Por ello, permite demostrar la tecnología, las dependencias, los nombres de sistemas y parte de la estructura de datos; no permite demostrar por sí solo la semántica completa de cada mecánica.

La versión 3.1.21 sigue siendo la autoridad para el port 1:1. Su fuente AS3 está publicada por el desarrollador en `JayPavlina/super-mario-bros-crossover`; el README de ese repositorio identifica expresamente el código como la versión final 3.1.21, publicada el 27-12-2013. El archivo SWF incluido en el ZIP Trilogy coincide en tamaño con los 7,626,032 bytes observados localmente.

**Resultado práctico:** podemos tomar de 4.0 patrones de organización, separación de responsabilidades, configuración de controles, física basada en componentes, servicios de contenido/audio y gestión de entidades; no debemos copiar valores de movimiento, colisiones, temporizadores, armas, animaciones o reglas de Sophia desde 4.0 sin comparación de comportamiento contra AS3 3.1.21.

## 2. Material inspeccionado y límites de procedencia

### 2.1 Paquete 3.1.21

Archivo suministrado: `Super Mario Bros Crossover Trilogy.zip`.

- Contiene tres SWF históricos: 1.2.03, 2.1.11 y 3.1.21.
- El SWF 3.1.21 tiene 7,626,032 bytes y firma Flash `FWS`, versión 17.
- El paquete contiene además datos de guardado separados por generación y un archivo CHEATS.
- El ZIP no contiene los fuentes AS3 legibles. Para la inspección de código se consultó el repositorio público del desarrollador, cuyo README identifica la fuente como la versión final 3.1.21.

SHA-256:
- ZIP Trilogy: `4996943c7900ef6e9f6af7df0ff00064d53770c7c16378ca8d3eb3265b6149ce`
- SWF 3.1.21: `ecf7c70cbf8dfad43c092f247e2b16dff67272bd092d184eb062089c6d9e5163`

### 2.2 Paquete 4.0

Archivo suministrado: `SuperMarioCrossoverOffline.zip`.

- Contiene un SWF 3.1.21 de 42,699,698 bytes y un archivo interno `SMBC4.zip` de 50,080,459 bytes.
- `SMBC4.zip` contiene un build Unity WebGL: `Index.html`, loader JavaScript, configuración JSON, módulos `.unityweb`, `data.unity3d`, `global-metadata.dat` y recursos compartidos.
- La configuración declara `companyName: Exploding Rabbit`, `productName: Super Mario Bros. Crossover` y compatibilidad WebGL 2.0 / WebGL 1.0.
- El ejecutable de juego está compilado como WebAssembly/IL2CPP. Los metadatos permiten extraer nombres de tipos, métodos, componentes y recursos, pero no reconstruir fielmente los cuerpos de métodos C#.
- El archivo archivado incluye también un ejecutable HFS y una configuración VFS para servir el build por HTTP local. No se ejecutó el build en navegador en esta investigación.

SHA-256:
- ZIP Offline: `38ec9ba4e5d92e1e793c3b93c7216dbc7716dc69fdcb069da48aa143866e18bf`
- ZIP interno SMBC4: `60e5bcaced407d2b5df7edafb696dd5fc8059d0f695c5c39f1f18b0c2937faad`

### 2.3 Límites importantes

No se ha afirmado equivalencia visual ni funcional entre ambos juegos. No se ha extraído ni inspeccionado en ejecución cada escena, prefab, ScriptableObject o animación de Unity. Tampoco se dispone de los fuentes originales C# de 4.0. Los hallazgos específicos de 4.0 descritos abajo son de tres clases:

- **Confirmado por metadatos/binarios:** nombres, dependencias, estructura de build y recursos presentes.
- **Inferencia arquitectónica:** el papel probable de componentes/sistemas deducido de sus nombres y relaciones.
- **Pendiente de ejecución:** comportamiento observable que requiere abrir la preview y realizar pruebas controladas.

## 3. Hallazgos de la versión 3.1.21 (referencia funcional)

### 3.1 Roster y estructura de personajes

`CharacterInfo.as` declara diez personajes activos y sus asociaciones con juegos:

1. Bass
2. Bill
3. Link
4. Luigi
5. Mario
6. Mega Man
7. Ryu
8. Samus
9. Simon
10. Sophia III

La enumeración se construye desde las constantes de `CharacterInfo` y se ordena por `CHAR_NUM`. Por tanto, la lista es una fuente directa y no una lista reconstruida desde una wiki.

El comentario de `CharacterInfo.as` también describe el proceso de incorporación de un personaje: información en CharacterInfo, clase en `com.smbc.characters`, skin en `BmdInfo`, registro en GraphicsManager, música y MovieClipInfo, además de PickupInfo. Esto muestra que el personaje original no es solo una animación o un sprite: está integrado con gameplay, recursos, audio, pickups y registro global.

### 3.2 Sophia III: comportamiento original explícito

La clase `src/com/smbc/characters/Sophia.as` contiene 3,447 líneas y concentra reglas específicas que no deben reducirse a un controlador genérico de plataforma.

Contratos confirmados en el fuente:

- Las cuatro orientaciones están representadas por rotaciones discretas: suelo 0°, pared izquierda 90°, pared derecha -90° y techo 180°.
- El movimiento cambia de eje cuando `vertical` está activo: izquierda/derecha pasan a controlar el eje vertical. El signo de la velocidad y los botones direccionales determinan el sentido.
- `movePlayer()` retorna inmediatamente durante `ST_WALL_TRANS`; durante una transición no se sigue aplicando aceleración de desplazamiento.
- El salto usa impulso 400, con recorrido de referencia 82 px en vertical y 130 px en horizontal. El eje y el signo dependen de la orientación de la superficie.
- El salto se representa como un segmento con `jumpEnd`; `checkState()` limita la posición al objetivo y termina `jumpRise` al alcanzar el final. En techo/pared también ejecuta el desprendimiento de la superficie.
- La búsqueda de superficies está implementada en `checkWallsForClimb()` y separa orientación horizontal/vertical, movimiento normal/invertido, detección de suelo, espacio libre, huecos pequeños, plataformas y transiciones solicitadas por botones.
- Los controles de salto, hover, ataque y arma secundaria tienen rutas diferentes. Por ejemplo, el hover se activa desde `pressJmpBtn()` solo bajo condiciones de estado, upgrade, combustible y superficie; soltar el botón tiene un tratamiento distinto según `releasedJumpBtn` y `hover`.
- El hover consume una unidad cada 300 ms y recupera una unidad cada 2,000 ms; usa temporizadores separados de pérdida/ganancia.
- El HUD `SophiaHoverBar.as` se posiciona en (30,100) y selecciona el frame `hoverRemaining + 1`.
- Los misiles normales y homing tienen ciclos, cantidades, límites simultáneos y selección de objetivo distintos.

Esto confirma que los problemas de Sophia que estamos corrigiendo deben seguir basándose en el código AS3, en clips y en la geometría extraída del SWF, no en una interpretación genérica del sistema de movimiento de Unity.

### 3.3 Ajustes globales y compatibilidad

`GameSettings.as` confirma valores por defecto y compatibilidad clásica, entre ellos:
- `VERSION_NUMBER = Versions.V_3_121`.
- 30 FPS bloqueados y 60 FPS desbloqueados.
- `classicSpecialInput` altera el uso de combinaciones de botones de ciertos personajes, incluida Sophia.
- `sophiaWeapon` selecciona el arma inicial configurada.

La simulación web actual debe preservar la semántica temporal del original, incluso si su renderizado se ejecuta a una frecuencia distinta.

## 4. Hallazgos de la versión 4.0 Experimental

### 4.1 Tecnología y build

Confirmado en el build suministrado:

- Unity WebGL, con soporte declarado para WebGL 1 y 2.
- Código compilado a WebAssembly mediante IL2CPP.
- Datos del juego empaquetados en `data.unity3d`, con `global-metadata.dat` y recursos compartidos.
- Loader Unity que descarga el módulo y los datos de build.
- El archivo de configuración no declara una resolución fija de gameplay. Por tanto, la afirmación previa de que 4.0 usa necesariamente un viewport de 960×600 no queda demostrada por el paquete inspeccionado y no debe tratarse como contrato.

La versión 4.0 se describe como una preview experimental en el registro del paquete. El episodio de Exploding Rabbit del 21-11-2018 trata expresamente la preview WebGL, Game Music Emu, por qué no se podía reutilizar directamente el Flash y la adopción de EcsRx. Es evidencia primaria de contexto de desarrollo, no una especificación completa de mecánicas.

### 4.2 Arquitectura observable en metadatos

Los metadatos contienen namespaces y tipos que evidencian una arquitectura de juego por entidades/componentes:

- `EcsRx.Unity`, `EcsRx.Unity.Systems`, `EcsRx.Unity.Installers`.
- `Zenject` / `ZenAutoInjecter` para composición e inyección.
- `ExplodingRabbit.EcsRx_` y servicios de creación/consulta de entidades.
- `BlueprintMonoBehaviour`, `ComponentConfig`, `createWithBlueprint`, `spawnPooledViewInSection`.
- `Rewired` para entrada.
- `UnityEngine.Tilemaps` para mapas de tiles.
- `FMOD` y servicios de audio.
- `TextMeshPro` para texto UI.

Los componentes de gameplay que aparecen en los metadatos incluyen, entre otros:

**Movimiento y estados**
- `MoveableComponentConfig`
- `AcceleratedMovementComponentConfig`
- `ConstantSpeedLocomotionComponentConfig`
- `ConstantSpeedJumpComponentConfig`
- `ImpulseJumpComponentConfig`
- `AerialDampingComponentConfig`
- `AerialVerticalThrusterComponentConfig`
- `MovementDirectionComponentConfig`
- `MovementStateComponentConfig`
- `GroundableComponentConfig`, `FallableComponentConfig`
- `WallToucherComponentConfig`, `CeilingToucherComponentConfig`
- `VineComponentConfig`, `PipeTransportableComponentConfig`
- `ToggleCrouchBehaviorComponentConfig`, `HoldDownCrouchBehaviorComponentConfig`

**Combate y daño**
- `ShooterComponentConfig`, `ShootOnPerformActionComponentConfig`, `ShootOnAnimationEventComponentConfig`
- `ActionPerformerComponentConfig`, `AutoActionPerformerComponentConfig`
- `HealthComponentConfig`, `AttackableComponentConfig`, `AttackerComponentConfig`
- `KillableComponentConfig`, `InvulnerableForDurationAfterTakingDamageComponentConfig`
- `DestroyOnAttackDeliveredComponentConfig`

**Colisiones, mundo y ciclo de vida**
- `RectangleColliderComponentConfigMonoBehaviour`, `CircleColliderComponentConfigMonoBehaviour`
- `TouchingCollidersComponentConfig`, `CollisionStartedComponentConfig`, `SensorCollisionStartedComponentConfig`
- `IsObstacleComponentConfig`, `TileInstanceComponentConfig`
- `BumpableComponentConfig`, `BounceableBlockComponentConfig`
- `TimersComponentConfig`, `PoolableComponentConfig`, `DestroyAfterDelayComponentConfig`

Los nombres permiten inferir un diseño en que el comportamiento se compone mediante configuraciones y componentes reutilizables. No prueban por sí solos el orden de ejecución, los valores numéricos ni el comportamiento final de cada personaje.

### 4.3 Roster y recursos

Los recursos serializados contienen identificadores de personajes `bill`, `link`, `mario`, `bass`, `megaMan`, `ryu`, `samus`, `simon` y `sophia`, además de hojas de sprites y tablas de skins asociadas. No se encontró un identificador de personaje `luigi` en la tabla de IDs extraída; aparece el texto “Space Luigi” en datos de skins, lo cual no equivale a un personaje jugable separado.

La lectura más sólida es que el paquete 4.0 incluye datos de al menos esos nueve IDs de personaje y no ofrece evidencia de un Luigi independiente. Esta conclusión se mantiene como **provisional** hasta verificar el selector de personajes ejecutando la preview: los recursos pueden incluir datos no expuestos en la ruta jugable o excluir recursos por otros motivos.

Los datos también incluyen nombres de packs/temas como `LostLevels` y `Demon Returns`, además de `level-1.exm4` y datos de áreas. “Demon Returns” es un nombre de tema/skin detectado en los recursos; no hay evidencia de un personaje llamado “Demon Prince”. La afirmación anterior sobre Demon Prince no estaba sustentada y queda corregida.

### 4.4 Flujo de pantallas y contenido

Los metadatos contienen nombres como:
- `openingLogos`
- `disclaimer`
- `titleScreen`
- `contenderSelect`
- `preAreaScreen`
- `areaSelect`
- `previewWarning`

También aparecen servicios de selección `ContenderService`, `contenderSelectService`, datos de `ContenderConfigBase`, `ContenderScriptableObject`, `CharacterDefinition` y `characterDefinitionsJsonPath`.

Esto evidencia que 4.0 reorganizó la selección de personajes y el flujo de pantallas. No demuestra que el flujo sea más completo o más fiel: la preview debe probarse para identificar qué rutas realmente funcionan.

## 5. Diferencias estructurales y qué podemos aprovechar

| Área | 3.1.21 AS3 | 4.0 Unity | Aplicación prudente al port |
|---|---|---|---|
| Personajes | Clases especializadas y registros globales | IDs, datos de contender y configuraciones | Mantener datos declarativos donde no alteren reglas; conservar lógica específica por personaje |
| Movimiento | Física y estados en Character/subclases | Componentes de movimiento especializados | Separar fuerzas, locomoción, salto, estado aéreo y contactos; preservar el orden AS3 |
| Sophia | Máquina de estados y geometría específica | Componentes genéricos detectados, sin fuente legible específica | No reemplazar su lógica de orientación/superficie por un controlador genérico |
| Combate | Ataques/proyectiles específicos y callbacks de animación | Shooter/Action/AnimationEvent configs | Mantener eventos de animación y ciclos de proyectil como contratos explícitos |
| Colisiones | HitTester, HRect/ARect, Ground y reglas particulares | Colliders, ray/box casts, sensors y Tilemaps | Separar geometría de contacto de respuesta de gameplay; no usar AABB genéricas donde AS3 usa hitboxes concretas |
| Datos de nivel | XML de packs y clases Game/ThemeGroup | Datos serializados y archivos de área/blueprint | Usar registros/datos versionados, pero validar cada tile y transición contra los XML/SWF |
| Entrada | Botones y callbacks de pulsación/liberación | Rewired y acciones configurables | Mantener acciones abstractas, sin perder edge events ni orden press/release |
| Audio | SoundManager y emulación de música | FMOD y Game Music Emu | Mantener eventos de audio desacoplados de la física y medir latencia/cadencia |
| Entidades | Ciclo de vida ligado al motor Flash | Creación por blueprint y pooling | Pooling solo si se demuestra necesario; evitar añadir complejidad sin beneficio medido |
| UI | Menús y pantallas integradas al juego | Servicios/vistas Unity | Conservar la composición original 512×480 y el flujo original, no copiar automáticamente el layout de preview |

## 6. Decisiones recomendadas para el proyecto 1:1

### Adoptar

1. **Separación explícita de capacidades:** movimiento horizontal/vertical, salto, gravedad, damping, disparo, daño, invulnerabilidad, colisión y animación deben ser módulos distinguibles, sin perder el estado/orden original.
2. **Datos declarativos para catálogos:** personajes, skins, armas, sonidos, niveles y parámetros que en AS3 son tablas/registros pueden seguir siendo datos tipados y trazables.
3. **Servicios con límites claros:** entrada, audio, carga de recursos, cámara, niveles y creación/destrucción de entidades no deben depender circularmente del renderer.
4. **Eventos de animación:** mantener disparos/impactos ligados a frames/eventos cuando el original los liga a ellos; no sustituirlos por temporizadores aproximados.
5. **Pruebas por capacidad y por personaje:** los componentes compartidos requieren una matriz que compruebe también sus excepciones específicas.

### No adoptar sin evidencia

1. Valores de movimiento o colisión de 4.0.
2. Cambios de roster, selección, skins o packs.
3. Sustitución de física AS3 por componentes genéricos de Unity.
4. Frecuencia de simulación, temporizadores o comportamiento de entrada de la preview.
5. Cambios visuales o de UI que no estén en 3.1.21.

### No portar como dependencia

No se recomienda incorporar EcsRx, Zenject, Rewired, FMOD ni sistemas internos de Unity al proyecto web. Sus responsabilidades pueden cubrirse con los módulos nativos/actuales del port. La arquitectura debe tomar las ideas, no reproducir la pila tecnológica ni sus capas.

## 7. Trabajo de seguimiento derivado

1. Ejecutar la preview 4.0 en un navegador con servidor HTTP local y registrar la pantalla inicial, selector, roster y cada ruta de nivel funcional.
2. Capturar sesiones reproducibles por personaje, con la misma entrada y geometría cuando el nivel exista en ambas versiones.
3. Comparar por separado: movimiento, salto, aceleración/frenado, gravedad, colisiones, daño, armas, munición, animaciones, audio y transiciones de nivel.
4. Extraer/inspeccionar ScriptableObjects, blueprints y datos de áreas del contenedor Unity con una herramienta compatible con la versión del build; no asumir que los nombres de metadatos describen toda la configuración.
5. Crear una matriz 3.1.21 ↔ 4.0 ↔ port TypeScript y clasificar cada diferencia como: cambio intencional de 4.0, regresión de 4.0, contenido ausente o inconcluso.
6. Priorizar en el port únicamente las discrepancias respecto a 3.1.21. Una diferencia 3.1.21 ↔ 4.0 no es por sí misma un bug del port.

## 8. Fuentes y referencias

### Fuentes primarias
- Código fuente AS3 final del desarrollador: https://github.com/JayPavlina/super-mario-bros-crossover
- `CharacterInfo.as`: https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/data/CharacterInfo.as
- `Sophia.as`: https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/characters/Sophia.as
- `GameSettings.as`: https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/data/GameSettings.as
- Podcast de Exploding Rabbit, “Super Mario Crosses Over to WebGL”, 21-11-2018: https://www.listennotes.com/podcasts/exploding-rabbit/super-mario-crosses-over-to-7IMk3OzRwXH/

### Fuentes secundarias/contextuales
- Ficha del episodio con marcas de tiempo y temas tratados: https://podimo.com/mx/shows/exploding-rabbit-podcast/episode/020801fd-ffa1-4439-9298-1db0a619f96f
- README del código AS3 confirma que corresponde a 3.1.21 y su fecha de publicación.

## 9. Estado de certeza

| Hallazgo | Estado |
|---|---|
| 3.1.21 es la versión final publicada el 27-12-2013 | Confirmado por README del repositorio fuente |
| 3.1.21 contiene diez personajes activos | Confirmado por `CharacterInfo.as` |
| 4.0 es un build Unity WebGL/IL2CPP | Confirmado por archivos del build y configuración |
| 4.0 usa EcsRx y componentes configurables | Confirmado por nombres de tipos/metadatos; semántica interna parcialmente inferida |
| 4.0 tiene datos de al menos nueve IDs de personaje | Confirmado por IDs extraídos del paquete; disponibilidad jugable pendiente |
| 4.0 no ofrece Luigi como ID independiente | Evidencia binaria negativa/provisional; validar selector en ejecución |
| 4.0 contiene un personaje “Demon Prince” | No sustentado; no encontrado. “Demon Returns” es dato de tema/skin |
| 4.0 tiene paridad completa con 3.1.21 | No demostrado |
| La preview 4.0 puede servir como autoridad para el port 1:1 | No; solo fuente complementaria |

**Criterio final:** el port sigue apuntando a 3.1.21. 4.0 se conserva como fuente auxiliar para arquitectura, contenido y posibles decisiones de diseño, siempre que cada adopción funcional se valide contra el original AS3 y el SWF.
