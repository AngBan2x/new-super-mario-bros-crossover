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
- El contenedor LZMA-Alone se valida contra su longitud declarada y límites de tamaño/memoria.
- `scripts/extract_smbc_assets.py` valida cada capa por separado y selecciona una película que satisfaga todos los marcadores de SMBC. No combina IDs de películas distintas ni debilita `validate_smbc_swf`.
- Las pruebas `scripts/test_swf_container.py` utilizan películas sintéticas; no incluyen ni versionan recursos propietarios.

## Verificación

Ejecutar desde la raíz del repositorio:

```powershell
py -3 -m unittest scripts.test_swf_container scripts.test_extract_swf_music
py -3 scripts/extract_smbc_assets.py original/smbc-original-extracted.swf
bun run extract:check
```

La extracción escribe recursos en `public/assets/extracted/`, ruta local ignorada por Git. No se deben versionar sprites, fondos, sonidos ni archivos SWF/EXE/ZIP originales.

## Estado y límites

- **Observado:** el extractor musical encontró SWF anidados y el payload LZMA-Alone en la compilación 3.1.21.
- **Implementado:** recorrido SWF anidado y validación por capa para el extractor general.
- **Pendiente de confirmar:** extracción completa con el SWF local, integridad de todos los manifiestos y revisión visual de sprites/animaciones después de extraer.
