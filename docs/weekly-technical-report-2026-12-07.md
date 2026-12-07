# Informe técnico semanal — 7 de diciembre de 2026

## Resumen ejecutivo

Durante el periodo revisado se avanzó en la paridad del port React/TypeScript/Canvas con **Super Mario Bros. Crossover 3.1.21**. Hay correcciones documentadas y respaldadas por código fuente AS3 y regresiones automatizadas, especialmente en física, proyectiles, pickups, armas iniciales y Sophia. También se completó una auditoría comparativa de la Fase 3 de otra rama, de la que surgieron tres discrepancias concretas para trasladar de forma selectiva.

La investigación más reciente de renderizado no ha producido todavía una corrección: se cerró la inspección de `drawPlayer()` y `drawClipFrame()`, pero no se identificó un desplazamiento vertical global ni se confirmó la causa del aparente desfase de un tile.

**Estado global:** paridad parcial. No hay base para declarar paridad 1:1. La inspección del SWF/EXE original continúa siendo estática; no se ejecutan esos binarios.

## 1. Hallazgos confirmados

### 1.1 Auditoría de la rama Claude — 6 de diciembre

Se comparó estáticamente `claude/web-port-scaffold` con `gpt/web-port` y con las fuentes AS3 originales. La rama Claude es una aplicación separada basada en Phaser 4; el port objetivo usa React 19, TypeScript y Canvas 2D. No se recomienda integrar la rama completa ni hacer cherry-pick masivo.

Se identificaron tres diferencias de paridad que sí tienen sustento en las fuentes originales:

| Prioridad | Sistema | Port actual observado | Contrato original AS3 | Estado |
|---|---|---|---|---|
| P1 | Teleportadores de laberinto | No registra checkpoints ni aplica reglas all/any y reset completas; al activar el inicio fija X/Y y velocidad | `Teleporter.as` exige todos los checkpoints en inicio normal, cualquiera en `startOne`, reinicia teleporters y `Character.teleport(offset)` aplica desplazamiento horizontal sin cambiar Y ni velocidad | Pendiente |
| P1 | Entrada a tuberías | Usa 72 px/s | `Character.as` define 50 px/s para tuberías verticales y horizontales | Pendiente |
| P2 | Bloques MultiCoin | Inicializa 10 monedas | `Brick.as` define un máximo de 15 | Pendiente |

También se determinó que no debe copiarse el periodo de puntuación de tiempo de la rama Claude: el port actual conserva un acumulador de 10 ms alineado con la referencia original, mientras la implementación Claude usa un periodo aproximado distinto. La auditoría encontró además una aserción vacía (`... || true`) en una prueba de Claude; sus tests no deben tomarse como certificación del port objetivo.

Referencia: [Auditoría Claude Fase 3](./claude-phase3-audit-2026-12-06.md).

### 1.2 Sophia — comparación AS3 ↔ TypeScript

Las revisiones de Sophia documentan varias correcciones ya presentes en la rama:

- Drops de munición sincronizados con el final de `SophiaExplosion.enemyDieEnd`, con fade al 65 % tras 4 s y eliminación a los 7 s.
- Diferenciación de Triple Missiles y Homing Missiles: trayectoria, rotación, colisiones con terreno y bloques y duración.
- Los misiles homing inactivos conservan velocidad y siguen avanzando en pantalla durante la ventana de expiración; no quedan congelados.
- Selección de objetivo de homing conserva el comportamiento peculiar de orden de iteración del original, en vez de sustituirlo por una búsqueda de mínimo global.
- Movimiento en agua, topes de velocidad, fricción y hundimiento neutral.
- Matriz de transiciones de pared vertical ampliada con pruebas derivadas de la geometría de hitbox.
- Facing, giro del chasis, ciclo de ruedas, apuntado vertical progresivo y rebote del chasis con temporizadores.
- Correcciones de la secuencia de asta: desprendimiento, facing y auto-marcha de Sophia.

La revisión identifica todavía brechas de cobertura: las cuatro orientaciones de disparo y sus hitboxes, transiciones completas entre suelo/pared/techo, temporizadores bajo pausas/agua/hover, lifecycle de munición y validación completa del final de nivel. La prueba manual en navegador reportada anteriormente encontró discrepancias de proyectiles, escalada, power-ups y final de nivel; algunas fueron corregidas en código, pero no todas tienen aceptación visual posterior registrada.

Referencias:
- [Hallazgos de playtest de Sophia](./sophia-playtest-findings-2026-12-03.md)
- [Revisión Sophia AS3 ↔ TypeScript](./sophia-as3-typescript-review-2026-12-04.md)

