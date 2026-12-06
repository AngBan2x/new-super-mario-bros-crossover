# Auditoría de `claude/web-port-scaffold` frente a `gpt/web-port`

**Fecha:** 2026-12-06  
**Alcance:** revisión estática de arquitectura, código de Fase 3, referencias AS3, pruebas y documentación. No se modificó la lógica del juego durante esta auditoría.

## 1. Resultado ejecutivo

**No integrar la rama Claude completa ni hacer cherry-pick masivo.** Su Fase 3 contiene trabajo útil y tres discrepancias concretas que conviene trasladar de forma aislada al port actual:

1. Teleportadores de laberinto: checkpoints, condición `startOne`, reinicio de checkpoints y desplazamiento horizontal.
2. Bloques `MultiCoin`: límite original de 15 monedas frente a 10 en el port actual.
3. Tuberías: velocidad original de 50 px/s frente a 72 px/s en el port actual.

La implementación Claude es una aplicación separada: Phaser 4.2.1 dentro de `web/`, con su propio modelo `World/Game/Mario` y scripts Node. `gpt/web-port` usa React 19, TypeScript, Canvas 2D y módulos compartidos en `src/engine/`. Los modelos de estado, colisión, render y pruebas no son intercambiables directamente.

## 2. Relación entre ramas

Comparaciones de GitHub realizadas durante la revisión:

- `claude/web-port-scaffold` frente a `gpt/port-1-1`: 40 commits por delante, 0 por detrás.
- `claude/web-port-scaffold` frente a `main`: 40 commits por delante, 2 por detrás.
- `claude/web-port-scaffold` frente a `gpt/web-port`: ramas divergentes; Claude está 40 commits por delante del ancestro común y 885 commits por detrás de `gpt/web-port`.

El HEAD inspeccionado de `gpt/web-port` fue `51949bcf4332a2540eb47f78f954b73536478cd5`. La comparación confirma que Claude no es una rama derivada del port React/Canvas actual. Su carpeta `web/` es otra aplicación, no una continuación de `src/`.

## 3. Diferencias de arquitectura y alcance

| Área | Claude Fase 3 | Port actual `gpt/web-port` |
|---|---|---|
| Aplicación | Phaser 4.2.1, aplicación en `web/` | React 19, Canvas 2D, aplicación en raíz |
| Simulación | `Game`, `World`, `Mario`, entidades tipadas | `GameState`, grilla de tiles, sistemas de física/combat/enemies |
| Pruebas | Scripts Node ejecutados en secuencia desde `web/package.json` | Vitest, `bun run test/lint/build` |
| Personajes | Mario | 10 personajes, incluida Sophia |
| Campañas | La escena de juego carga SMB; los tests también parsean Lost Levels y Special | SMB, Lost Levels y Special; 117 niveles documentados |
| Alcance de Fase 3 | Bloques, monedas, pickups básicos, bandera, tuberías, checkpoints, teleporters, plataformas y resortes | Esos sistemas conviven con enemigos, jefes, armas, vides, fuegos artificiales, parallax y sistemas de crossover |

La documentación Claude marca la Fase 3 como cerrada **con diferidos**. Entre ellos: fuegos artificiales, vides de bonificación, parallax de skins no NES, spawners/proyectiles de Bill Blaster, varios pickups especiales y el combate/rotura del puente de Bowser. También registra aproximaciones conocidas en la cuerda de poleas y colisión lateral de resortes. El port actual ya contiene código para varias de esas áreas; eso no equivale a certificación de paridad, pero sí significa que no necesita importar el andamiaje de Claude para obtenerlas.

Referencias:
- [Claude: plan y estado de Fase 3](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/docs/phases/phase3/PHASE3.md)
- [Claude: registro L1-L15](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/docs/phases/phase3/PHASE3_LOG.md)
- [Arquitectura actual](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/docs/architecture.md)
- [Reglas de desarrollo actuales](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/docs/development-rules.md)

## 4. Hallazgos de paridad que sí deben trasladarse

### P1 — Teleportadores de laberinto incompletos en el port actual

**Observado en el port actual:**

