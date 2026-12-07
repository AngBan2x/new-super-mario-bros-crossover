# Mapeo del banco musical original — 2026-12-06

## Resultado del enlace SWF → clases ActionScript

Se cruzó el inventario de `DefineBinaryData` con el tag SWF `SymbolClass` del SWF v14 Offline/4.0. El cruce se puede aplicar al SWF anidado extraído de 3.1.21 porque se verificó previamente que coinciden los 499 IDs, las 499 clases y los 499 payloads binarios, byte por byte.

- 499/499 recursos binarios tienen una clase `SymbolClass`.
- 436 recursos son bancos de música reconocibles por cabecera: 371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP y 1 KSS.
- Los 436 recursos musicales se asocian a 436 clases: 434 en `com.explodingRabbit.cross.games` y 2 en `com.smbc.sound`.
- Los 63 restantes son datos auxiliares, incluyendo 60 símbolos `sample.libgme.*`; no son pistas musicales.
- Las dos clases de música bajo `MusicInfo` son `MusicInfo_MegaMan4Nsf` (ID 495, NSF, 24,704 bytes) y `MusicInfo_NinjaGaiden3Nsf` (ID 974, NSF, 53,376 bytes). La mayoría de los datos se empaquetan como clases `Game{Juego}_{Pista}Data` o `Game{Juego}_{Formato}`.

El inventario íntegro, con CharacterID, clase, formato, tamaño, exportaciones y SHA-256, está en [`audio-binary-symbol-inventory-2026-12-06.json`](./audio-binary-symbol-inventory-2026-12-06.json). No se han renombrado ni reescrito los datos originales.

## Relación con MusicInfo y playlists: advertencia sobre código comentado

La primera cuenta lexical del archivo `src/com/smbc/sound/MusicInfo.as` mezclaba código activo con dos grandes bloques de comentarios. Tras retirar comentarios de bloque y revisar las directivas línea a línea, el resultado correcto es:

- El archivo contiene 161 apariciones de `Embed` en bruto, pero solo **4 directivas Embed activas**: `NinjaGaiden2.nsf`, `NinjaGaiden3.nsf`, `MegaMan4.nsf` y `MegaMan5.nsf`. Una quinta aparición corresponde a un ejemplo `.ogg` comentado.
- Hay 116 apariciones de `SONG_DCT` en bruto, pero solo una referencia activa al diccionario (`SONG_DCT[str]` dentro de `getArr()`). Las asignaciones que lo llenaban pertenecen a un bloque comentado.
- Hay 228 declaraciones `public static const ...:Array` en bruto; al excluir comentarios quedan **153 arrays activos**, de los cuales 149 son definiciones `SFX_*` y solo 4 no llevan ese prefijo. Por tanto, 228 no es el número de playlists musicales activas.
- Una gran parte de la antigua definición de música y de sus playlists está comentada en este archivo. No se debe usar ese bloque histórico como fuente directa de las playlists de la build 4.0.

El SWF demuestra que los blobs musicales están empaquetados como clases `Game{Juego}_{Pista}Data` en el paquete de cada juego, además de clases bajo `MusicInfo`. La fuente efectiva de playlists es `Game*.as`: `Game.as` implementa `addSong()`, `addToTypePlayList()`, `addToThemePlayList()` y `addHurryVersionOfSong()`, y cada juego declara sus bancos, canciones y reglas. Se añadió `scripts/inventory_as_music.py` y su salida versionada `docs/actionscript-music-inventory-2026-12-06.json` para registrar ese vínculo.

