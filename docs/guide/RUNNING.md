# Como ejecutar y probar

## Preparar assets (una vez; los assets no se versionan)
```
python3 tools/extract_swf.py original/supermariobroscrossover.exe web/public/assets
python3 tools/extract_atlas.py original/supermariobroscrossover.exe web/public/assets/atlas.json   # regenerar si cambia el extractor (p. ej. ahora incluye los fondos de agua animados)
cd web && npm install
```
Sin `atlas.json` el juego no arranca. Las tablas de tema (`web/src/data/themeTables.json`, `mapItems.json`) estan versionadas; se regeneran con `python3 tools/extract_themes.py` si cambia el AS3. El juego tambien necesita `BmdInfo_palette_NNN.png` (los extrae `extract_swf.py`). `web/src/data/musicTables.json` (musica por juego y skin) se regenera con `python3 tools/extract_music.py`. `web/src/data/backgrounds.json` (capas de fondo) se regenera con `python3 tools/extract_backgrounds.py <swf>`. (Un script unico de setup esta en el backlog de `ARCHITECTURE.md`.)

## Ejecutar
`cd web && npm run dev` y abrir la URL indicada. Pruebas: `npm test`, `npx tsc --noEmit`.

## Controles
| Tecla | Accion |
|---|---|
| ← → | mover |
| ↓ | agacharse (grande; chico solo si el skin tiene frame `crouch_1`); mantenida al saltar = salto agachado |
| ↑ | mirar arriba (quieto), trepar la liana |
| Z / Espacio | saltar (Z es la del original) |
| X / Shift | correr y disparar (X es la del original) |
| Esc / P | menu de pausa (flechas; saltar o Enter elige, izquierda/derecha cambia un valor, X/Shift vuelve). Opciones > General: pantalla completa, FPS, frameskip, idioma. Opciones > Sonido: efectos, musica, sonido de moneda. Opciones > Skins: personaje, mapa, ocultar/mostrar, mapa al azar, enemigos, interfaz (en las rejillas: C = al azar). Opciones > Trucos (incluye scroll clasico). Los bloqueados salen como ? ? ?; codigo para desbloquear todo: en "ingresar codigo", arriba arriba abajo abajo izq der izq der, X, Z. "Elegir nivel" aparece en la pausa al desbloquearlo |

- Titulo: cualquier tecla o clic abre el menu; arriba/abajo, salto (Z / Espacio / Enter) para elegir, izquierda/derecha para cambiar un valor, X/Shift para volver. "new game" abre las opciones de partida y "Start Game" empieza.
- Game over: "CONTINUE?" se elige con arriba/abajo y salto (Z / Espacio), Enter o Esc.

## Depuracion (solo en `npm run dev` o con `?debug` en la URL)
| Tecla / parametro | Accion |
|---|---|
| G / H / K | crecer / recibir golpe / morir |
| O | suelta junto a Mario el siguiente pickup (hongo, flor, estrella, 1UP, veneno, reloj, atomo, abeja, martillo, ala, conejo) para probarlos sin buscar bloques |
| N | siguiente skin de mapa (0..16); elige el tema que su juego asigna al nivel |
| T | siguiente grupo de tema del juego del skin (HUD: nombre y (tema,set)) |
| I | muestra/oculta la pantalla de entradas (las cuatro flechas, SALTO y CORRER, en el idioma elegido) abajo a la izquierda; se enciende al pulsar |
| U | alterna entre HUD sencillo y HUD de depuracion (con `?debug`); el HUD sencillo (puntos, monedas, vidas, mundo, tiempo) siempre se ve |
| D | cicla la dificultad (facil/normal/dificil) y recarga el nivel; se guarda entre sesiones. Afecta al tiempo (+100 en facil), a los objetos `HideOnDifficulties` y a si el punto medio cuenta en niveles con `LOCKED_CP` |
| V | dibuja el marco del sprite de Mario (magenta) y el borde izquierdo de la camara (cian); util para reportar la barra vertical |
| `?debug&pack=LostLevels` o `?debug&pack=Special` | carga otra coleccion de niveles (solo depuracion; el selector real es la Fase 9). Combinable con `level=` y `col=` |
| `?debug&level=`, `col=` o `pack=` | se saltan la pantalla de titulo y entran directo al nivel |
| `?debug&col=N` (columna inicial) y `?debug&level=2-1` (nivel) | coloca a Mario en el suelo en la columna N, o en la mas cercana sin pozos, paredes ni enemigos (p. ej. `col=192` junto a la bandera) |

El HUD de depuracion (en el idioma elegido) muestra x de Mario, camara, numero de muertes y la causa de la ultima (tambien en la consola como `[smbc] muerte #N`). En consola, `window.__smbc` expone `{x, y, vx, world, sim, cam, power, phase, atlas, state, game}`.

Si las teclas no responden, hacer clic en el juego para darle foco.

## Sonido
La musica y los efectos empiezan con la primera tecla o clic (politica de autoplay del navegador). Usan los archivos ya extraidos en `web/public/assets/music/` y `sounds/`. El motor (`web/public/gme/gme.wasm`) viene compilado; solo para rehacerlo: `sh tools/gme/build.sh` (git, cmake y Emscripten).
