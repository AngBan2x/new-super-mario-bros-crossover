# Evaluación del motor musical WASM — 2026-12-06

## Resumen ejecutivo

Se compiló libgme para WebAssembly y se probó contra los 436 recursos musicales extraídos del SWF original. Los 436 se cargaron, reportaron pistas, iniciaron su última pista, aceptaron seek y fade, generaron PCM sin errores y devolvieron estados válidos mediante `gme_track_ended()` y `gme_tell()`. El inventario suma 6.047 pistas.

La recomendación de arquitectura queda refinada a:

- Web Audio convencional para SFX.
- libgme en WASM dentro de un Web Worker para emulación musical.
- AudioWorklet como consumidor de PCM, mezclador y salida de audio.
- Bloques PCM transferibles y reutilizables mediante MessagePort/MessageChannel.
- No exigir SharedArrayBuffer, pthreads, Wasm Workers ni cabeceras COOP/COEP para la primera versión.

La compilación actual produce 199.217 bytes de WASM y 6.905 bytes de JavaScript; comprimidos con gzip ocupan 84.753 y 2.506 bytes, respectivamente. No se añadieron los binarios al repositorio ni se distribuyeron los bancos originales.

## Dependencias y compilación fijadas

| Componente | Versión / revisión |
|---|---|
| libgme | 0.6.6 |
| libgme commit | `579fc3b64ae20fe3c1adbd4561c44c9f222136b9` |
| Licencia libgme | LGPL-2.1 ([texto y avisos](../licenses/THIRD_PARTY_AUDIO.md)) |
| Emscripten SDK | 7.0.3 |
| emsdk repository commit | `6f5f24bb9f054458008a460357f4c012f5808513` |
| Emscripten release | `2762556ab2453559dda8ae47fd0649e65afcf424` |
| Build | CMake Release, biblioteca estática, salida WASM modular ES module |

La compilación activa solo los formatos presentes en el inventario del juego: SPC, NSF, NSFE, GBS, SAP y KSS. Desactiva AY, GYM, HES, VGM y SP2; también desactiva soporte zlib porque los 436 recursos inspeccionados tienen cabeceras directas de esos seis formatos y todos pasan las pruebas. Si aparece un banco comprimido o un formato nuevo, habrá que revisar estas opciones.

La salida Emscripten se configura con `ENVIRONMENT=web,worker`, `MODULARIZE=1`, `EXPORT_ES6=1`, `ALLOW_MEMORY_GROWTH=1` y sin pthreads. El puente C expone carga, conteo de pistas, inicio, seek, fade, render PCM y liberación. El render escribe PCM estéreo signed 16-bit directamente en memoria suministrada por el llamador, sin asignaciones C++ por bloque.

La compilación produjo una advertencia de Emscripten sobre una versión de Binaryen distinta de la esperada (134 frente a 133); el build terminó correctamente. Debe resolverse o documentarse al fijar la toolchain de producción.

## Pruebas funcionales del banco

Se probó el módulo WASM con los 436 archivos del banco extraído:

- 436/436 cargados correctamente.
- 6.047 pistas reportadas en total.
- Se inició la última pista de cada recurso, no solamente la pista cero.
- Se ejecutó seek a 250 ms y se configuró fade a 1.500 ms.
- Se renderizaron 512 frames estéreo a 48 kHz por recurso.
- El buffer de entrada se liberó inmediatamente después de cargar el recurso.
- 0 errores.

Distribución de los formatos del inventario:

| Formato | Recursos |
|---|---:|
| SPC | 371 |
| NSF | 30 |
| GBS | 20 |
| NSFE | 10 |
| SAP | 4 |
| KSS | 1 |
| **Total** | **436** |

Esta prueba demuestra compatibilidad de carga/render de los recursos observados con esta build de libgme. No demuestra todavía paridad auditiva 1:1, selección de playlists, offsets de pista por consola, ni sincronización de transiciones con el juego.

## Medición de coste de render

Se midieron dos emuladores activos simultáneamente (SPC + NSF) como prueba de estrés del mezclador y del coste de dos instancias. El SoundManager original mantiene dos instancias BGM (main/minor), pero su método `pauseOppositeMusicPlayer()` pausa la opuesta al cambiar; por tanto, no debe asumirse que el juego mezcla ambas durante sus transiciones. Se midieron bloques PCM estéreo a 48 kHz. Cada valor resume varias centenas o miles de bloques en Node.js con WASM:

