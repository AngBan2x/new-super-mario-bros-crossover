# Fase 1: base jugable (simulacion, niveles y fisica de Mario)

**Estado: cerrada.** Commits: `e888967` (andamiaje y extractor de assets), `ea197d5` (Fase 1), `a0a9ebc` (pared izquierda), `ac0a8a3` (backlog del launcher), `def9e15` (ignorar `original/`). Este documento se escribio despues (2026-12-01) para dejar constancia completa; las fuentes son el codigo y las pruebas actuales.

## Objetivo
Un nivel real (1-1) jugable en el navegador con la fisica de Mario del original, sin graficos finales (placeholders), para fijar la base tecnica sobre la que se construyen las demas fases.

## Que se hizo

### 1. Andamiaje y decisiones de stack
- Proyecto web en `web/`: **TypeScript (strict) + Phaser 4 + Vite**, 100 % estatico, sin backend; CSP estricta en `index.html`; sin dependencias en runtime aparte de Phaser. Detalle y motivos en [`ARCHITECTURE.md`](../../architecture/ARCHITECTURE.md).
- Resolucion logica **512x480** con `pixelArt`, `roundPixels` y escalado `FIT`; tiles de 32 px (16 px nativos x2), igual que el original. (Una version inicial del doc decia 256x224; era un error de redaccion, corregido.)
- El original (`src/`, AS3) se conserva como referencia; los archivos usan saltos de linea CR (`tr '\r' '\n'`).
- Decisiones del usuario registradas: web (TS + Phaser), todos los personajes como meta, assets aportados por el usuario (nunca versionados), mismo repo/fork, game-music-emu (WASM) para la musica mas adelante, tasas de fotogramas variables con tope de 60 y frameskip.

### 2. Pipeline de assets (`tools/extract_swf.py`)
- Parsea el `.exe` (proyector de Flash) o un `.swf` **sin ejecutarlo**: solo stdlib + Pillow.
- Produce `web/public/assets/`: `images/` (573 PNG: hojas de tema `BmdInfo_theme_*`, fondos `BackgroundInfo_bg_*`, sprites), `level/` (3 XML de niveles), `music/` (436 archivos de consola SNES/NSF/GBS/SAP...), `sounds/` (13 efectos) y `manifest.json`.
- `web/public/assets/` y `original/` estan en `.gitignore`: son contenido con copyright de terceros; cada usuario los extrae de su copia.

### 3. Parser de niveles (`web/src/core/levelParser.ts`)
- Lee el XML de niveles (sin DOM, corre en navegador y Node). Celdas separadas por `,`; varios objetos en una celda con `()`; propiedades con `&&clave=valor`.
- Filtra variantes por dificultad (`HideOnDifficulties`; por defecto *normal*). Las 3 colecciones parsean completas (`Smb`, `LostLevels`, `Special`; ver `tests/smoke.ts`).
- Cada nivel expone `time`, `mainArea` y sus areas (`Area`: `cols`, `rows`, `cells`). 1-1 mide 224x15.
- **Limitaciones conocidas (a resolver en la Fase 3):** propiedades como `shiftRight`/`shiftUp`/`pTransDest`/`ContainedItem`/`Invisible`/`type`/`width` se leen pero aun no se usan; los atributos del nivel `HW_AREA` y `LOCKED_CP` no se exponen.

### 4. Bucle de simulacion (`web/src/core/fixedStep.ts`)
- **Paso fijo a 60 Hz** (`SIM_DT = 1/60`) desacoplado del render. El original es *time-based* (px/s, friccion con `pow(f, dt)`), por lo que portar las constantes tal cual conserva el "game feel".
- **Frameskip ON** (por defecto): si el render llega tarde se simulan varios pasos (hasta 5) y se mantiene la velocidad real. **OFF**: maximo un paso por frame, el juego se ralentiza como en Flash. Atraso maximo por frame 250 ms (evita la espiral de la muerte).
- Ajustes persistentes en `localStorage` (`core/settings.ts`): tope de FPS (15/20/30/45/60, maximo 60), frameskip y pared izquierda.
- Correccion posterior (Fase 2, P8): el tiempo real se mide con `performance.now()`.

### 4b. Fisica de Mario (`web/src/entities/mario.ts`)
Portada de `Mario.as`/`MarioBase.as` con unidades originales (px y px/s, `x` = centro horizontal, `y` = pies, eje Y hacia abajo):
| Constante | Valor |
|---|---|
| Gravedad | 1500 |
| Aceleracion | 350 |
| Velocidad maxima caminando / corriendo | 175 / 300 |
| Velocidad minima al caminar | 40 |
| Friccion caminar / derrape / correr->caminar | 0.075 / 0.03 / 0.02 |
| Velocidad maxima de caida | 600 |
| Salto normal (velocidad inicial, altura) | 400, 84 px |
| Salto corriendo (|vx| >= 175) | 420, 112 px |
| Altura minima del salto (soltar el boton) | 38 px |
Incluye caminar, correr, derrapar, **salto variable** (mantener = mas alto) y colision con tiles. Los estados de crecer/dano/muerte y el hitbox por frame se anadieron en la Fase 2.

### 5. Colision y camara
- `core/tiles.ts`: `TILE = 32`; `isSolid(celda)` es una **aproximacion de Fase 1**: cualquier objeto `ground*`, `brick` o `itemBlock` es solido. Las reglas por tipo de suelo del original (`LevObj`/`Ground`, atravesables, plataformas, etc.) **siguen pendientes** (Fase 3).
- Camara que sigue a Mario hacia la derecha (`cameraX = max(cameraX, x - 256)`), limitada al ancho del area.
- **Pared invisible izquierda** (borde de la camara): ON por defecto como en la NES (decision del usuario); solo donde la camara avanza unicamente hacia la derecha; si algo empuja a Mario contra la pared y un solido a la vez, es aplastado (`Mario.crushed`). Tecla `W` **temporal** hasta que exista el menu de Pausa.
- Nivel 1-1 con placeholders de color (rectangulos); reaparicion en el `playerStart` al morir o ser aplastado.

### 6. Pruebas (`npm test`, `web/tests/smoke.ts`)
Parseo de las 3 colecciones de niveles; 1-1 de 224x15; Mario aterriza y se mantiene en el suelo; altura del salto completo (~4 tiles), corriendo mas alto, tap entre 38 y ~60 px; con frameskip se mantiene la velocidad real a 60 y 15 fps y la misma trayectoria; sin frameskip a 15 fps el juego se ralentiza; `isSolid` basico; pared izquierda respetada, sin pared Mario retrocede, aplastamiento con solido detras.

### 7. Backlog documentado en esta fase
- **Launcher / script de inicializacion** (`tools/setup.py` o `npm run setup`): crear `original/`, buscar el `.exe`/`.zip`, verificar requisitos, extraer, `npm install`, idempotente, `--force`, arrancar `npm run dev`. Esta en [`ARCHITECTURE.md`](../../architecture/ARCHITECTURE.md) (seccion Backlog).

## Pendiente de fidelidad que dejo la Fase 1
| Tema | Estado hoy |
|---|---|
| Hitbox exacto por apariencia | Resuelto en la Fase 2 (2B) |
| Reglas de colision del original por tipo de suelo | Pendiente (Fase 3) |
| Agua, enredaderas, trampolines, plataformas | Pendiente (Fase 3/4) |
| Pared izquierda en areas con scroll libre/camara fija (jefes) | Por revisar |
