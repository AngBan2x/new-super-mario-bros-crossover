# Extracción de recursos SWF de SMBC 3.1.21

## Hallazgo observado

El archivo `original/smbc-original-extracted.swf` disponible en el entorno es un contenedor Flash, no necesariamente la película que contiene directamente todos los recursos del juego. El extractor musical recuperó recursos recorriendo etiquetas `DefineBinaryData` (87) que contienen otras películas SWF.

La estructura observada en la compilación 3.1.21 es:

1. Película SWF exterior (`FWS` o `CWS`) con `MainSwfClassContainer_MainSwfClass_dataClass`.
2. Una película SWF intermedia dentro de `DefineBinaryData`.
3. Un payload `MatryoshkaContent_byteArrayAsset` comprimido en formato LZMA-Alone.
4. La película interna que contiene los símbolos, bitmaps, clips y sonidos utilizados por el juego.

El nombre de las clases y la estructura se obtuvieron del inventario del SWF original. El recorrido no ejecuta ActionScript.

## Implementación

- `scripts/swf_container.py` normaliza películas `FWS`/`CWS`, comprueba longitudes, enumera etiquetas y recorre películas anidadas.
- Para `DefineBinaryData` se omiten los primeros seis bytes (CharacterID y reserved) antes de inspeccionar el payload.
- El contenedor LZMA-Alone se valida contra su longitud declarada y límites de tamaño/memoria. La descompresión LZMA se intenta solo para la clase Matryoshka identificada, evitando tratar binarios arbitrarios como contenedores.
- `scripts/extract_smbc_assets.py` valida cada capa por separado y selecciona una película que satisfaga todos los marcadores de SMBC. No combina IDs de películas distintas ni debilita `validate_smbc_swf`.
- La extracción conserva los metadatos de los 11 efectos de Sophia recuperados de la referencia 1.2.03 cuando sus archivos están presentes.
- Las pruebas `scripts/test_swf_container.py` y `scripts/test_extract_smbc_assets.py` utilizan películas sintéticas; no incluyen ni versionan recursos propietarios.

## Verificación ejecutada en Windows

Comandos ejecutados desde la raíz del repositorio:

```powershell
py -3 -m unittest discover -s scripts -p 'test_*.py'
py -3 scripts/extract_smbc_assets.py original/smbc-original-extracted.swf
py -3 scripts/extract_smbc_assets.py --check
bun run test
bun run lint
bun run build
git diff --check
```

Resultados observados:

- Extracción real validada en la **capa anidada 2**.
- 573 PNG, 267 hojas BmdInfo, 289 fondos, 189 clips y 12 clips SFX extraídos.
- Campañas: SMB (33 niveles/62 áreas), Lost Levels (52/110) y Special (32/74).
- `extract:check`: 573 imágenes, 189 clips, 23 entradas SFX en el manifiesto y 3 campañas.
- Python unittest: 28 pruebas aprobadas.
- Vitest: 13 archivos y 458 pruebas aprobadas.
- `bun run lint`: aprobado (`tsc --noEmit`).
- `bun run build`: aprobado. Vite mantiene el aviso existente de chunk JavaScript superior a 500 kB (559.16 kB minificado; 158.40 kB gzip).

La extracción escribe recursos en `public/assets/extracted/`, ruta local ignorada por Git. No se deben versionar sprites, fondos, sonidos ni archivos SWF/EXE/ZIP originales.

## Estado y límites

- **Observado:** el SWF original contiene capas anidadas y un payload LZMA-Alone asociado a Matryoshka.
- **Implementado y probado:** recorrido SWF anidado, límites de descompresión, validación por capa y conservación de los metadatos de los 11 SFX de Sophia disponibles localmente.
- **Pendiente:** inspección visual de sprites, fondos y timelines extraídos contra el juego original; la extracción y los tests estructurales no prueban por sí solos la paridad visual 1:1.