| Bloque | Tiempo disponible | Media | P95 | Máximo observado |
|---:|---:|---:|---:|---:|
| 128 frames | 2,667 ms | 0,0175 ms | 0,1995 ms | 0,5068 ms |
| 512 frames | 10,667 ms | 0,0620 ms | 0,2532 ms | 0,5050 ms |
| 1.024 frames | 21,333 ms | 0,1219 ms | 0,2779 ms | 0,7095 ms |
| 2.048 frames | 42,667 ms | 0,2452 ms | 0,5353 ms | 1,1743 ms |

Son mediciones de ejecución WASM en Node.js, no de un AudioWorklet real. Incluyen ruido del proceso anfitrión y no incluyen aún el coste de mezcla final y conversión PCM16 → Float32. Los máximos aislados muestran por qué no conviene depender del plazo de 2,667 ms del callback de audio aunque las medias sean pequeñas.

La diferencia entre 128 y 512 frames favorece producir bloques mayores en el Worker: hay mucho más margen temporal para absorber jitter del scheduler y el Worklet queda limitado a copiar/mezclar PCM. Un bloque de 512 frames equivale a 10,67 ms a 48 kHz; una precarga de tres bloques representa unos 32 ms de audio.

## Arquitectura recomendada

```text
SoundManager / MusicEngine (TypeScript, hilo principal)
  ├── comandos: load, startTrack, seek, fade, pause, resume, stop
  ├── AudioContext compartido con los SFX
  └── AudioWorkletNode
        ▲
        │ MessageChannel: bloques PCM transferibles + devolución de buffers
        │
GME Worker
  ├── instancia libgme WASM
  ├── mantiene hasta dos Music_Emu simultáneos
  ├── renderiza cada fuente en bloques de 512 frames
  ├── empaqueta ambas fuentes en un único bloque transferible
  └── recicla buffers transferidos
```

El plano de control (comandos de TypeScript) y el plano de datos (PCM) deben estar separados. El Worker puede recibir comandos del hilo principal, mientras un MessageChannel conecta directamente Worker y AudioWorklet para que el hilo principal no tenga que reenviar cada bloque.

Propuesta para la primera implementación:

1. Un Worker de música y una instancia WASM por AudioContext.
2. Hasta dos handles libgme simultáneos, conforme al SoundManager original.
3. Bloques de 512 frames, PCM estéreo signed 16-bit.
4. Pool acotado de 4–6 ArrayBuffers transferibles; precargar 3 bloques antes de habilitar la salida.
5. AudioWorklet consume el bloque a la granularidad de 128 frames, aplica ganancias/transiciones y convierte PCM16 a Float32.
6. Al terminar un bloque, el Worklet devuelve el mismo ArrayBuffer al Worker para rellenarlo. No crear un ArrayBuffer nuevo por bloque.
7. En underrun, el Worklet emite silencio y registra un contador; nunca espera, bloquea ni ejecuta fetch.
8. Los cambios de pista, seek y fade se aplican en límites de bloque definidos y se validan contra las reglas del SoundManager original.

El buffer compartido puede evaluarse más adelante si las mediciones del navegador muestran que MessagePort/transferables son un cuello de botella. No es requisito de la arquitectura inicial. Evitarlo permite no imponer aislamiento entre orígenes mediante COOP/COEP y evita pthreads/Wasm Workers.

## Por qué no ejecutar libgme directamente en AudioWorklet todavía

Una variante directa también se compiló y se midió. Aunque el coste medio de render fue muy bajo, el máximo aislado observado en bloques de 128 frames se acercó al presupuesto de un quantum de audio. Además, el Worklet tendría que mezclar y convertir PCM sin bloquear el hilo de audio. La emulación en Worker mantiene esa carga fuera del callback de tiempo real y permite absorber picos con una cola pequeña.

No se descarta una implementación directa en el futuro. Debe compararse en navegadores reales, dispositivos de gama baja y transiciones de dos reproductores antes de decidir si aporta una mejora suficiente.

## Validación de navegador pendiente

Se intentó preparar una prueba headless con Chromium y AudioWorklet en el Codespace, pero el binario disponible no pudo arrancar porque faltan bibliotecas del sistema (entre ellas ATK, CUPS, ALSA, GBM y bibliotecas X11). Por tanto, no se declara todavía validada la ejecución real en navegador, el transporte MessagePort, el comportamiento del AudioWorklet ni el audio audible.