La extracción estática, tras quitar comentarios, ahora contempla 83 clases: 78 declaran directamente bancos y canciones (438 Embed activos, 1.601 canciones `addSong`), y cinco clases heredan listas mediante `setGameToUseAsPlayList()`. Se registran 1.672 asignaciones de playlist por tipo, 76 asignaciones temáticas, 55 asociaciones de versiones rápidas y 426 declaraciones `ThemeGroup`. El inventario resuelve el alias de `Games.*` a su clase concreta en `Games.as` y deja explícito que las cinco clases comparten los diccionarios/listas de su juego fuente. También refleja que `Game.initiate()` anula `overridableMusicTypes` cuando se delega la playlist: las declaraciones locales de esas cinco clases no deben aplicarse en runtime. Se mejoró el enlace de recursos para contemplar las diferencias de mayúsculas/minúsculas de los nombres de clase y la deduplicación de Embed con la misma ruta de origen dentro de un juego. Así, los casos `GameArkistasRing_NSF`, `GameSuperMarioBros_NSF` y el alias de `GameSuperMarioWorld_KingBowserFastData` quedaron resueltos. `GameMegaMan4` se enlaza con el alias existente `MusicInfo_MegaMan4Nsf`. Persisten dos casos sin resolver: `GameGradius2.Nsfe`, que sí se utiliza en canciones pero no tiene clase correspondiente en el SWF (el recurso `GameGradius_Nsfe` tiene otra ruta de origen y no se le debe equiparar), y `GameSuperMarioBrosAtari.NSF`, que no se utiliza en ninguna canción de esa clase. El JSON actualizado distingue los enlaces directos, los alias por ruta idéntica y los casos sin coincidencia.

## Contrato de reproducción original

La implementación consultada permite concretar el contrato que el port debe preservar:

1. `Song.as` almacena clase de datos, formato, índice de pista, volumen, tiempo inicial, punto de loop y comienzo de fade.
2. `SoundManager.playMusic()` elige la variante de consola de la playlist, crea el byte array del recurso, suma el offset de pista NSF, carga el emulador correspondiente, inicia la pista, aplica seek inicial y volumen.
3. `GameMusicEmu.as` usa libgme para reproducir SPC, NSF, NSFE, GBS, SAP y KSS; incluye seek, set-fade, control de volumen, pausa/reanudación y fades temporizados. El motor genera audio PCM flotante a 44.1 kHz.
4. `SoundManager.changeMusic()` decide la música por personaje, juego, consola, tipo de nivel, tema, estrella, cuenta atrás y cambios de estado; usa dos reproductores (principal/secundario) para algunas transiciones.

Por ello, convertir indiscriminadamente cada banco a MP3 no es una reproducción equivalente: perdería selección de pista, seek, posición inicial y fade de libgme. Aunque `addSong()` acepta `loop` y `fadeDur`, esos argumentos no forman parte del comportamiento activo observado en `SoundManager`/`GameMusicEmu`. La estrategia del port usa un reproductor GME/WASM alimentado con los blobs originales y el metadato de playlists.

## Estado real del port web tras esta auditoría

- En la auditoría inicial no había bancos musicales bajo `public/assets`. Después se generaron localmente en `public/assets/extracted/music/`; esa carpeta sigue ignorada por Git.
- El runtime web actual tiene integración de SFX en `src/utils/audio.ts`, pero no se encontró una capa web equivalente que cargue estos bancos, seleccione pistas GME ni reproduzca las playlists de `MusicInfo.as`.
- Por tanto, los bancos y playlists ya están inventariados y se pueden resolver desde el catálogo, pero **la música original todavía no está conectada a `SoundManager.setBgm()` ni reproduciéndose durante el juego**. No se declara BGM funcionando.

## Extracción reproducible verificada

Se añadió `scripts/extract_swf_music.py`, que lee FWS/CWS sin ejecutar ActionScript, enlaza `DefineBinaryData` con `SymbolClass`, identifica el formato por cabecera y exporta cada payload con ID y nombre de clase. El manifiesto registra formato, tamaño, SHA-256 y URL pública. `npm run audio:extract` genera los bancos locales y el catálogo compacto consumido por runtime.

