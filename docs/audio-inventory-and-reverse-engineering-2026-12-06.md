# Inventario e ingeniería inversa del audio — 2026-12-06

## Alcance y fuentes examinadas

Esta auditoría separa tres capas:

1. Efectos de sonido (SFX): muestras SWF DefineSound y referencias SoundInfo.
2. Música y efectos musicales (BGM/MFX): pistas de consola reproducidas por Game Music Emu (GME).
3. Port web: archivos presentes en public/assets/extracted/sfx, manifiesto y asignaciones de src/utils/audio.ts.

Fuentes disponibles en el Codespace:
- original/smbc-original-extracted.swf: SWF v14 extraído de la build Offline/4.0; FWS sin compresión.
- original/Super Mario Bros. Crossover v3.1.2 MOD.zip: ejecutable Windows. El SWF mayor encontrado dentro del EXE coincide aproximadamente con el SWF v14 anterior, pero el extractor genérico selecciona firmas internas falsas y falla al validar el stream. El EXE no se ejecutó.
- sophia-audio-candidates-1.2.03.zip: tres candidatos de audio de Sophia procedentes de 1.2.03.
- Código ActionScript: SoundNames.as, SoundInfo.as, MusicInfo.as, GameMusicEmu.as, Song.as y SoundManager.as.

El archivo Trilogy con SWF 1.2.03, 2.1.11 y 3.1.21 no está montado en el Codespace en esta sesión; el análisis del archivo adjunto se ha realizado en el entorno de trabajo de esta conversación. La auditoría inicial del contenedor exterior 3.1.21 encontró cero tags DefineSound, pero sí un DefineBinaryData de ID 48 que contiene un SWF FWS v14 comprimido con LZMA. Al descomprimirlo aparecen 13 DefineSound y 499 DefineBinaryData. Por tanto, el primer recuento exterior no representaba el banco de audio completo. Para 2.1.11 se registraron 12 DefineSound, sin exports de Sophia.

## Hallazgo clave: recursos de audio dentro del SWF 3.1.21

El payload DefineBinaryData ID 48 del SWF 3.1.21 comienza con una cabecera LZMA-alone (propiedades 0x5D, diccionario de 8 MiB). La descompresión produce un SWF FWS v14 de 42,693,822 bytes. Ese SWF interno contiene 13 DefineSound y 499 DefineBinaryData.

Comparación con el SWF Offline 4.0 suministrado:
- Los 13 DefineSound tienen los mismos nombres exportados y los mismos bytes de payload.
- Los 499 DefineBinaryData comparten los mismos IDs y sus 499 payloads son idénticos byte por byte.
- El SWF interno completo no es idéntico al SWF Offline completo (tamaño y otros tags difieren), por lo que la equivalencia se limita a esos recursos binarios comprobados.

Esto demuestra que el contenedor 3.1.21 sí incluye el banco común de SFX y los datos binarios de música presentes en Offline 4.0. Los 13 SFX son los enumerados en la tabla de la sección 4.0. No incluye, en ese banco, SophiaGetPickupSnd ni los otros efectos exclusivos de Sophia: esos nombres siguen apareciendo en SoundInfo.as, pero la muestra no está en el recurso encapsulado.

## Hallazgo ampliado: SWF 1.2.03 del archivo Trilogy

He inspeccionado directamente el SWF 1.2.03 del ZIP aportado, descomprimido de CWS a FWS (versión SWF 10). Contiene 84 tags DefineSound y los 84 tienen un símbolo exportado con nombre. La distribución es 63 ADPCM y 21 MP3; 83 muestras están a 22.05 kHz y una a 11.025 kHz. Las 84 muestras son mono.

El inventario de 1.2.03 sí contiene el sonido que falta a Sophia, además de los demás sonidos específicos del vehículo. Este SWF también contiene 16 tags DefineBinaryData: 15 payloads con cabecera NSF y uno con datos XML de niveles. A diferencia de 4.0, en este build no aparece un banco de música SPC/GBS/SAP; el código de esa versión y sus recursos binarios deben analizarse por separado.