La siguiente prueba de integración debe ejecutarse en Chromium/Firefox reales y medir:
- underruns y profundidad de cola;
- tiempo de render del Worker y tiempo de consumo del Worklet;
- latencia de inicio y respuesta a seek;
- dos emuladores simultáneos y crossfade;
- suspensión/reanudación del AudioContext;
- salida a 44,1 y 48 kHz;
- carga CPU y memoria en escritorio y móvil.

## Licencias y distribución de recursos

libgme se publica bajo LGPL-2.1. Antes de distribuir el módulo WASM deben conservarse los avisos, la licencia y la fuente exacta/modificada; también debe revisarse cómo cumplir los requisitos de la LGPL para una biblioteca enlazada estáticamente dentro del WASM, incluyendo el mecanismo aplicable para sustituir/re-enlazar la biblioteca. Esta evaluación técnica no constituye una revisión legal.

Los 436 bancos de música se generan localmente bajo `public/assets/extracted/music/`, pero la regla de `.gitignore` mantiene esos recursos fuera del repositorio. Si se ejecuta la extracción antes de `vite build`, Vite los incluye en el paquete estático. La licencia de libgme no concede derechos sobre la música del juego; la distribución de esos recursos requiere una revisión separada de derechos.

## Artefactos de evaluación versionados

- `scripts/audio/libgme-bridge.cpp`: ABI C mínima para WASM.
- `scripts/audio/build-libgme-wasm.sh`: build reproducible con revisiones fijadas.
- `scripts/audio/evaluate-libgme-wasm.mjs`: prueba del banco completo y benchmark de dos instancias.

Los archivos WASM/JS compilados, el checkout de libgme y los bancos extraídos se mantienen fuera del repositorio. Para reproducir:

```bash
# Activar previamente el Emscripten SDK 7.0.3.
export LIBGME_SOURCE_DIR=/path/to/game-music-emu
scripts/audio/build-libgme-wasm.sh

node scripts/audio/evaluate-libgme-wasm.mjs \
  build/audio/libgme/smbc-gme.js \
  build/audio/libgme/smbc-gme.wasm \
  /path/to/extracted-music-bank
```

La prueba exige que el checkout externo de libgme esté exactamente en el commit indicado en este documento. No se ha añadido dependencia npm ni se ha integrado aún el motor al juego.

## Referencias técnicas

- libgme upstream y licencia: https://github.com/libgme/game-music-emu
- Emscripten Wasm Audio Worklets: https://emscripten.org/docs/api_reference/wasm_audio_worklets.html
- Emscripten Wasm Workers: https://emscripten.org/docs/api_reference/wasm_workers.html
- MDN AudioWorklet: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet
- MDN cross-origin isolation y SharedArrayBuffer: https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated

## Prototipo de transporte Worker–AudioWorklet

Se añadió un primer pipeline independiente de SoundManager, todavía no conectado a las reglas de música del juego:

- `public/audio/gme.worker.js`: carga el módulo WASM, crea hasta dos emuladores, aplica comandos y genera PCM de 512 frames.
- `public/audio/gme.worklet.js`: consume los bloques en quanta del AudioWorklet, convierte PCM16 a Float32 y rellena con silencio si falta un bloque.
- `src/utils/music/gmeMusicEngine.ts`: API TypeScript para crear el pipeline, cargar recursos, iniciar pistas, hacer seek/fade, controlar ganancias y liberar recursos.

El plano de datos usa un MessageChannel directo entre Worker y Worklet. Los ArrayBuffers se transfieren y se devuelven al Worker para reutilización; no se usa SharedArrayBuffer. El Worklet mantiene una cola acotada de hasta tres bloques y comunica underruns para que la integración posterior pueda medirlos. El Worker mezcla dos fuentes con ganancia independiente y satura el resultado a PCM16.

La frecuencia de muestreo se toma de `AudioContext.sampleRate` al inicializar el Worker; no se fija a 48 kHz, para no cambiar la velocidad de reproducción cuando el navegador crea un contexto a 44,1 kHz.

**Límites deliberados del prototipo:** no elige canciones, no interpreta playlists, no implementa offsets NSF por consola ni hurry/star variants, no controla el ciclo de vida de las transiciones originales y todavía no está conectado a SoundManager. La API permite hacer crossfade entre dos slots ajustando sus ganancias, pero el controlador de transiciones debe reproducir la semántica de `SoundManager.as` antes de considerarse equivalente al original.