## Auditoría visual y de recortes UV

Se inspeccionaron visualmente las hojas principales de Sophia (variantes 000–010), Mario, mapa y enemigos. Las hojas de Sophia muestran el vehículo, ruedas, explosiones, proyectiles, pickups, HUD y variaciones cromáticas. Esta revisión confirma que los PNG son legibles y contienen esos elementos, pero no demuestra por sí sola que cada frame se componga igual que en Flash.

Se contrastó además el manifiesto de timelines con las dimensiones PNG reales:

- 189 clips, 2.302 frames y 2.881 capas directas.
- Se encontraron 68 rectángulos UV que exceden las dimensiones de la hoja predeterminada, repartidos en cinco clips:
  - `Scenery`: 51 referencias a la hoja de mapa CID 106 (596×211), con coordenadas Y como 300, 315, 320 y 450. Entre las etiquetas afectadas figuran `castleBrownDoorBottom`, `castleGrayDoorBottom` y varias piezas de nubes.
  - `BlackMageSpell`: 8 referencias a CID 99 (1307×383), con Y=383. Afectan los segmentos etiquetados `fireStart`/`fireEnd` e `iceStart`/`iceEnd`.
  - `Bowser` y `BowserFake`: 4 referencias con Y=-18.
  - `SceneryTheme`: 5 referencias con Y=674 frente a los 483 píxeles de `theme_000`. Hay variantes de tema con alturas 721 y 959, por lo que estos cinco casos no se pueden clasificar como inválidos sin evaluar el tema activo.
- El renderer web descarta una capa si cualquier borde de su UV queda fuera de la hoja seleccionada. Por tanto, los casos de `Scenery` y `BlackMageSpell` requieren comparación con la composición original antes de decidir si el manifiesto es erróneo o si esos estados son intencionalmente vacíos/no aplicables a la hoja base.
- El código AS3 confirma que `Scenery` selecciona frames por etiqueta mediante `gotoAndStop(stopFrame)`, y `BlackMageSpell` selecciona las etiquetas de hechizo con `gotoAndStop(spell.name + "Start")`. Esto hace que los casos sean relevantes y no deban descartarse como simples frames sin uso.

**No se aplicó una corrección automática de UV.** Desplazar o limitar coordenadas sin reconstruir la transformación de máscara podría mostrar píxeles equivocados. La extracción y `--check` pasan, pero `--check` no valida actualmente todos los límites UV. Queda pendiente comparar estos casos contra el SWF original en ejecución o reconstruir la transformación exacta de bitmap/máscara para cada clip.

### Integridad de timelines y tags de colocación

La auditoría estática del SWF encontró 45 tags `PlaceObject3` dentro de definiciones de sprites, pero ninguno dentro de los 189 clips `MovieClipInfo` que se exportan como timelines jugables. Los timelines de esos clips usan `PlaceObject2`; los `PlaceObject3` observados pertenecen a sprites internos usados como wrappers de bitmap.

La validación de manifiestos se incorporó a `extract_smbc_assets.py --check` mediante `validate_sprite_manifest`. Verifica:

- Secuencia de frames y correspondencia con `totalFrames`.
- Etiquetas dentro del rango de cada clip.
- Existencia de cada `bmpCid` y cada referencia a subclip.
- Ausencia de ciclos en el grafo de subclips, para evitar recursión infinita del renderer.
- Formato y valores finitos de UV, transformaciones y rectángulos de colisión.

Sobre los manifiestos extraídos localmente: 189 clips, 2.302 frames y 2.881 capas directas; cero referencias de hoja/subclip ausentes, cero etiquetas fuera de rango, cero secuencias de frames discontinuas, cero geometrías/transformaciones no finitas y cero ciclos de subclips (profundidad máxima observada: 1). `--check` aprobó con esta validación adicional.

