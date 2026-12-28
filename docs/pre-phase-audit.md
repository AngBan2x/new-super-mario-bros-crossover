# Auditoría previa a Fase 1

Fecha: 2026-12-01  
Rama de trabajo: `web-port`  
Alcance: análisis estático de los extractores y del EXE aportado; revisión documental/código seleccionado de `gemini/web-port` y `claude/web-port-scaffold`. El EXE no se ejecutó.

## 1. Verificación del archivo de entrada

Archivo ZIP: `Super Mario Bros. Crossover v3.1.2 MOD.zip`  
Miembro: `supermariobroscrossover.exe` (58,150,386 bytes)  
SHA-256 del EXE: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`

El trailer del proyector contiene `563412fa` y el tamaño final little-endian es 42,699,698. El SWF empieza en el offset 15,450,680; firma `FWS`, versión 14; su longitud declarada y real son ambas 42,699,698. El primer `FWS` hallado por búsqueda simple no es el stream completo, por lo que la validación de longitud es obligatoria.

Parseo independiente de límites de tags: 1,367 tags incluyendo `End`; el final de tags coincide exactamente con el final del SWF. Conteos: tag 14 = 13, tag 36 = 573, tag 39 = 244, tag 76 = 1, tag 87 = 499. El tag 76 contiene 1,235 nombres de símbolos.

## 2. Extracción y XML

Los tres bloques de campaña se encuentran en `DefineBinaryData` (tag 87), empiezan en `<LEVELDATA>` y se extrajeron con estas longitudes:

| Campaña | Bytes |
|---|---:|
| Lost Levels | 4,154,546 |
| SMB | 1,610,002 |
| Special | 2,013,610 |

Los SHA Git-blob calculados de los bytes extraídos coinciden exactamente con los blobs de `assets/documents/levelDataLostLevels.xml`, `levelDataSmb.xml` y `levelDataSpecial.xml` en `gemini/web-port`. Esto confirma identidad byte a byte, no solo igualdad de tamaño.

El XML sin transformación falla por ampersands dobles en modificadores como `&&HideOnDifficulties=...`; aplicando el escape de ampersands desnudos descrito por el extractor Gemini, los tres bloques parsean como XML con raíz `LEVELDATA`. La extracción debe conservar siempre los bytes originales y aplicar la sanitización solo en la capa de parseo/consumo.

## 3. Evaluación de extractores

### `scripts/extract_embedded_swf.py` en `web-port`

Fortalezas: no ejecuta el EXE; comprueba que el tamaño declarado cabe dentro del archivo; valida límites de tags y cabeceras largas; preserva payloads originales para tags 14, 36 y 87; verifica al final que la longitud declarada coincide con la longitud del SWF descomprimido.

Pendientes: actualmente elige el candidato completo de mayor longitud, pero no valida por sí mismo que su estructura de tags termine correctamente antes de seleccionarlo; añadir pruebas con falsos positivos/truncamientos. Reconoce ZWS pero no lo descomprime (lo declara explícitamente). No convierte imágenes ni audio, por diseño.

### Extractor Claude (`tools/extract_swf.py`)

El trailer esperado coincide con este EXE y la extracción de su intervalo SWF es correcta para este archivo. Sin embargo, el parser de tags no comprueba los límites de cada payload; el flujo de extracción de imágenes trata cualquier formato distinto de 3 como ARGB; los nombres de salida no resuelven colisiones; y el archivo no verifica que la longitud del SWF coincida con la declarada. Conservar como referencia, no como extractor de confianza sin endurecer.

### Extractor Gemini (`scripts/extract_smbc_assets.py`)

Tiene cobertura funcional más amplia (sprites, atlas/manifiestos, audio y XML) y sanitización explícita de los modificadores XML. Su búsqueda de SWF por firma debe endurecerse para rechazar candidatos truncados y validar longitud/estructura antes de extraer; no debe considerarse un verificador independiente hasta cubrir esos casos con tests.

## 4. Decisión provisional de arquitectura

| Área | Decisión | Justificación / condición |
|---|---|---|
| Base de trabajo | Mantener `web-port` como rama de auditoría; no cambiar aún la base del port | La evidencia actual no basta para declarar ganador a Gemini o Claude. |
| Motor/render | No fusionar ni reescribir todavía | Gemini describe React/TS/Canvas; Claude describe Phaser/TS. Hace falta comparar el código real, tests y estado de ejecución. |
| Extractor de bajo nivel | Conservar `extract_embedded_swf.py`, añadir tests | Preserva datos y tiene validación estructural; necesita casos adversariales. |
| Extractor de assets | Reutilizar selectivamente la lógica Gemini después de tests | Más cobertura, pero validar PNG/audio/manifiestos por separado. |
| Extractor Claude | Referencia de parsing, no fuente autoritativa | Tiene supuestos más frágiles y manejo limitado de errores. |
| XML original | Conservar exacto; sanitizar solo al parsear | Los hashes de Git confirman que los bloques extraídos son idénticos a los XML versionados. |
| Documentación/proceso | Adoptar registro de decisiones, pruebas y limitaciones | Claude aporta reglas claras de trabajo; Gemini aporta una estrategia de pruebas más extensa. |

## 5. Criterios de salida de auditoría / entrada a Fase 1

- [x] EXE inspeccionado sin ejecutarlo; firma, versión, offset y longitud SWF confirmados.
- [x] Límites de tags validados independientemente; conteos registrados.
- [x] XML extraídos comparados byte a byte con los XML versionados; sanitización de parseo probada.
- [ ] Añadir y ejecutar pruebas automatizadas del extractor: FWS/CWS, firma falsa, candidato truncado, longitud incorrecta, tag largo truncado y tag fuera de límites.
- [ ] Ejecutar `npm test`, `npm run lint` y `npm run build` de Gemini en un checkout reproducible.
- [ ] Ejecutar pruebas equivalentes de Claude desde su directorio `web/`; revisar diferencias de alcance y errores reales.
- [ ] Verificar en navegador el estado actual de cada rama con assets locales y capturas, sin redistribuir assets.
- [ ] Cerrar decisión de base y fijar el primer objetivo de paridad medible antes de iniciar Fase 1.

## 6. Bloqueos y decisiones

No se requiere una decisión del usuario para continuar la auditoría. El bloqueo actual es operativo: en esta sesión se puede inspeccionar GitHub y el archivo aportado, pero no hay un checkout de ambos proyectos con dependencias instaladas para ejecutar sus suites o capturar el navegador. No afirmaré que esas pruebas pasan hasta ejecutarlas.

Antes de Fase 1, el siguiente trabajo necesario es preparar un checkout reproducible de ambas ramas, ejecutar las suites y verificar el arranque; después actualizar esta matriz con resultados observados. No ejecutar el EXE original.