El módulo WASM y los bancos de música no se incluyen en el repositorio. La aplicación debe pasar URLs de los artefactos compilados al crear `GmeMusicEngine`. La ejecución en navegador real y las pruebas de underrun/latencia siguen pendientes; el build de Vite solo verifica empaquetado y TypeScript, no que AudioWorklet haya emitido sonido.

La prueba automatizada `src/__tests__/gmeWorklet.test.ts` ejecuta el procesador con un puerto simulado y verifica el handshake del MessageChannel, conversión PCM16→Float32, devolución del ArrayBuffer y política de silencio/contador de underrun. Esta prueba valida el protocolo del Worklet, no sustituye una prueba de audio real en Chromium/Firefox.

## Hallazgos adicionales del contrato original (SoundManager / GameMusicEmu)

La lectura directa del código ActionScript aclara comportamientos que el motor web debe respetar:

- `SoundManager.initiate()` crea cuatro instancias GME: `musicPlayerMain`, `musicPlayerMinor`, `sfxPlayer` y `otherPlayer`. El pipeline web actual implementa solamente las dos ranuras BGM; los SFX continúan en Web Audio.
- `changeMusic()` usa main para la música normal y minor para star power o áreas secundarias. `pauseOppositeMusicPlayer()` pausa la instancia opuesta. Por eso main/minor son reproductores persistentes e intercambiables, no una orden de mezclar dos canciones siempre.
- `pauseBgm()` pausa el emulador activo y `resumeBgm()` reanuda la misma instancia. El prototipo añade pause/resume por ranura sin destruir el estado ni reiniciar la pista.
- `MusicInfo.TRACK_OFFSET = -1`. El código del juego suma ese offset a `Song.track` antes de llamar a `gme_start_track`. La futura capa de playlists debe convertir el número de pista original a índice GME con `Math.max(0, track + TRACK_OFFSET)`; el motor WASM recibe índices GME cero-basados.
- `GameMusicEmu.onSampleData()` renderiza y consulta `gme_track_ended()`. SoundManager usa `TRACK_END` para la pista especial de advertencia de tiempo agotado y luego espera `GAME_LOOP_END` para cambiar la música. El puente C expone ahora `track_ended` y `tell`; el Worker notifica una sola vez el final por pista y comunica la posición.
- `Song.fadeStart` se aplica mediante `gme_set_fade` al iniciar la pista. El parámetro `fadeDur` del constructor de Song no se almacena en un campo ni tiene getter en el código consultado.
- Aunque `Song` almacena `loop` y expone getter, no se encontró consumo de `Song.loop` en el flujo actual de SoundManager/GameMusicEmu. No se debe inventar una semántica de repetición a partir de ese parámetro.

Fuentes de implementación en el repositorio: `src/com/smbc/managers/SoundManager.as`, `src/com/gme/GameMusicEmu.as`, `src/com/explodingRabbit/cross/games/Game.as`, `src/com/explodingRabbit/cross/sound/Song.as` y `src/com/smbc/sound/MusicInfo.as`. Estos hallazgos proceden del código ActionScript del propio proyecto, no de suposiciones sobre libgme.

El contrato C del prototipo ahora incluye `smbc_gme_track_ended` y `smbc_gme_tell`. El Worker emite `track-ended` una vez por pista y soporta pausa/reanudación por ranura sin destruir el emulador. La capa TypeScript expone `pause`, `resume` y el callback `onTrackEnd`. El inicio de pista negativo se normaliza a índice cero, como hace `GameMusicEmu.startTrack()` original.

## Prueba de integración del Worker con WASM real

Se añadió `scripts/audio/test-gme-worker.mjs`, que ejecuta el Worker real en un Node Worker Thread, carga el módulo WASM compilado, conecta un MessageChannel y procesa recursos SPC + NSF. Resultado de la ejecución actual:

- Dos bancos cargados en ranuras independientes.
- PCM simultáneo: energía absoluta acumulada 1.487.105 (no silencio).
- Pausa de ambas ranuras: energía 0.
- Reanudación de SPC: energía 897.723.
- Se verificó la devolución y reutilización de ArrayBuffers transferidos.
- Se ejecutaron start, pause, resume, seek y fade con confirmación de comando.

