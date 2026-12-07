# Integración del reproductor musical original — 2026-12-07

## Alcance

Se conecta el catálogo generado desde los Embed y las playlists ActionScript al SoundManager web. La reproducción usa el port WASM de Game Music Emu (GME), Worker y AudioWorklet; no convierte los bancos originales a audio pre-renderizado.

## Selección de pista

- La skin del personaje determina el juego propietario de la playlist.
- La skin del mapa determina el juego que aporta el ThemeGroup.
- Se resuelve MusicType desde el tipo de área, además de tema y set.
- Se aplican las reglas catalogadas de playlist por tema/tipo, versiones HURRY y STAR, así como la herencia de playlists entre juegos.
- Los identificadores de skin no reconocidos no se asignan a una banda sonora aproximada: la selección falla de forma explícita y se activa el fallback temporal de Web Audio. Los aliases explícitos también cubren SMB Atari, Mega Man V (GB) y Blaster Master: Enemy Below.

## Reproducción y transiciones

- El reproductor primary corresponde al área principal; secondary se usa para áreas secundarias y STAR. Al cambiar, se pausa el reproductor opuesto, siguiendo la semántica de pauseOppositeMusicPlayer() del original.
- Se aplica el offset original MusicInfo.TRACK_OFFSET, el Song.start y el volumen de cada canción (Song.volume / 100). Song.fadeStart se conserva en el catálogo, pero el camino original SoundManager.playMusic() no lo aplica y por eso no se envía a GME.
- La pausa del juego pausa ambos slots sin destruir la posición. Al reanudar, la selección de estado vuelve a activar la pista correspondiente.
- Si falta el catálogo, el recurso, el soporte AudioWorklet o falla la carga, se mantiene el fallback sintetizado existente; no se presenta como música original.

## Estructura

- src/utils/music/: motor GME, catálogo y resolución de juegos/playlists.
- scripts/audio/: build, bootstrap Emscripten y pruebas del motor.
- third_party/libgme/: fuente vendorizada de libgme, fijada por UPSTREAM_REVISION.
- public/audio/: Worker, Worklet y artefactos WASM/JS generados.
- licenses/: licencias y avisos de redistribución.

Los bancos extraídos y music-catalog.json permanecen ignorados por Git por contener recursos derivados del SWF original. Un checkout necesita disponer del SWF original local y ejecutar npm run audio:extract.

## Verificación realizada

- npm run lint: correcto.
- npm test -- --run: 457 pruebas correctas incluyendo la comprobación de skins desconocidas.
- npm run build: correcto; Vite conserva el aviso de chunk principal superior a 500 kB.
- PYTHONPATH=. python3 scripts/test_extract_swf_music.py: 2 pruebas correctas.
- PYTHONPATH=. python3 scripts/test_build_music_catalog.py: 4 pruebas correctas.
- scripts/audio/test-gme-worker.mjs: dos slots; PCM cero antes de iniciar y durante pausa, PCM distinto de cero al reproducir y reanudar.
- scripts/audio/evaluate-libgme-wasm.mjs: 436/436 recursos reconocidos y reproducidos por el bridge; 6.047 pistas totales inspeccionadas. La prueba recorrió cada banco y renderizó muestras, no constituye una prueba auditiva completa ni una certificación de paridad musical en navegador.

## Pendiente de validación manual

Probar en navegador la selección por personaje/skin de mapa, los cambios entre áreas principal/secundaria, STAR, HURRY, pausa/reanudación, volumen y navegadores sin AudioWorklet. La selección y el motor están cubiertos por pruebas unitarias y smoke tests; no se afirma todavía paridad auditiva 1:1.


## Correcciones del 2026-12-07

La primera tabla de skin a juego fue sustituida por el mapeo exacto de BmdInfo.as y Games.as, que tiene en cuenta la consola y la opción MusicSet. También se añadió caché de bancos y restauración de posiciones. Ver [music-runtime-corrections-2026-12-07.md](./music-runtime-corrections-2026-12-07.md).