Prueba ejecutada sobre `original/smbc-original-extracted.swf`:
- 436/436 blobs exportados a `public/assets/extracted/music/` (28 MiB).
- Distribución verificada: 371 SPC, 30 NSF, 10 NSFE, 20 GBS, 4 SAP y 1 KSS.
- Se volvieron a calcular tamaño y SHA-256 de los 436 archivos exportados; todos coinciden con el manifiesto.
- Los archivos generados están en el directorio público local para que Vite pueda servirlos, pero `.gitignore` evita incluirlos en Git por defecto. Los blobs no se han convertido a MP3 ni se ha alterado su contenido.

Comando reproducible:

```bash
npm run audio:extract
```

## Próximos pasos técnicos

1. Conectar el catálogo y `GmeMusicEngine` a `SoundManager.setBgm()` pasando personaje/skin, map skin, MusicSet, MusicType, tema, estrella y hurry.
2. Portar la elección de `MusicSet`/`ConsoleType` y los cambios de música entre área principal/secundaria; conservar la semántica de los dos reproductores.
3. Decidir el empaquetado final de libgme WASM, el código fuente/objeto relinkable exigido por LGPL-2.1 y los avisos del runtime Emscripten.
4. Validar el AudioWorklet en navegador real, incluyendo suspensión/reanudación, carga tardía, pausa, volumen, seek, fade y simultaneidad; la prueba Node Worker no sustituye esta etapa.
5. Comparar auditivamente pistas representativas y transiciones con el original antes de afirmar paridad.

## Validación de esta fase

Las cifras anteriores se obtuvieron mediante inspección del SWF, verificación criptográfica de los 436 archivos extraídos, lectura estática del ActionScript y pruebas automatizadas del resolver. Los bancos y el catálogo se generaron localmente en `public/assets/extracted/music/` y `public/assets/extracted/music-catalog.json`; ambos están ignorados por Git. El motor GME y el resolver de playlists están implementados, pero aún no están conectados al BGM del juego. El inventario binario y la tabla de clases sí están versionados.


## Evaluación del motor WASM

Se revisaron opciones públicas de reproducción GME en navegador y el estado del entorno de desarrollo:

- El proyecto oficial `libgme/game-music-emu` es C++ y se publica bajo LGPL-2.1; es la referencia adecuada para mantener compatibilidad con el motor original. Fuente: https://github.com/libgme/game-music-emu
- `Web-GME-Player` compila libgme con Emscripten y demuestra el camino técnico, pero su README lo describe como un reproductor de una sola pista con loop infinito. No expone, según esa documentación, el contrato completo que necesitamos para cambiar de pista, controlar seek/fade y coordinar dos instancias del juego. Fuente: https://github.com/Thysbelon/Web-GME-Player
- `chip-player-js` ofrece un motor GME compilado con Emscripten y controles avanzados, pero su repositorio está bajo GPL-3.0. No se adopta como dependencia del port sin una decisión explícita sobre el impacto de esa licencia. Fuente: https://github.com/mmontag/chip-player-js
- Se instaló Emscripten 7.0.3 en `/home/codespace/.cache/smbc-gme-eval/emsdk` para esta evaluación y se fijó libgme al commit `579fc3b64ae20fe3c1adbd4561c44c9f222136b9` (versión 0.6.6). La instalación, la fuente de compilación y los binarios compilados permanecen fuera del repositorio.

La build propia ya está compilada y el adaptador Worker/AudioWorklet está implementado de forma aislada de `SoundManager`. El módulo experimental pesa 199.217 bytes de WASM y 6.905 bytes de JavaScript; con gzip, 84.753 y 2.506 bytes. Aún no se ha conectado a las playlists del juego ni se ha validado en un navegador real. Se conservan los avisos LGPL y el commit de fuente fijado; los binarios no se versionan.

## Ampliación del manifiesto de playlists

El inventario se amplió para registrar la firma completa de cada `addSong()`: banco, número de pista, juego asociado, volumen, start, loop, fadeStart y fadeDur. Se resolvieron las expresiones numéricas de volumen a partir de constantes locales de cada clase; 1.601/1.601 valores de volumen quedan resueltos. El JSON incorpora un catálogo normalizado de 436 recursos por SymbolClass con CharacterID, formato, tamaño y SHA-256 del SWF; los Embed y las canciones referencian sus bancos por nombre de variable/clase, evitando duplicar los metadatos de cada blob.

