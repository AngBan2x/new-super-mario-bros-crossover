# Correcciones del runtime musical — 2026-12-07

## Causa de la selección incorrecta

La primera integración usaba una tabla aproximada de skinNum a GameClass y no reproducía las dos decisiones independientes de SoundManager.changeMusic():

1. MusicSets.CHARACTER, MAP o RANDOM decide si la playlist procede de la skin actual del personaje o de la skin del mapa.
2. GameSettings.getMusicConsole() decide el índice de consola: NES, SNES, Game Boy, consola de la skin del personaje, consola de la skin del mapa o una consola aleatoria.

El original obtiene BmdSkinCont.games[console]; una misma skin puede apuntar a juegos distintos según la consola. La tabla anterior no podía representar eso.

## Corrección

- scripts/build_skin_music_map.py extrae las asociaciones directamente de BmdInfo.as y las clases de Games.as.
- src/utils/music/originalSkinMusicGames.ts contiene el resultado generado: 173 skins de personaje y las 17 skins de mapa, cada una con cuatro referencias de Games[] y el consoleType original.
- resolveMusicGameSelection() implementa MusicSet y ConsoleType por separado. Los juegos genéricos sin playlist y las referencias no disponibles no se sustituyen por juegos parecidos.
- Se añadieron musicSet y musicType a la configuración con los valores originales por defecto: CHARACTER y CHARACTER.

## Corrección de transiciones y carga

- El Worker expone gme_tell() para guardar la posición antes de cambiar la canción dentro de un slot.
- Las posiciones se guardan por canción y se restauran al volver a ella. Esto cubre cambios de pista, HURRY y retornos de áreas sin reiniciar el tema.
- STAR y las áreas secundarias conservan el estado del slot primario pausado.
- pauseBgm() invalida operaciones asíncronas pendientes y pausa ambos slots; la reanudación no llama a start() si la canción no ha cambiado.
- Los bancos se cachean por URL y por slot. Repetir una pista del mismo banco evita descargar y volver a crear el emulador.
- El primer banco se descarga en paralelo con la inicialización del Worker/WASM. También se precargan en segundo plano los bancos de HURRY y STAR cuando están disponibles para la selección actual.

## Verificación

- 173 skins de personaje y 17 skins de mapa extraídas; cero entradas sin parsear.
- Tests unitarios de selección por skin/consola y MusicSet.
- Test del caché: dos solicitudes concurrentes y una posterior comparten una única descarga.
- Smoke test del Worker: gme_tell() devuelve la posición buscada y confirma que la posición no avanza durante la pausa.
- La escucha manual de cada skin y de los cambios de área sigue siendo necesaria para confirmar paridad perceptiva en navegador.
