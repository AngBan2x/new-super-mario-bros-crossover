# Arquitectura del port web

## Stack
- **TypeScript (strict) + Phaser 4 + Vite.** Resolución lógica 256x224 con `pixelArt` y escalado FIT.
- Sin backend: el juego es 100 % estático (se puede servir desde cualquier CDN). Superficie de ataque mínima.
- Seguridad: CSP estricta en `index.html`, sin `eval`, sin dependencias en runtime aparte de Phaser.

## Pipeline de assets
`python3 tools/extract_swf.py <supermariobroscrossover.exe> web/public/assets`
Parsea el SWF embebido (no ejecuta nada) y produce:
- `images/` 573 PNG (tilesets `BmdInfo_theme_*`, fondos `BackgroundInfo_bg_*`, sprites `id###`)
- `level/` 3 XML de niveles (idénticos a `assets/documents/`)
- `music/` 436 archivos de consola (SNES/SPC, NSF, GBS, SAP...)
- `sounds/` 13 efectos (ADPCM/MP3/f3)
- `manifest.json`
`web/public/assets/` está en `.gitignore`: son assets con copyright de terceros y no deben subirse al repo.

## Mapa AS3 -> TS (por sistemas, no archivo por archivo)
| AS3 (`src/com/...`) | TS destino |
|---|---|
| `smbc/level`, `data/HRect`, `ground` | `core/level` (carga XML, colisiones por tile) |
| `smbc/characters` (~20 personajes) | `entities/characters` (una clase por personaje sobre `CharacterBase`) |
| `smbc/enemies`, `pickups`, `projectiles` | `entities/*` |
| `smbc/managers` | `systems/*` (estado, sonido, input, mensajes) |
| `smbc/messageBoxes` | `ui/*` |
| `explodingRabbit/cross/games`, `smbc/sound` | `audio/*` |

## Decisiones abiertas
1. **Música**: 436 archivos de chiptune de consola. Opciones: (a) emulador a WASM (game-music-emu) con AudioWorklet, fiel y compacto (28 MB de fuente); (b) pre-renderizar a OGG/Opus, simple pero pesado. Recomendado: (a).
2. **Física**: el original va a 24 fps de Flash; hay que portar la lógica a timestep fijo para conservar el "feel".
3. **Licencias**: los assets de terceros no se redistribuyen; cada usuario los extrae de su copia.

## Fases
1. Núcleo: bucle fijo, tilemap desde XML, Mario base, cámara.
2. Enemigos, pickups, bloques, nivel 1-1 jugable.
3. Audio (SFX y música) y UI (menús, selección de personaje).
4. Resto de personajes y juegos crossover.
5. Modernización: gamepad, guardado local, pantalla completa, PWA.