También se registran 426 declaraciones `ThemeGroup` con sus identificadores de tema/set y override de tipo, además de las 76 asignaciones temáticas con sus level types ya separadas correctamente. Las 1.672 asignaciones de playlist por tipo y las 55 relaciones de hurry se conservan estructuradas como pares de relaciones, sin partir incorrectamente los arrays anidados.

De las 1.601 definiciones Song, 16 apuntan al banco no resuelto de `GameGradius2.Nsfe`; son canciones declaradas en ActionScript, pero no existe un recurso con esa clase en el SWF analizado. El segundo Embed sin clase, `GameSuperMarioBrosAtari.NSF`, no es referenciado por ninguna definición Song. El inventario permite distinguir el banco faltante de la declaración sin uso, sin asignarles recursos de otro juego.


## Herencia de playlists resuelta

La revisión de `Game.as` encontró que `setGameToUseAsPlayList(game)` no copia una playlist: comparte por referencia `typePlayListDct`, `hurrySongsDct` y `themePlayListArr` con el juego fuente. El inventario ahora analiza `Games.as` y resuelve los cinco alias encontrados:

| Clase | Juego que aporta la playlist |
|---|---|
| `GameDemonReturns` | `GameGimmick` |
| `GameInvisible` | `GameSuperMarioBros` |
| `GameSuperMarioBrosAllNightNippon` | `GameSuperMarioBros` |
| `GameSuperMarioBrosLostLevels` | `GameSuperMarioBros` |
| `GameSuperMarioBrosSpecial` | `GameSuperMarioBrosDeluxe` |

`GameDemonReturns` además añade una entrada temática propia a la lista compartida, por lo que no basta con sustituir el identificador del juego: el port debe preservar el orden de inicialización y la mutación de la playlist compartida. Los otros cuatro casos delegan la selección de tipos y hurry en su fuente. Los 83 archivos/clases considerados incluyen estas cinco clases delegadas; 78 tienen declaraciones directas de bancos/canciones.


## Contrato exacto de carga y arranque

La lectura directa de `SoundManager.playMusic()`, `Song.as`, `GameMusicEmu.as` y `MusicInfo.as` precisa el orden que debe reproducir el adaptador:

1. `MusicInfo.TRACK_OFFSET` vale `-1` y `SoundManager.playMusic()` lo suma a todos los índices declarados en `Song.track`/playlist antes de llamar a `startTrack()`. Por tanto, el contrato del adaptador recibe el índice ActionScript original y lo convierte a índice libgme con `max(0, track - 1)`.
2. Carga del banco y selección de pista (excepto SPC), seguida de `seek(song.start)` si el inicio es distinto de cero.
3. Volumen del objeto `Song`: `song.volume / SoundLevels.LEVEL_DIVISOR`, con divisor 100.
4. Si `song.fadeStart` es distinto de cero, `GameMusicEmu.play()` llama a `setFade(song.fadeStart)`. Es el instante absoluto en que libgme comienza su fade interno, no la duración del fade.
5. Solo después se llama a `play()`. En el port, la ranura queda pausada tras cargar y el cliente debe enviar `resume` después de configurar pista, seek, volumen y fade.

`SoundManager` no llama a `startTrack()` para SPC. La capa C inicializa la pista cero de SPC al abrir el recurso porque libgme upstream, a diferencia del wrapper Flash, no emite PCM SPC tras `gme_open_data()` sin esa inicialización; la orden de selección de pista no invoca `gme_start_track()` para SPC.

Aunque `Song` y `addSong()` aceptan `loop` y `fadeDur`, `Song.as` no conserva `fadeDur` y no hay referencias activas a `Song.loop` en `GameMusicEmu`/`SoundManager`; no se deben inventar loops manuales o duraciones específicas basándose solo en esos argumentos. El comportamiento que sí se observa es el fade integrado de libgme por `fadeStart`.