Los 84 símbolos de audio identificados, agrupados por prefijo original, son:
- Game (19): GamePointsSnd, GameItemAppearSnd, GameBowserFireSnd, GameCharacterSelectCursorSnd, GameFlagPoleSnd, GameBrickBreakSnd, GameSecondsLeftIntroSnd, GamePauseSnd, GameBowserFallSnd, GameCanonSnd, GameStompSnd, GameVineSnd, GameKickShellSnd, GameHitCeilingSnd, GameNewLifeSnd, GamePowerUpSnd, GameBridgeBreakSnd, GameCoinSnd, GamePipeSnd.
- Samus (14): SamusDieSnd, SamusGetMissileSnd, SamusLandSnd, SamusShootMissileSnd, SamusJumpSnd, SamusBombSetSnd, SamusBombExplodeSnd, SamusStepSnd, SamusShortBeamSnd, SamusMorphBallSnd, SamusBulletProofSnd, SamusHitEnemySnd, SamusLongBeamSnd, SamusWaveBeamSnd.
- Sophia (11): SophiaHoverSnd, SophiaKillEnemySnd, SophiaOpenSnd, SophiaBulletExplodeSnd, SophiaGetPickupSnd, SophiaLandSnd, SophiaMissileSnd, SophiaJumpSnd, SophiaShootSnd, SophiaDieSnd, SophiaHitEnemySnd.
- Mega Man (9): MegaManFireSnd, MegaManLandSnd, MegaManChargeLoopSnd, MegaManShootSnd, MegaManDeflectSnd, MegaManHitEnemySnd, MegaManTeleportSnd, MegaManChargeShotSnd, MegaManChargeStartSnd.
- Link (7): LinkShootSwordSnd, LinkStabSnd, LinkDieSnd, LinkIntroLevelSnd, LinkBoomerangSnd, LinkHitEnemySnd, LinkGetItemSnd.
- Simon (7): SimonHitSnd, SimonHitEnemySnd, SimonGetBigHeartSnd, SimonAxeSnd, SimonFlameWhipSnd, SimonWhipSnd, SimonHitCandleSnd.
- Bill (7): BillElectrecuteSnd, BillNormalShotSnd, BillLandSnd, BillMachineGunSnd, BillShotHitSnd, BillSpreadSnd, BillDieSnd.
- Ryu (6): RyuAttackSnd, RyuDamageEnemySnd, RyuTakeDamageSnd, RyuThrowBigStarSnd, RyuJumpSnd, RyuThrowSmallStarSnd.
- Mario (3): MarioJumpBigSnd, MarioJumpSmallSnd, MarioFireballSnd.
- Global (1): RepeatingSilenceSnd.

| Símbolo | ID | Códec | Frecuencia | Muestras | Duración aprox. |
|---|---:|---|---:|---:|---:|
| SophiaGetPickupSnd | 1929 | ADPCM | 22.05 kHz | 13,184 | 598 ms |
| SophiaHoverSnd | 1906 | MP3 | 22.05 kHz | 25,862 | 1,173 ms |
| SophiaKillEnemySnd | 1907 | ADPCM | 22.05 kHz | 12,779 | 580 ms |
| SophiaOpenSnd | 1913 | ADPCM | 22.05 kHz | 5,062 | 230 ms |
| SophiaBulletExplodeSnd | 1916 | ADPCM | 22.05 kHz | 4,731 | 215 ms |
| SophiaLandSnd | 1941 | ADPCM | 22.05 kHz | 1,093 | 50 ms |
| SophiaMissileSnd | 1949 | MP3 | 22.05 kHz | 20,166 | 915 ms |
| SophiaJumpSnd | 1955 | ADPCM | 22.05 kHz | 4,327 | 196 ms |
| SophiaShootSnd | 1961 | ADPCM | 22.05 kHz | 5,833 | 265 ms |
| SophiaDieSnd | 1962 | MP3 | 22.05 kHz | 31,118 | 1,411 ms |
| SophiaHitEnemySnd | 1966 | ADPCM | 22.05 kHz | 5,062 | 230 ms |