La resolución estática de límites de máscaras también contempla `PlaceObject3` (tag 70), además de `PlaceObject2` (tag 26), porque ambos pueden aparecer dentro de sprites anidados. La extracción usa ahora un lector común de CharacterID para ambos tags al construir las relaciones de wrappers de bitmap, padres de sprites, el logo y las referencias de fondos. Se añadieron pruebas sintéticas para la lectura de referencias y para la acumulación de límites. Al repetir la extracción real, se conservaron los 573 PNG, 189 clips y 289 fondos; los 68 UV fuera de los límites de las hojas base permanecieron sin cambios. Por tanto, la ausencia de soporte para tag 70 no explica esos casos y no se presenta como su corrección.

Esta validación estructural no declara válidos todos los límites UV contra cada hoja/skin; los casos fuera de límites descritos en la sección de auditoría visual siguen pendientes de comparación con el runtime Flash.


### Clasificación de los UV fuera de límites

La inspección de los frames afectados permite acotar el riesgo, aunque no autoriza a corregir sus coordenadas automáticamente:

- `Bowser` frames 27–28 aparecen después de la etiqueta final `die_8` (frame 26); `BowserFake` frames 16–17 aparecen después de `die` (frame 15). Son frames finales sin etiqueta de animación.
- Los 8 frames de `BlackMageSpell` fuera de hoja corresponden a las secuencias `fireStart`–`fireEnd` e `iceStart`–`iceEnd`. La clase AS3 `BlackMage` los invoca, pero la selección de subclase de `WarriorOfLight` está comentada en `pressSpcBtn` y el registro `BlackMageSpellMaster` también está comentado. No aparecen referencias literales a BlackMage en los XML de las tres campañas extraídas. Se clasifican como ruta aparentemente inactiva en esta compilación, no como defecto confirmado del renderer.
- Las etiquetas de `Scenery` fuera de hoja (castillos, nubes, colinas, poleas y textos de warp zone) están definidas en `LevelDataTranscoder`, pero no aparecen literalmente en los XML extraídos de SMB, Lost Levels o Special. Pueden pertenecer a niveles personalizados/editor u otros modos; no se descarta que sean relevantes fuera de las campañas incluidas.
- Los cinco UV de `SceneryTheme` (frames 34–36 y 41–42) corresponden a `treeGreenLeavesBottom`, `treeGreenLeavesSmall`, `treeGreenLeavesTop`, `treeWhiteLeavesSmall` y `treeWhiteLeavesTop`, todos con Y=674. La familia de hojas `theme_NNN` mide 885 px de ancho y tiene alturas de 483, 721 o 959 px. Estas dimensiones son consistentes con el atlas que usa el renderer: cuatro columnas de 221 px y filas de 238 px (con píxeles residuales de borde). La altura de cada hoja determina cuántas filas de temas caben; el renderer calcula la celda a partir de `themeNum` y solo aplica el desplazamiento si el rectángulo completo queda dentro de la hoja. Ninguna de esas cinco etiquetas aparece en los XML de las tres campañas extraídas. Además, cuatro están comentadas en `Scenery.THEME_DCT`; `treeGreenLeavesBottom` sí está registrada, pero no aparece en las campañas. Se clasifican como rutas no observadas en las campañas incluidas, no como defectos confirmados.

#### Trazado de la máscara de Scenery

Se siguió un caso real de `Scenery` (frame 3) desde los tags SWF hasta el cálculo que replica `CustomMovieClip.draw()`:

- El frame coloca el wrapper `skin` (CID 107) en `tx=-274`, `ty=-600.25`, y `skinMask` (CID 14) con escala aproximada `31.999`.
- El wrapper contiene el bitmap CID 106 con matriz identidad. La máscara contiene la forma CID 13.
- El cálculo geométrico reconstruido produce UV `[137, 300, 16, 16]`, igual al manifiesto.
- El bitmap CID 106 y el BmdInfo Map000 (CID 1317) miden ambos 596×211. `CustomMovieClip.getMasterBmd()` selecciona `drawingBoardMapSkinCont.bmd` para `TYPE_MAP`; `draw()` copia desde ese bitmap usando `skinMask.getBounds(bmp)`.
- `copyPixelsOfsPnt` solo se asigna en `WarriorOfLight`, no en `Scenery`. Por ello, no hay evidencia en el código AS3 revisado de un offset especial que explique Y=300.

