# Fase 5: audio

**Estado: cerrada el 2026-12-28** (iniciada 2026-12-25). Objetivo: musica y efectos 1:1 con el original.

## Decisiones (2026-12-25, con el usuario)
- **Motor:** libgme (el que usa el original, `libgme.swc`) compilado a WebAssembly, con un AudioWorklet (ya decidido en `ARCHITECTURE.md`). Descartados: un reproductor web de terceros (cobertura de SPC/GBS sin comprobar) y convertir la musica a audio al extraer los assets (mas peso, bucles dificiles, otra herramienta en Windows).
- **Orden:** 5A a 5D.

## Hallazgos
- Assets extraidos: 436 archivos de consola en `music/` (371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP, 1 KSS; 28 MB) y 13 sonidos muestreados en `sounds/`.
- En `SoundInfo.as` muchos efectos (moneda, tuberia...) estan comentados; se supone que salen de archivos de consola (sin verificar, 5B).
- `SoundManager.initiate` crea 4 instancias de libgme: musica principal, musica secundaria (areas que no son la principal y estrella), efectos y otra.
- `SoundManager.changeMusic`: la cancion depende del juego de la skin, del tipo de area (`LevelTypes`), de la estrella y de si queda poco tiempo (version "hurry"); un grupo de tema de otro juego puede cambiar el tipo en `normal`, `cheepCheep` y `platform`.
- Excepcion decidida (skin de Blaster Master): la musica se asigna por tipo de zona, sin la lista por tema (ver PHASE5_LOG L4).
- NES (`GameSuperMarioBros.createPlayList`, `SuperMarioBrosVs.nsf`, pistas desde 1; libgme usa indice desde 0): superficie 1, agua 2, subsuelo y bonus 3, castillo 5, cielo de monedas 7, intro 8; hurry 10-14 (sin version propia: la de superficie).

## Subfases
- [x] **5A. Motor y musica de un nivel** (hecho 2026-12-25; pendiente de prueba en Brave).
  - Seleccion de pista por tipo de area, skin NES (`core/music.ts`).
  - libgme (`579fc3b`, LGPL 2.1) compilado a `web/public/gme/gme.wasm` (205 KB, versionado) con `tools/gme/build.sh` (Emscripten 3.1.6); activados NSF, NSFE, GBS, SPC, SAP y KSS.
  - `audio/gme.ts` (envoltorio), `audio/deck.ts` (reproductor principal y secundario), `audio/musicWorklet.ts`, `audio/music.ts`; arranca con la primera tecla o clic.
  - La musica cambia con el area (la principal se reanuda), se pausa con el menu de pausa y la pestana oculta, y calla al morir, en el asta y en el game over (esas canciones son 5C). Sigue mientras cae el puente y al tomar el hacha suena la fanfarria del castillo (pista 6). Todas las skins oyen la musica NES. Volumen fijo 0.6.
  - Pruebas `tests/music.ts`, `tests/gme.ts`. Problemas: [`PHASE5_LOG.md`](PHASE5_LOG.md).
- [x] **5B. Efectos** de Mario y de los enemigos (hecho 2026-12-26; pendiente de prueba en Brave).
  - La logica solo anota nombres en `GameState.sfx` (`core/sfx.ts`); `audio/sfx.ts` los reproduce. Como el original, cada efecto de consola se renderiza una vez a un buffer; un mismo efecto se corta a si mismo y suena una vez por fotograma.
  - 18 pistas de `SuperMarioBrosVs.nsf` y 2 muestras ADPCM del SWF (puente y recuento del tiempo, `core/adpcm.ts`). Volumen relativo a la musica como en el original.
  - La pausa ya no suspende el audio (suena su efecto); la musica se detiene en el worklet.
  - Pruebas `tests/sfx.ts`, `tests/gme.ts`. Fuera de 5B: canciones de muerte, meta y poco tiempo (5C), fuegos artificiales (sin portar) y sonidos de otros personajes y skins.
- [x] **5C. Musica** por nivel y skin (hecho 2026-12-26; pendiente de prueba en Brave).
  - `tools/extract_music.py` genera `data/musicTables.json` desde `Game*.as` y `BmdInfo.as`: 17 skins, con sus canciones por tipo de area, tema, version rapida y jingles.
  - Cada skin suena con el juego de su escenario (opcion "musica segun el mapa" del original).
  - Estrella (hasta antes de que acabe la invencibilidad), aviso de 99 s y version rapida, jefe y jefe final, muerte, game over (4.5 s), meta (el nivel espera a que acabe la cancion) y castillo.
  - Pruebas `tests/music.ts`. Pendiente: selector de tipo de musica (8/16 bits, GB, por personaje), que llega con los menus.
- [x] **5D. Volumen, silencio y pausa** (hecho 2026-12-27; pendiente de prueba en Brave).
  - Como el original (`SoundOptions`): interruptores de musica y de efectos en el menu de pausa, guardados en `smbc.settings`. No hay barras de volumen ni tecla de silencio (serian mejoras posteriores al port).
  - Volumenes del original: maestro 75 (`audio/context.ts`), efectos 55, musica al volumen de cada cancion.
  - La pausa ya detenia la musica (5B).
