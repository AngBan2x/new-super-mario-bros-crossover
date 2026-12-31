# Arquitectura del port web

## Stack
- **TypeScript (strict) + Phaser 4 + Vite.** Resolución lógica 512x480 con `pixelArt` y escalado FIT.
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

## Decisiones tomadas
0. **Proceso**: la documentacion se actualiza en el mismo commit que el cambio (`../process/DEVELOPMENT.md`).
1. **Musica**: game-music-emu (libgme) compilado a WASM + AudioWorklet. Los 436 archivos de consola se cargan tal cual.
2. **Tiempo y fotogramas**: simulacion de paso fijo a 60 Hz (`core/fixedStep.ts`), desacoplada del render.
   - El original es *time-based* (velocidades en px/s, friccion con `pow(f, dt)`), asi que el "game feel" se conserva portando las constantes tal cual.
   - El tiempo real se mide con `performance.now()` (el `delta` de Phaser se infla con `fps.limit`). Las animaciones usan `core/animTiming.ts` (periodo = retardo del original redondeado a multiplos de 1000/30 ms).
   - Pixeles: los PNG se decodifican sin canvas (`core/png.ts`); nunca se lee un canvas para logica (algunos navegadores alteran `getImageData`).
   - Dibujo: no se cambia la textura de imagenes vivas; Mario y los objetos animados usan una imagen por frame (se muestra/oculta).
   - FPS maximo seleccionable (15/20/30/45/60, tope 60). **Frameskip ON**: si el render llega tarde se simulan varios pasos y se mantiene la velocidad real. **OFF**: maximo 1 paso por frame (el juego se ralentiza, como en Flash).
3. **Resolucion**: 512x480 logicos, tiles de 32 px (16 px nativos x2), igual que el original.
4. **Licencias**: los assets de terceros no se redistribuyen; cada usuario los extrae de su copia.
5. **Idiomas** (decidido 2026-12-01, ver [`I18N.md`](I18N.md)): documentacion en espanol como canonica y espejo en ingles `docs/en/` generado al cerrar la Fase 3; textos del juego en un modulo de cadenas (`web/src/i18n/`, `t('key')`, ingles por defecto) desde ya, con selector de idioma en el menu de pausa (6A; fuentes del original en `core/bitmapFont.ts` y `graphics/bitmapText.ts`, HUD en `graphics/hud.ts`) y espanol como segundo idioma; **comentarios de codigo y mensajes de commit nuevos en ingles**.
6. **Pantalla (pendiente de implementar)**: hoy el lienzo escala con `Phaser.Scale.FIT` y `pixelArt: true` (sin suavizado, vecino mas cercano). Opciones de visualizacion (suavizado/antialiasing, escalado entero, filtros) estan en el backlog y la Fase 8.

## Estado de la Fase 1
**Cerrada.** Detalle completo en [`PHASE1.md`](../phases/phase1/PHASE1.md). Hecho: parser de niveles XML (33+52+32 niveles parseados), bucle de paso fijo, fisica de Mario (caminar/correr/derrapar/salto variable) y colision con tiles, camara, nivel 1-1 con placeholders. `npm test` en `web/` ejecuta las pruebas de humo.
Pendiente de fidelidad: reglas de colision del original (`LevObj`/`Ground`) -> Fase 3 (el hitbox exacto por apariencia se resolvio en la Fase 2).

## Estado de la Fase 2
**Cerrada (2026-12-01).** 2A (atlas/tiles), 2B (Mario), 2C (paletas/temas/skins), 2D-2I (rondas de pruebas: velocidad, animaciones, HUD, barra vertical, puntos por lectura de canvas) completas. Diferidos: fondos `bg_*` y tema por area (Fase 3), paletas de personaje/enemigos y efectos de paleta (Fase 4/7). Historial detallado de problemas y soluciones en [`PHASE2_LOG.md`](../phases/phase2/PHASE2_LOG.md); hallazgos y tareas en [`PHASE2.md`](../phases/phase2/PHASE2.md). Reglas del proceso en [`DEVELOPMENT.md`](../process/DEVELOPMENT.md); controles y ejecucion en [`RUNNING.md`](../guide/RUNNING.md).