- `src/engine/levels.ts` crea zonas `start`, `startOne`, `end`, `checkpoint`, `pitStart` y `pitEnd`.
- El bucle de teleportadores de `src/engine/physics.ts` solo procesa `start` y `startOne`; no registra el contacto con `checkpoint`, no exige haberlos tocado y no reinicia su estado tras teletransportar.
- Al activar un inicio, el port actual fija X e Y en la celda de destino y pone `vx/vy = 0`.

**Contrato original comprobado:**

- `Teleporter.as`: el checkpoint llama a `teleStart.hitCheckPt()`; un inicio normal exige todos los checkpoints; `startOne` exige cualquiera; tras teletransportar se llama a `resetTeleporters()`.
- `Character.teleport(offset)`: aplica `nx += offset`, actualiza hitpoints y fuerza el seguimiento de cámara. No cambia Y ni anula la velocidad.

**Aporte Claude:** `web/src/core/teleporters.ts` implementa la relación entre inicios/checkpoints/finales, las reglas all/any y el reinicio; `Game.checkTeleporters()` aplica únicamente el offset horizontal. Es una referencia útil para corregir el sistema actual, pero hay que reescribirla sobre `GameState`/`TeleporterZone` y añadir regresiones Vitest.

Fuentes:
- [Port actual: construcción de teleporters](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/engine/levels.ts#L450)
- [Port actual: colisión/teleporters](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/engine/physics.ts)
- [AS3: Teleporter.as](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/com/smbc/pickups/Teleporter.as#L70)
- [AS3: Character.teleport](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/com/smbc/characters/Character.as#L2411)
- [Claude: teleporters.ts](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/src/core/teleporters.ts)

### P1 — Velocidad de entrada a tuberías

**Observado:** `src/engine/physics.ts` usa `const speed = 72` durante la secuencia de tubería.

**Original comprobado:** `Character.as` define `vertPipeSpeed = 50` y `horzPipeSpeed = 50`; los usa en las secuencias de entrada/salida vertical y horizontal.

**Aporte Claude:** `web/src/entities/mario.ts` declara `PIPE_SPEED = 50`; su registro L3 también documenta la constante del original. Conviene portar la constante y revisar la duración/condición de finalización en el mismo cambio, sin copiar la máquina de estados Phaser.

Fuentes:
- [Port actual: secuencia de tubería](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/engine/physics.ts#L1301)
- [AS3: velocidades de tubería](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/com/smbc/characters/Character.as#L238)
- [Claude: velocidad de tubería](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/src/entities/mario.ts#L55)

### P2 — Límite de bloques MultiCoin

**Observado:** `src/engine/levels.ts` inicializa `coinsLeft` en 10 para `ContainedItem=MultiCoin`.

**Original comprobado:** `Brick.as` define `COIN_BRICK_MAX_COINS = 15` y marca el bloque como terminado al alcanzar ese contador.

**Aporte Claude:** `core/blocks.ts` usa 15 y `tests/blocks.ts` comprueba que el bloque entrega exactamente 15 monedas. La lógica de temporizador de seis segundos también está representada en Claude.

Acción recomendada: cambiar el límite del port actual a 15 y añadir una prueba de 15 golpes, más otra que compruebe que el golpe posterior al vencimiento del temporizador es el último. No importar `blocks.ts` completo.

Fuentes:
- [Port actual: coinsLeft](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/engine/levels.ts#L381)
- [AS3: máximo de 15](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/com/smbc/ground/Brick.as#L79)
- [Claude: límite y temporizador](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/src/core/blocks.ts)

## 5. Hallazgos de Claude que NO deben portarse tal cual

### P1/P2 — Conversión del tiempo restante durante el final de nivel

Claude define `TIME_SCORE_PERIOD = SIM_DT`, es decir, un punto de conversión por paso fijo de aproximadamente 16,7 ms. Su propio registro reconoce que el original usa un `CustomTimer(10 ms)` y que 16,7 ms es una aproximación. Además, `PHASE3.md` describe 33 ms, por lo que la documentación de esa subfase no coincide con el código ni con el registro.

El port actual ya usa un acumulador con periodo de 10 ms en `src/engine/physics.ts`. **No reemplazarlo por el periodo de Claude.** La regla original se debe conservar.

Fuentes:
- [Claude: TIME_SCORE_PERIOD](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/src/core/game.ts#L51)
- [Claude: discrepancia registrada](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/docs/phases/phase3/PHASE3_LOG.md)
- [Port actual: acumulador de 10 ms](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/gpt/web-port/src/engine/physics.ts#L1408)

### P2 — Aserción vacía en la suite Claude

`web/tests/blocks.ts` contiene `spawned.length === 0 || true`. La condición siempre es verdadera y no comprueba que el pickup siga dentro del bloque durante el rebote. Debe reemplazarse por una aserción real o eliminarse.

`web/tests/smoke.ts` usa `ok(true, ...)` para informar el parseo de campañas aunque acumula fallos por separado. El contador final sí devuelve código de error, así que no es un falso verde silencioso, pero el mensaje intermedio puede informar `OK` incorrectamente.

La prueba de teleporters Claude cubre el camino de un inicio con un checkpoint en 4-4; no basta para cerrar la matriz de `startOne`, varios checkpoints, reinicio y columnas de distinta altura.

Fuentes:
- [Aserción vacía](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/tests/blocks.ts#L105)
- [Mensaje de smoke engañoso](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/tests/smoke.ts#L14)
- [Prueba de teleporters](https://github.com/AngBan2x/new-super-mario-bros-crossover/blob/claude/web-port-scaffold/web/tests/teleporters.ts)

## 6. Qué conservar de la investigación Claude

Conservar como referencia documental, no como código de producción:

- Inventario de objetos y propiedades XML de las campañas.
- Hallazgos AS3 sobre prioridad de bloques golpeados, `BOUNCE_PWR`, gravedad, límite MultiCoin y golpe a objetos situados sobre un bloque.
- Diferencia entre checkpoint de mitad de nivel y teleporters de laberinto.
- Secuencias y constantes de tuberías, bandera, poleas, resortes y plataformas.
- Registro de regresiones L1-L15: especialmente reinicio de escena, recoloreado simultáneo, wrap de plataformas, estado de Mario tras transferencias y final de castillo.

El port actual debe conservar su arquitectura y traducir cada hallazgo a sus propios tipos, sistemas y pruebas.

## 7. Verificación y límites de esta auditoría

- **Inspección estática:** se inspeccionaron los módulos de Fase 3 Claude, sus pruebas, los módulos equivalentes de `gpt/web-port` y las clases AS3 citadas.
- **Pruebas Claude:** no se ejecutaron durante esta revisión. La documentación de Claude registra ejecuciones y tandas manuales anteriores, pero no las he repetido.
- **Port actual:** el HEAD `51949bcf4332a2540eb47f78f954b73536478cd5` documenta 389 tests, TypeScript y build aprobados. La consulta de estados de commit no devolvió checks de CI; no se afirma que CI haya validado ese SHA.
- **Entorno:** los dos dispositivos Codespaces registrados estaban desconectados; no fue posible ejecutar comandos localmente ni abrir el juego para una prueba manual comparativa.

## 8. Orden recomendado de trabajo

1. Corregir teleporters con checkpoints y desplazamiento horizontal exacto; añadir pruebas de all/any/reset y conservar Y/velocidad.
2. Corregir `MultiCoin` de 10 a 15; añadir prueba de límite y timeout.
3. Corregir velocidad de tuberías de 72 a 50 px/s; validar entrada/salida vertical y horizontal, y duración de transferencia.
4. Comparar visualmente en el SWF y el port los casos afectados; registrar commit, configuración, pasos y resultado.
5. Solo después, revisar el resto de diferencias de Fase 3 por subsistema.

**Conclusión:** la rama Claude aporta tres correcciones de paridad concretas y una investigación útil, pero su aplicación Phaser no es la base apropiada para el port actual. La ruta segura es trasladar las reglas originales una por una al motor React/Canvas, con pruebas de regresión propias y sin degradar los sistemas ya implementados.
