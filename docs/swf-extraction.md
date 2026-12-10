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
- Las pruebas `scripts/test_swf_container.py` utilizan películas sintéticas; no incluyen ni versionan recursos propietarios.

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
- Ausencia de ciclos en el grafo de subclips, para evitar recursi?n infinita del renderer.
- Formato y valores finitos de UV, transformaciones y rectángulos de colisión.

Sobre los manifiestos extraídos localmente: 189 clips, 2.302 frames y 2.881 capas directas; cero referencias de hoja/subclip ausentes, cero etiquetas fuera de rango, cero secuencias de frames discontinuas y cero geometrías/transformaciones no finitas. `--check` aprobó con esta validación adicional.

Esta validación estructural no declara válidos todos los límites UV contra cada hoja/skin; los casos fuera de límites descritos en la sección de auditoría visual siguen pendientes de comparación con el runtime Flash.