La prueba detectó una diferencia importante de inicialización: el código original no llama a `startTrack()` para SPC. En libgme upstream 0.6.6, `gme_open_data()` deja el SPC sin salida PCM hasta iniciar la pista cero. El puente C realiza esa inicialización al cargar el SPC, de modo que el contrato de alto nivel sigue sin emitir un `startTrack()` para ese formato. La salida PCM se verificó antes/después de este ajuste; no se debe confundir esta compatibilidad técnica con una comparación auditiva final frente al Flash original.

Comando reproducible, después de extraer el banco y compilar el módulo:

```bash
node scripts/audio/test-gme-worker.mjs \
  /path/to/smbc-gme.js \
  /path/to/smbc-gme.wasm \
  /path/to/extracted-music-bank
```

El test automatiza el Worker y el canal PCM, pero no sustituye AudioWorklet en un navegador. Chromium headless del Codespace no puede arrancar por dependencias de sistema ausentes (ATK, CUPS, ALSA, GBM y X11); el entorno no permite instalar paquetes de sistema con privilegios. La prueba de navegador real queda pendiente.


## Prueba de integración Worker + WASM

Se añadió `scripts/audio/test-gme-worker.mjs`, que ejecuta `public/audio/gme.worker.js` dentro de un Worker Thread real de Node, importa el módulo Emscripten y conecta un MessageChannel. Con los bancos SPC y NSF del SWF original se obtuvo:

- Dos ranuras cargadas de forma independiente.
- PCM antes de `resume`: energía absoluta 0; cargar/preparar no inicia audio prematuramente.
- PCM con ambos reproductores activos: energía absoluta 897.723.
- PCM con ambos en pausa: energía 0.
- PCM tras reanudar el SPC: energía 954.196.
- Transferencia y reciclaje de `ArrayBuffer` comprobados.
- Comandos comprobados: selección de pista, pausa, reanudación, seek y `fade-start`.

La prueba también fija el orden original: `start` selecciona la pista (sin llamar a `gme_start_track` para SPC); `resume` inicia el render. La API TypeScript convierte el índice ActionScript con `MusicInfo.TRACK_OFFSET = -1`. El test valida el Worker y el transporte de PCM, no sustituye la prueba del AudioWorklet en navegador real.


## Catálogo de música para runtime

Se añadieron dos pasos reproducibles:

```bash
npm run audio:extract
```

Este comando lee `original/smbc-original-extracted.swf`, extrae los 436 bancos a `public/assets/extracted/music/` y genera `manifest.json` con formato, tamaño, SHA-256 y URL pública. Después `scripts/build_music_catalog.py` genera `public/assets/extracted/music-catalog.json`, enlazando las declaraciones de `Game*.as` con los `SymbolClass` y bancos reales.

Resultado del catálogo actual:

- 83 clases de juego; 78 con canciones y bancos propios y cinco delegadas mediante `setGameToUseAsPlayList()`.
- 1.601 declaraciones de canciones y 436 recursos binarios.
- 1.585 canciones enlazadas a un recurso; 16 canciones de `GameGradius2` permanecen sin recurso porque el símbolo/banco no está en el SWF analizado. No se sustituyen por otro banco de nombre parecido.
- El catálogo JSON ocupa aproximadamente 1,1 MB y se carga bajo demanda mediante `assets.ensureMusicCatalogLoaded()`.

`src/utils/music/musicCatalog.ts` implementa un resolver puro que replica las reglas verificadas de `Game.as`: primera canción de playlist por tipo, playlist temática por tema/set/tipo, override de tipo por `ThemeGroup`, versión hurry o playlist `HURRY`, fallback de música STAR al juego del mapa y ranura secundaria. También respeta las playlists heredadas y la anulación de `overridableMusicTypes` en clases delegadas.

La suite incluye pruebas con fixtures y pruebas de integración contra el catálogo extraído (SMB NES normal/hurry/star y el override nocturno de SMB3). Las pruebas con datos reales se omiten si el usuario aún no ha generado los assets locales; el resto de la suite sigue ejecutándose en un checkout limpio.

**Importante:** los bancos y el catálogo generados están bajo `public/assets/`, que permanece ignorado por Git intencionalmente. Un checkout nuevo necesita recibir el SWF original en `original/smbc-original-extracted.swf` y ejecutar `npm run audio:extract` antes de probar el reproductor en navegador. El motor todavía no está conectado a las llamadas de `SoundManager.setBgm()`; esta fase deja preparada y validada la resolución de canciones, no declara que el BGM ya esté reproduciéndose en el juego.