También está presente GameHitCeilingSnd (ID 1975, ADPCM, 22.05 kHz, 4,327 muestras / 196 ms), junto con GameItemAppearSnd, GamePowerUpSnd, GameCoinSnd, GameBrickBreakSnd, GamePipeSnd, GameNewLifeSnd, GameFlagPoleSnd y otros efectos comunes. Esto confirma que no dependemos de SmbcSounds.swf para obtener estos nombres en la versión 1.2.03.

La muestra SophiaGetPickupSnd no está actualmente en public/assets/extracted/sfx ni en sfx-manifest.json, pese a que audio.ts ya tiene un cue con ese identificador. Por tanto, el port está cayendo al sonido sintetizado en vez de reproducir la muestra original. El ZIP de candidatos de Sophia contiene solo jump, land y hover; no contiene GetPickup. La extracción completa del banco 1.2.03 queda como siguiente paso de recuperación, manteniendo su procedencia claramente etiquetada y sin declararla equivalente a 3.1.21.

## Inventario estático del código original

SoundNames.as declara 233 constantes:
- 40 BGM
- 21 MFX
- 150 SFX
- 22 constantes auxiliares (prefijos, tipos y sufijos)

SoundInfo.as contiene 88 declaraciones Embed de SFX: 13 activas y 75 comentadas. Las 13 activas son:
- BillMachineGunSnd
- BillNormalShotSnd
- GameBridgeBreakSnd
- GameCharacterSelectCursorSnd
- GamePointsSnd
- LinkBoomerangSnd
- LinkJumpSnd
- MegaManScrewCrusherSnd
- MegaManWaterShieldSnd
- RepeatingSilenceSnd
- SamusIceBeamSnd
- SamusLongBeamSnd
- SamusStepSnd

Las declaraciones comentadas incluyen sonidos Sophia, entre ellos SophiaGetPickupSnd (offset SFX_REF +10) y GameHitCeilingSnd (offset +7). Son offsets de nivel de `SoundLevels.as`, no valores dB; los símbolos estaban comentados en `SoundInfo.as` y no forman parte del banco común activo de 4.0.

## Resultados binarios del SWF v14 (Offline/4.0)

El SWF contiene 13 tags DefineSound, todos asociados a exports legibles:

| Símbolo | ID | Códec SWF | Frecuencia | Canales | Muestras |
|---|---:|---|---:|---:|---:|
| SamusIceBeamSnd | 287 | ADPCM | 44.1 kHz | mono | 5,162 |
| SamusLongBeamSnd | 288 | ADPCM | 22.05 kHz | mono | 2,967 |
| GamePointsSnd | 289 | ADPCM | 22.05 kHz | mono | 2,930 |
| GameCharacterSelectCursorSnd | 290 | ADPCM | 22.05 kHz | mono | 1,681 |
| BillMachineGunSnd | 291 | ADPCM | 22.05 kHz | mono | 11,714 |
| MegaManWaterShieldSnd | 292 | MP3 | 22.05 kHz | mono | 23,216 |
| BillNormalShotSnd | 293 | ADPCM | 22.05 kHz | mono | 12,448 |
| LinkBoomerangSnd | 294 | ADPCM | 22.05 kHz | mono | 7,230 |
| LinkJumpSnd | 295 | ADPCM | 22.05 kHz | mono | 9,399 |
| GameBridgeBreakSnd | 296 | ADPCM | 22.05 kHz | mono | 3,739 |
| SamusStepSnd | 297 | ADPCM | 22.05 kHz | mono | 321 |
| RepeatingSilenceSnd | 298 | MP3 | 11.025 kHz | mono | 110,245 |
| MegaManScrewCrusherSnd | 299 | Nellymoser | 22.05 kHz | mono | 7,791 |