Este trazado confirma que el manifiesto reproduce las matrices SWF observadas, pero la región resultante no cabe en la hoja Map000. Sigue sin determinarse si esos frames son datos residuales no utilizados o si existe una transformación/relación de bitmap que aún no se ha modelado. No se ha alterado el UV ni se declara resuelto.

### Smoke test de navegador local

Se ejecutó Vite en la copia local y se abrió el juego con Microsoft Edge headless mediante DevTools Protocol:

- Viewports probados: 1280×720 y 1280×900. La transición del menú necesita terminar antes de evaluar su encaje; tras la transición, el panel completo queda visible en ambos tamaños.
- Flujo: título → menú principal → nueva partida → selección de personaje → nivel.
- Sophia III en World 1-1: HUD y escena visibles; ArrowRight mueve el vehículo, KeyX ejecuta el salto y KeyZ dispara un proyectil visible.
- Mario en World 1-4: carga la escena de castillo y el HUD de Bowser (8/8); movimiento y salto funcionan en el primer tramo.

Este smoke test confirma carga, renderizado básico y entrada de teclado en navegador. No valida audio, todas las animaciones, colisiones exhaustivas ni paridad 1:1. Las capturas de diagnóstico se guardaron únicamente en la carpeta temporal de Windows y no se añadieron al repositorio.


### Verificación independiente del audio ADPCM — 2026-12-15

Se inspeccionó el SWF 3.1.21 suministrado (SHA-256 `ecf7c70cbf8dfad43c092f247e2b16dff67272bd092d184eb062089c6d9e5163`), recorriendo sus dos capas contenedoras hasta la película interna (SWF v14, 42.693.822 bytes). La película contiene 13 tags `DefineSound`; 12 se publican como efectos de sonido en el manifiesto (el recurso `RepeatingSilenceOverrideSnd` se omite deliberadamente). El contenedor externo no contiene pistas de audio independientes: FFprobe solo identifica su flujo de vídeo SWF.

Para validar el decodificador ADPCM sin ejecutar ActionScript:

- Se construyeron películas SWF mínimas temporales a partir de los tags `DefineSound` originales y se decodificaron con el decoder independiente `adpcm_swf` de FFmpeg.
- Se compararon las muestras PCM con la salida de `decode_swf_adpcm()` del extractor. Los 10 recursos ADPCM coincidieron muestra por muestra en toda la región que el flujo comprimido permite decodificar.
- Se añadió una prueba unitaria sintética con vector mono de 2 bits; sus cinco muestras esperadas también se contrastaron con FFmpeg.
- En seis recursos, el campo `sampleCount` del tag SWF declara entre una y tres muestras más que las que permite recuperar el flujo ADPCM. FFmpeg y el decoder del proyecto terminan en el mismo límite; no se rellenaron muestras inventadas ni se cambió la extracción para ocultar esa diferencia.

La comprobación de archivos locales confirmó que los WAV publicados conservan la frecuencia de muestreo y, en los casos completos, el número de frames esperado. Los seis WAV con diferencia de cola coinciden con el límite real de decodificación de FFmpeg.

**Alcance:** esta verificación aporta paridad de decodificación de los recursos ADPCM SFX, no comparación de mezcla, volumen, latencia o salida acústica del juego Flash. Tampoco valida la música NSF/SPC/GBS/SAP/KSS: para eso sigue siendo necesario ejecutar el runtime original y capturar su salida de audio. No se presenta como equivalencia acústica global.
