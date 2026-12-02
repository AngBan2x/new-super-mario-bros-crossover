# Informe de progreso — 1 de diciembre de 2026

## Estado general

El port se encuentra en una fase de análisis técnico y diagnóstico de paridad con el juego original. La extracción estática del SWF y la revisión del código ActionScript 3 han permitido confirmar la estructura de campañas, personajes y varios comportamientos internos. Todavía no se han aplicado correcciones de código derivadas de esta investigación en la rama `gpt/web-port`.

## Avances confirmados

### Recursos y estructura del juego original

- Se inspeccionó el SWF de forma estática; no se ejecutaron el SWF ni el EXE original.
- Se extrajeron y analizaron manifiestos de sprites, MovieClips, fondos y efectos de sonido.
- La extracción identificó 573 PNG, 267 hojas BmdInfo, 289 fondos, 189 manifiestos MovieClip y 12 efectos de sonido.
- Se confirmaron las tres campañas:
  - **Super Mario Bros.**: 33 niveles y 62 áreas.
  - **The Lost Levels**: 52 niveles y 110 áreas.
  - **Super Mario Bros. Special**: 32 niveles y 74 áreas.
- Se confirmó el registro de diez personajes jugables: Bass, Bill, Link, Luigi, Mario, Mega Man, Ryu, Samus, Simon y Sophia.

### Verificación del proyecto

- La extracción de recursos superó la comprobación `python3 scripts/extract_smbc_assets.py --check`.
- La suite automatizada registró 27 pruebas satisfactorias.
- Los chequeos de TypeScript/lint y la compilación de producción finalizaron correctamente.
- Se inició el servidor de desarrollo y se comprobó que el proyecto podía ejecutarse en el entorno local.

### Diagnóstico de problemas visuales y de cámara

- **Logo del título:** se identificó que el MovieClip `TitleBmp` utiliza el CID 127, pero solo un recorte UV de la hoja: `[247, 7, 204, 125]`. Mostrar la hoja completa explica que aparezca una imagen incorrecta. La corrección aún no está implementada.
- **Cámara:** la implementación actual interpola la cámara hacia una posición basada en el jugador. El código AS3 original desplaza el nivel mediante umbrales dinámicos de scroll, límites y condiciones especiales. Por tanto, la interpolación actual no reproduce fielmente el comportamiento original.
- **Anclaje vertical:** los datos examinados muestran que las entidades usan una coordenada inferior/de pies para el suelo, mientras que los manifiestos MovieClip aportan offsets negativos de dibujo. No hay evidencia suficiente para justificar un desplazamiento global de un tile; primero debe aislarse la discrepancia entre coordenadas de simulación, hitboxes y dibujo.
- **Lost Levels / Hard / Samus:** se informó de un bloqueo que impidió progresar. Aún falta identificar nivel, área y obstáculo exactos para reproducirlo y determinar la causa.

## Problemas pendientes

1. Corregir la selección y el recorte del gráfico del título usando el frame real de `TitleBmp`.
2. Portar el comportamiento de scroll de `Level.scrollScreen()`, incluidos umbrales, límites y casos especiales, en lugar de ajustar únicamente la suavidad de la cámara.
3. Determinar por qué personajes y enemigos parecen quedar un tile por encima del suelo, comparando anclajes, hitboxes, coordenadas de spawn, colisiones y offsets de renderizado.
4. Reproducir y corregir el bloqueo reportado en The Lost Levels, dificultad Hard, con Samus.
5. Auditar diferencias específicas entre SMB, The Lost Levels y SMB Special para asegurar que las tres campañas se comporten correctamente.

## Próximos pasos

1. Completar la inspección del final de `drawPlayer()` y de `drawClipFrame()`, incluyendo el tratamiento de subclips y el retorno de dibujo.
2. Seguir el recorrido de las coordenadas desde los datos XML y el spawn hasta la física y el renderizado para identificar el origen exacto del desfase vertical.
3. Implementar la reproducción de `TitleBmp` con el recorte UV correcto.
4. Diseñar y probar una implementación de cámara basada en los umbrales y estados del código AS3.
5. Obtener los datos precisos del nivel/área del bloqueo de Samus y añadir un caso de regresión.
6. Ejecutar pruebas, lint y build después de cada corrección lógica.

## Estado de cambios

Este informe documenta hallazgos y planes. A la fecha del informe no se confirma ningún cambio de código ni commit de corrección derivado de esta investigación en `gpt/web-port`.