Documentacion de la Fase 1: [`PHASE1.md`](../phases/phase1/PHASE1.md). Plan de la Fase 3: [`PHASE3.md`](../phases/phase3/PHASE3.md). Decisiones de idiomas: [`I18N.md`](I18N.md). Indice general: [`../README.md`](../README.md).

## Estado de la Fase 3
**Cerrada (2026-12-04), con diferidos.** Hechas 3A (entidades), 3B (bloques/ladrillos y sus animaciones), 3C (estado, reloj, vidas, HUD), 3D (hongo/1UP/flor), 3E (bandera, castillo, tiempo a puntos), 3F.1-3F.2 (tuberias y cambio de area), 3G (punto medio, dificultad, teleporters), 3I.1 (tema por area) y 3H.1 (plataformas moviles, poleas, resortes: `core/platforms.ts`; teleporters: `core/teleporters.ts`). Diferidos: enredaderas 3F.3 y canones 3H.2 -> Fase 4; fondos con parallax 3I.2 -> Fase 7; fuegos artificiales 3E.3. Detalle en [`PHASE3.md`](../phases/phase3/PHASE3.md) y problemas en [`PHASE3_LOG.md`](../phases/phase3/PHASE3_LOG.md).

## Estado de la Fase 4
**En curso (2026-12-09).** Plan y hallazgos en [`PHASE4.md`](../phases/phase4/PHASE4.md); problemas en [`PHASE4_LOG.md`](../phases/phase4/PHASE4_LOG.md). Hechas 4A (base `Enemy` y Goomba: `core/enemies.ts`) 4B (Koopas: `core/koopas.ts`, `core/enemyFactory.ts`) 4C (`core/piranha.ts`, `core/hazards.ts`, Beetle en `koopas.ts`) 4D (`core/swimmers.ts`, `core/spawners.ts`, `core/lakitu.ts`) y 4E (`core/hammerBro.ts`: Hammer Bro, martillo, Bullet Bill y su generador).

## Fases siguientes (a discutir)
3. **Objetos de nivel** (plan acordado en [`PHASE3.md`](../phases/phase3/PHASE3.md)): bloques de item y ladrillos (golpe desde abajo), monedas, tuberias/transporte entre areas, banderas, plataformas moviles, **checkpoints** (campo `LOCKED_CP` del XML; hecho en 3G.1).
4. **Enemigos y pickups**: IA de enemigos, pisotones, hongo/flor/estrella, proyectiles, dano y muerte.
5. **Audio**: libgme WASM, SFX, musica por nivel y efectos de musica. Cerrada: [`PHASE5.md`](../phases/phase5/PHASE5.md).
6. **UI y flujo**: titulo, seleccion de personaje, HUD, menus, mundos, game over, guardado y trucos. En curso: [`PHASE6.md`](../phases/phase6/PHASE6.md).
7. **Personajes**: Luigi y luego los ~20 personajes crossover (Mega Man, Simon, Samus, Link, Ryu, Bill, Pit, ...), cada uno con su fisica y armas.
8. **Modernizacion**: gamepad, pantalla completa, **opciones de imagen (suavizado/antialiasing, escalado entero, filtros)**, remapeo de teclas, PWA/offline, editor de niveles; interpolacion de render (2B.4 diferido).
9. **Colecciones de niveles** (ver [`PHASE9.md`](../phases/phase9/PHASE9.md)): Lost Levels y Special ademas de Smb; depende del selector de la Fase 6. Se numera 9 para no renumerar las referencias a las fases 5-8.
10. **Fondos y ambiente**: capas con parallax (antes en la fase 7, 3I.2), capas animadas, vaiven del velo de agua, fondo de agua ondulante (`WaterShiftingBg`) y agua o lava que sube y baja (`RisingWater`). Puede adelantarse tras la fase 4. Adelantado (L35): parallax y animaciones en las areas de agua.