### 1.3 Campañas y estructura del juego

La extracción estática anterior confirmó tres campañas:

- SMB: 33 niveles / 62 áreas.
- The Lost Levels: 52 niveles / 110 áreas.
- Super Mario Bros. Special: 32 niveles / 74 áreas.

También se confirmó el registro de diez personajes jugables: Bass, Bill, Link, Luigi, Mario, Mega Man, Ryu, Samus, Simon y Sophia. La extracción reportada contiene 573 PNG, 267 hojas BmdInfo, 289 fondos, 189 manifiestos MovieClip y 12 efectos de sonido.

La extracción y `--check` fueron reportados como completados correctamente en Codespaces en la ronda anterior. Estos datos son una línea base documentada; no se repitió la extracción durante esta revisión.

## 2. Correcciones implementadas y evidencia de pruebas

### 2.1 Correcciones funcionales documentadas

Los informes anteriores registran las siguientes correcciones con referencias a fuentes AS3 y commits:

- Consumo de la carga de salto normal al abandonar una plataforma, evitando saltar desde el aire por una carga/coyote time residual.
- Interacción de proyectiles de jugador con ladrillos y bloques `?`, respetando la excepción `doesntHitBricks` de las bolas de fuego de Mario.
- Boomerang normal y mágico de Link: al impactar, inicia el retorno sin restar HP al enemigo.
- Normalización del prefijo original `UPG_` en pickups de campaña.
- Loadouts iniciales: Link conserva el boomerang; los demás personajes no reciben subarmas antes de desbloquearlas.
- Sophia: correcciones enumeradas en la sección anterior.
- Cámara horizontal: se reemplazó el seguimiento interpolado por scroll horizontal bidireccional basado en el umbral predeterminado de 256 px, con límites del nivel. Los casos especiales de scroll siguen pendientes.
- Mario/Luigi: se portaron valores específicos de aceleración, fricción, velocidades y salto variable, sin afirmar que toda su física esté completa.
- Profundidad de render, mástil, bandera de castillo, banner TitleBmp y mappings de SFX recibieron cambios documentados en el informe del 2 de diciembre.

### 2.2 Pruebas registradas

- En la ronda de correcciones iniciales, el usuario reportó **31/31 pruebas aprobadas**, `npm run lint` sin errores y `npm run build` completado. La ejecución fue compartida desde Codespaces; no fue ejecutada desde esta sesión.
- Los informes posteriores registran varias ejecuciones históricas de CI para Sophia, incluyendo runs con 262, 268, 275 y 276 tests aprobados, y una ejecución de 283 tests, TypeScript y build aprobados en un commit específico.
- La auditoría del 6 de diciembre documenta 389 tests, TypeScript y build aprobados para el HEAD que inspeccionó en esa revisión (`51949bcf4332a2540eb47f78f954b73536478cd5`). La consulta de checks de CI no aportó evidencia de que ese resultado corresponda a una ejecución aprobada del HEAD actual; por tanto, se conserva como evidencia histórica documentada, no como validación vigente.
- No se ejecutaron tests, lint, build ni pruebas manuales durante esta revisión semanal.

Los resultados de distintos commits no deben sumarse ni presentarse como si validaran el mismo SHA.

## 3. Investigación de renderizado realizada esta semana

Se continuó el diagnóstico del problema reportado de personajes y enemigos que parecen quedar un tile por encima del suelo.

### Hechos observados en el código compartido

- Las ramas de `drawPlayer()` para los personajes inspeccionados pasan `p.x, p.y` directamente a `drawClipFrame()`.
- El fallback dibuja el rectángulo entre `p.y - p.height` y `p.y`, coherente con el anclaje inferior usado por la simulación.
- `drawClipFrame()` restaura el contexto con `ctx.restore()` y devuelve `drewAny`.
- Las llamadas recursivas a subclips utilizan sus coordenadas locales y heredan las opciones del padre, sobrescribiendo facing/escala/rotación del subclip.
- No se encontró un desplazamiento vertical global en el cierre de `drawPlayer()` ni una transformación residual evidente del canvas en el cierre de `drawClipFrame()`.
- Los manifiestos MovieClip no están como archivos individuales en `public/assets/extracted`; la estructura encontrada contiene `assets-manifest.json`, `sprites-manifest.json` y `sfx-manifest.json`. La búsqueda de nombres individuales falló porque se asumió una ruta/nombre de archivo incorrectos, no porque se haya demostrado que los datos no existan.