Estos 13 símbolos coinciden exactamente con las 13 declaraciones activas de SoundInfo.as. El manifiesto web contiene actualmente 15 recursos; los dos adicionales deben conservar su procedencia y no sustituirse por recursos 4.0 sin comparación.

El SWF contiene además 499 tags DefineBinaryData:
- 371 payloads con cabecera SNES (SPC)
- 30 con NESM (NSF)
- 20 con GBS\x01 (GBS)
- 10 con NSFE
- 4 con SAP\r (SAP)
- 63 con otras cabeceras o datos

60 payloads tienen exports sample.libgme.*. Sus cabeceras identifican estructuras, clases y símbolos internos de libgme, no pistas musicales. Los demás incluyen datos de música. Las cabeceras concuerdan con los formatos enumerados en MusicInfo.as y con los tipos de emulador de GameMusicEmu.as.

## Arquitectura de música original

- MusicInfo.as define bancos NSF, NSFE, SPC, GBS, KSS, VGM y SAP, y asocia playlists a personajes, situaciones y consolas.
- Song.as almacena formato, índice de pista, volumen, inicio, loop y fade.
- SoundManager.playMusic() carga la clase binaria de la pista, selecciona el índice, aplica desplazamiento NSF, busca al tiempo de inicio, configura volumen y comienza la reproducción.
- GameMusicEmu.as usa libgme para decodificar audio. La música no es una colección fija de MP3: el port debe preservar selección, track, seek, loop, fades, calidad y cambios de música por estado/personaje.
- SoundNames.as declara identificadores lógicos BGM/MFX; el contenido real se resuelve en playlists y clases de MusicInfo.as.

## Estado observado del port web

- El runtime carga sfx-manifest.json y decodifica los archivos con Web Audio.
- audio.ts mantiene un mapa de cues a símbolos extraídos y offsets de volumen parciales respecto a SFX_REF.
- Hay asignaciones a símbolos que no aparecen en el manifiesto actual; en esos casos no existe buffer original y se usa el SFX sintetizado. Declarar un cue en TypeScript no demuestra que se esté reproduciendo una muestra original.
- El manifiesto actual contiene 15 recursos SFX; todavía no hay un inventario equivalente de pistas BGM/MFX que demuestre cobertura de las playlists originales.

## Conclusiones y siguientes pasos

1. Recuperar música extrayendo blobs de consola de DefineBinaryData y reproducirlos con un emulador compatible; no convertirlos indiscriminadamente a MP3.
2. Mapear cada DefineBinaryData del SWF interno 3.1.21 a su clase AVM2 y a Embed/constantes de MusicInfo.as, conservando ID, nombre, hash, formato y tamaño; después resolver las playlists y los índices de pista.
3. Comparar las 84 muestras SFX de 1.2.03 con los recursos de 3.1.21 y localizar la biblioteca externa que contiene los sonidos exclusivos de Sophia.
4. Para SFX, recuperar muestras nombradas y contrastar duración/forma de onda. Prioridad: SophiaGetPickupSnd, GameHitCeilingSnd y resto de Sophia.
5. Antes de distribuir música o muestras procedentes de ROM, revisar licencia y procedencia. Mantener la extracción forense separada de la decisión de distribución.

## Herramienta reproducible

scripts/inventory_swf_audio.py lee SWF FWS/CWS sin ejecutarlos, inventaría DefineSound y DefineBinaryData, detecta formatos por cabecera, calcula hashes y busca SWF internos comprimidos como LZMA-alone dentro de DefineBinaryData. Ejemplo:

```bash
python3 scripts/inventory_swf_audio.py original/smbc-original-extracted.swf --json /tmp/smbc-audio-inventory.json
```

Acepta SWF FWS/CWS y recupera SWF internos LZMA-alone dentro de DefineBinaryData; todavía no descomprime ZWS ni extrae SWF directamente de ejecutables.