## Notas para la seleccion de personaje (fases 6 y 7)
- **Musica:** el original la elige segun el **personaje y su skin** (`Character.getGamesFromSkin`, opcion por defecto `MusicSets.CHARACTER`), no segun el escenario. Hoy el port usa el juego del escenario porque solo existe Mario; al implementar la seleccion hay que pasar a personaje + skin y ofrecer "segun el mapa" como opcion. Incluye la muerte: `MARIO_DIE` (`core/music.ts`) sobrara.
- **Blaster Master:** con Sophia en otro mapa la musica va por tipo de zona; la lista por tema (una cancion por mundo) solo aplica si mapa y personaje son de Blaster Master.
- **Sonidos de muerte propios:** Sophia (`SFX_SOPHIA_DIE`) y Link (`SFX_LINK_DIE`) no tienen cancion de muerte, usan efectos.

## Pared invisible izquierda (hecho)
Borde izquierdo de la camara como limite para Mario (ON por defecto, como la NES). Solo aplica donde la camara avanza unicamente hacia la derecha. Si algo lo empuja contra la pared y un solido a la vez, es aplastado (`Mario.crushed`, hoy reaparece al inicio). Tecla `W` **temporal**: cuando exista el menu de Pausa, la opcion se movera ahi y se quitara la tecla. Revisar en areas con scroll libre o camara fija (jefes).

## Backlog (documentado para mas adelante)
### Opciones de imagen: suavizado / antialiasing (no implementado)
Idea del usuario (mencionada en la Fase 2, nunca llego a implementarse ni a documentarse; **no es** el diferido 2B.4 de la Fase 8, que es la interpolacion de render). Hoy todo se dibuja sin suavizado (`pixelArt: true`, `roundPixels: true`, hojas x2 sin `imageSmoothing`). Propuesta: ajuste en `settings` con *Nitido* (actual), *Escalado entero* (sin deformar con bordes negros) y *Suavizado* (filtro lineal sobre el lienzo final, no sobre las texturas, para evitar el sangrado entre texels ya corregido en P5). Lugar sugerido: panel de opciones de la Fase 6, con la parte de pantalla completa/escalado en la Fase 8.

### "New" en el logo del titulo (diferido, 2026-12-31)
El usuario quiere anadir "New" al logo mas adelante; debe aplicarse a todas las skins. Recomendacion: dibujar un "NEW" propio en el estilo del logo (no usar el arte de un romhack ni el de New Super Mario Bros. de Nintendo) y mostrar una captura para aprobarlo antes.

### Launcher / script de inicializacion
Un unico comando (p. ej. `python3 tools/setup.py` o `npm run setup` + `npm run play`) que deje el proyecto jugable desde cero:
1. Crear `original/` si no existe y buscar ahi el `.exe` (o un `.zip` que lo contenga, descomprimiendolo).
2. Si falta el archivo: mensaje claro con instrucciones (donde colocarlo, nombre esperado) y codigo de salida distinto de 0; no continuar.
3. Verificar requisitos (Node >= 22, Python 3 + Pillow) y avisar de lo que falte.
4. Ejecutar `tools/extract_swf.py original/supermariobroscrossover.exe web/public/assets`, con manejo de errores (archivo corrupto, trailer de proyector no encontrado, disco lleno).
5. Ejecutar `npm install` en `web/` si falta `node_modules/`.
6. Omitir pasos ya hechos (idempotente) y ofrecer `--force` para re-extraer.
7. Arrancar `npm run dev` (opcional: abrir el navegador).
Consideraciones: validar el `.exe` (tamano/hash conocido) para detectar versiones distintas; no ejecutar nunca el binario, solo parsearlo.