### Hipótesis todavía abiertas

- La discrepancia podría estar en la conversión/extracción de offsets, puntos de registro o escala de los símbolos Flash.
- También podría estar en la relación entre anclaje de simulación, hitboxes y offsets de las capas MovieClip.
- No hay evidencia suficiente para atribuir el problema a `drawPlayer()`, a `drawClipFrame()`, a spawn o a la física.

**No se implementó una corrección vertical.** No se deben desplazar globalmente los personajes, cambiar `spawnY`, gravedad o colisiones, ni aplicar un parche de 32 px sin identificar primero la causa raíz.

El siguiente comando de inspección propuesto para Codespaces debe leer los objetos relevantes dentro de `sprites-manifest.json`, el bloque de construcción de capas de `scripts/extract_smbc_assets.py` (aprox. líneas 960–1085) y la definición de `MovieClipInfo.as`. Esa inspección aún no se ha ejecutado/compartido.

## 4. Problemas pendientes

### Prioridad alta

1. Corregir teleporters de laberinto conforme a `Teleporter.as` y `Character.teleport()`, con pruebas all/any/reset y conservación de Y/velocidad.
2. Corregir velocidad de tuberías de 72 a 50 px/s y verificar entrada/salida vertical y horizontal.
3. Corregir MultiCoin de 10 a 15 monedas y probar límite y temporizador.
4. Cerrar aceptación manual de Sophia: cuatro orientaciones de disparo, adhesión/transferencias, drops, pickups, ammo y secuencia de nivel.
5. Reproducir el bloqueo reportado de Samus en The Lost Levels / Hard; falta nivel, área y obstáculo exactos.

### Prioridad media

6. Resolver la causa del desfase vertical mediante comparación de datos del manifiesto, registro de símbolos, offsets, hitboxes y coordenadas de simulación.
7. Completar los estados especiales de cámara: auto-scroll, Bowser/axe, scroll forzado, jugador descentrado, `keepPlayerOnRight` y overrides.
8. Auditar la paridad específica de las tres campañas; extracción y parseo no equivalen a validación de navegación y gameplay de cada área.
9. Completar la auditoría de proyectiles, armas, pickups y persistencia de upgrades de los demás personajes.
10. Completar cobertura de audio, música, transiciones y secuencias audiovisuales. Los bancos NSF/NSFE, GBS, SPC y VGM/VGZ citados por el original no aparecen en el árbol versionado inspeccionado.

## 5. Próximos pasos recomendados

1. Trasladar una discrepancia por commit: teleporters, tuberías y MultiCoin, cada uno con referencia AS3 y pruebas de regresión propias.
2. Ejecutar `bun run test`, `bun run lint`, `bun run build` en el SHA exacto de cada cambio; ejecutar también `bun run extract:check` si se toca el extractor/manifiestos.
3. Continuar el análisis de `sprites-manifest.json` y del extractor para rastrear registro y coordenadas de capas; no introducir offsets compensatorios antes de verificar los datos.
4. Obtener del usuario el escenario exacto del bloqueo de Samus (nivel/área/obstáculo) antes de modificar lógica.
5. Restaurar una URL de preview válida del puerto 3000 en Codespaces y registrar pruebas manuales comparables con el original, incluyendo commit, configuración, pasos y evidencia.
6. Mantener las reglas de [desarrollo](./development-rules.md): fuente AS3 como referencia, cambios pequeños, pruebas de regresión, validación manual donde aplique y reporte honesto de SHA/resultados.

## 6. Límites de esta revisión

- Se inspeccionaron documentos del repositorio en GitHub y fragmentos de código compartidos en la conversación; no se abrió ni ejecutó el Codespace.
- No se ejecutó el SWF ni el EXE original.
- No se generaron commits de corrección de gameplay durante la investigación de renderizado descrita aquí.
- Los resultados de pruebas citados son históricos y proceden de los informes/ejecuciones allí documentados; no certifican el HEAD actual.
- La rama y el commit exacto deben comprobarse en Codespaces antes de iniciar una nueva tanda de cambios.

## Documentación relacionada

- [Reglas de desarrollo](./development-rules.md)
- [Informe de revisión del 4 de diciembre](./review-report-2026-12-04.md)
- [Auditoría Claude Fase 3 del 6 de diciembre](./claude-phase3-audit-2026-12-06.md)
- [Revisión Sophia AS3 ↔ TypeScript](./sophia-as3-typescript-review-2026-12-04.md)