## Recuperación de SophiaGetPickupSnd (2026-12-06)

Se recuperó el sonido desde el SWF CWS 1.2.03 entregado en el archivo Trilogy:

- Símbolo: `SophiaGetPickupSnd`, CharacterID 1929.
- Tag SWF: `DefineSound`, códec ADPCM (SWF SoundFormat 1), 22.05 kHz, mono.
- Conteo declarado: 13,184 muestras; payload del tag: 6,609 bytes.
- SHA-256 del tag DefineSound completo: `ca7894a563c9161c9edd6a05c8eef0a910e1f83fbe2f0b6f8b3e8120bca97219`.
- Se envolvió el tag en un SWF mínimo válido y se decodificó con FFmpeg; el archivo distribuido se transcodificó a MP3 mono 22.05 kHz (4,144 bytes). La transcodificación es con pérdida y no se presenta como copia binaria del original.
- SHA-256 del MP3 distribuido: `e498269b5bc5ef516b557b4e86a075c99af38960be81bdcbec73de4f749e5b25`.
- El manifiesto lo registra con 13,185 muestras decodificadas. El cue `sophiaGetPickup` ya existía y se invoca desde las cuatro rutas de recogida de Sophia en `src/engine/combat.ts`; ahora resuelve al recurso en vez de caer al sintetizador.
- Se aplicó la ganancia original: `SFX_REF=77`, offset `+10`, nivel lineal `87/100 = 0.87` (antes del volumen global del usuario).

Validación técnica del cambio: `npm run lint`, 9 suites / 437 tests y `npm run build` pasan. El build conserva una advertencia preexistente de chunk JS >500 kB. La escucha/validación en navegador y la prueba de adquisición dentro del juego siguen pendientes; no se declara todavía verificado el comportamiento audible en runtime.


## Resolución de clases AVM2 para los 499 recursos binarios

Se amplió `scripts/inventory_swf_audio.py` para leer también los tags `SymbolClass` (76) y seguir recursos `DefineBinaryData` que contienen un SWF anidado, además de los payloads LZMA-alone. El SWF 3.1.21 tiene una cadena de dos niveles: `DefineBinaryData` ID 48 contiene un SWF CWS; ese SWF contiene `DefineBinaryData` ID 1 con el payload LZMA-alone que descomprime al SWF v14 con los 499 recursos.

El análisis del SWF v14 Offline/4.0 confirma:
- 499/499 recursos `DefineBinaryData` tienen una clase asociada en `SymbolClass`.
- 439 clases pertenecen al paquete `com.*`; 60 al paquete `sample.*` (símbolos internos de libgme).
- Los 499 IDs, nombres de clase `SymbolClass` y payloads binarios coinciden exactamente entre el SWF interno de 3.1.21 y el SWF Offline/4.0. Se compararon los 1,235 pares ID/clase de `SymbolClass`: coincidencia 1,235/1,235.
- Los 436 recursos restantes tras separar los 63 payloads de tipo `other` se clasifican por firma como 371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP y 1 KSS. Los 60 `sample.*` son los símbolos de libgme ya identificados, no archivos de música.

El inventario completo con ID, clase, export, formato, bytes y SHA-256 está en `docs/audio-binary-symbol-inventory-2026-12-06.json`. Se generó a partir de `original/smbc-original-extracted.swf` (SWF v14 Offline/4.0); su asociación de clases es aplicable al banco interno 3.1.21 porque la tabla completa de clases, IDs y payloads se verificó idéntica.


## Recuperación del banco completo de SFX de Sophia

Se decodificaron e integraron los siete recursos de Sophia que faltaban en el manifiesto web. Con Jump, Land, Hover y GetPickup ya existentes, el manifiesto ahora contiene los 11 símbolos Sophia identificados en el SWF 1.2.03:

| Símbolo | CharacterID | Códec original | Muestras originales | SHA-256 del tag DefineSound |
|---|---:|---|---:|---|
| SophiaKillEnemySnd | 1907 | ADPCM | 12,779 | `3165f33f0e721c73dd06c434a59e60d25c8322d6937299bca98f2c8a4fb39b75` |
| SophiaOpenSnd | 1913 | ADPCM | 5,062 | `8e1908f9140362eb09f2c8cc81141a9feadfe393de5828e7953e596b3dd02eed` |
| SophiaBulletExplodeSnd | 1916 | ADPCM | 4,731 | `bf8aed05ef96d96de6ef8f6d1aafd9bec5749095f1d166b506c7bf316f3a9837` |
| SophiaMissileSnd | 1949 | MP3 | 20,166 | `bd44b82fbfe811e8f001e43820642db4812a3b3f030416b2c0c5a4525bd55ac3` |
| SophiaShootSnd | 1961 | ADPCM | 5,833 | `ac143058e8a6604a53b441add4cec5101c6f9b7ab55cfdead43664ce3bcf9a27` |
| SophiaDieSnd | 1962 | MP3 | 31,118 | `e464d2d041c2089cc0d98bacef7856871ee78a8a1abbcbb0b2f96abc7e09fd4d` |
| SophiaHitEnemySnd | 1966 | ADPCM | 5,062 | `0fd309e6b698a887fdab33045bedbe098ceef8e8a9b02d7aabc8b745e019e8b3` |

Los siete archivos añadidos se decodificaron desde SWF y se codificaron como MP3 mono 22.05 kHz a 56 kbit/s para distribución web; los tags de origen del SWF se conservaron sin modificar. El manifiesto conserva el número de muestras de la decodificación final. Las rutas de combate existentes ahora usan los recursos originales: `sophiaCannon` → `SophiaShootSnd` y `sophiaMissile` → `SophiaMissileSnd`; también se conectó `sophiaOpen` con `SophiaOpenSnd` para su uso cuando se identifique el evento equivalente. Los niveles de los 11 sonidos se alinearon con los offsets `SoundLevels.SFX_SOPHIA_*` (10, 20, 23 o 15 según el símbolo), aplicados como `(77 + offset) / 100`; no son dB. `SoundInfo.INFO_DCT` aporta el tipo de sonido, mientras que `SoundLevels` aporta la ganancia lineal.

Se añadió una prueba que verifica la presencia de los 11 recursos, sus metadatos de 22.05 kHz y la existencia de cada archivo. La prueba verifica disponibilidad de los recursos y no sustituye una prueba auditiva de cada evento en navegador.


## Corrección de calibración: referencia de volumen SFX

La lectura conjunta de `SoundLevels.as`, `SoundManager.as`, `SoundContainer.as` y `SoundEffect.as` permitió resolver la escala sin ambigüedad:

- `SoundLevels.SFX_REF = 77` y `MAX_VOLUME = 100`.
- `SoundLevels.as` define cada `SFX_*` como `SFX_REF + offset`; el mezclador original divide ese resultado por `LEVEL_DIVISOR = 100`.
- `SoundManager` construye `SND_LEV_DCT` desde las constantes de `SoundLevels`; `SoundEffect.setUpSoundTransform()` usa ese valor para obtener la ganancia lineal. `SoundInfo.INFO_DCT` selecciona la clase de reproducción, pero no es la fuente final del volumen aplicado.
- Por tanto, los offsets de Sophia (+10, +15, +20, +23) **no son decibelios**. Las ganancias originales a volumen global máximo son 0.87, 0.92, 0.97 y 1.00, respectivamente.

Se sustituyó la conversión incorrecta `10^(offset/20)` por la fórmula original `clamp((77 + offset) / 100, 0, 1)` para todos los SFX extraídos, no solo Sophia. También se corrigieron los offsets de Bill y Mega Man para coincidir con `SoundLevels.as` (por ejemplo, Bill -16 y Screw Crusher +20). La prueba automatizada cubre Sophia Pickup (0.87), Sophia Jump (0.97), Sophia Hit (1.00) y Coin (0.62).
