# Reglas de desarrollo — `gpt/web-port`

Estas reglas son obligatorias para cualquier cambio, revisión o tarea de mantenimiento de esta rama. Su objetivo es priorizar la fidelidad verificable al juego original, la estabilidad y la trazabilidad por encima de la velocidad de añadir funcionalidades.

## 1. Fuente de verdad: el juego original

1. Tratar el juego original **Super Mario Bros. Crossover v3.1.21** y su implementación ActionScript 3 como referencia de comportamiento.
2. Antes de cambiar una mecánica, localizar y leer las clases AS3, clips, XML y datos originales relacionados. No deducir reglas por intuición ni copiar el comportamiento de otro personaje sin evidencia.
3. Documentar la clase/método/clip original que sustenta una decisión no obvia. Si la evidencia es incompleta, marcar la interpretación como hipótesis y diseñar una prueba.
4. No alterar las fuentes de referencia originales bajo `src/com/`, ni los datos/archivos originales de referencia, salvo que una tarea lo autorice explícitamente y documente por qué.
5. No sustituir una diferencia observada por una aproximación "parecida" sin registrar la desviación y obtener aceptación explícita.

## 2. Fidelidad antes que expansión

1. Priorizar corregir discrepancias de paridad conocidas antes de añadir personajes, armas, efectos, opciones o sistemas nuevos.
2. No declarar una mecánica terminada solo porque compile o pase un test unitario.
3. No declarar paridad 1:1 global ni por personaje hasta completar la matriz aplicable de pruebas automatizadas y comparación visual/audiovisual manual contra el original.
4. Mantener separados los comportamientos que en el original tienen reglas distintas (por ejemplo, tipos de proyectil, pickups, upgrades, estados de movimiento y modos de juego). No colapsarlos en una abstracción común si cambia su semántica.

## 3. Cambios pequeños y guiados por evidencia

1. Hacer el cambio mínimo que corrija la causa raíz; evitar refactors amplios mezclados con correcciones de gameplay.
2. No introducir dependencias, capas de abstracción, configuraciones o flexibilidad especulativa sin una necesidad concreta demostrada.
3. Mantener las reglas originales de coordenadas, hitboxes, velocidades, temporizadores, orden de actualización, prioridades de colisión y transiciones de estado.
4. No corregir un síntoma de renderizado alterando la simulación, ni corregir la simulación con un parche visual, salvo que el original lo haga así.
5. Al modificar un sistema compartido, comprobar explícitamente los personajes y estados que puedan verse afectados.

## 4. Pruebas y aceptación

1. Añadir una prueba de regresión para cada bug reproducible y cada regla de lógica que pueda comprobarse de forma determinista.
2. Cubrir límites, estados adyacentes, cambios de orientación, colisiones y transiciones; evitar tests que solo repitan la implementación sin comprobar el resultado esperado del original.
3. Para cambios de renderizado, clips, máscaras, hitboxes, timing o audio, exigir además inspección visual/audiovisual en navegador cuando el resultado no pueda validarse de forma fiable con tests.
4. Ejecutar antes de integrar:
   - `bun run test`
   - `bun run lint`
   - `bun run build`
   - `bun run test:e2e` (Playwright; instalar Chromium una vez con `bunx playwright install chromium`).
5. Ejecutar `bun run extract:check` cuando el cambio afecte al extractor, manifiestos o disponibilidad/estructura de assets.
6. La CI debe pasar en el commit exacto que se pretende integrar. Debe ejecutar tests unitarios, type-check, build y Playwright; comprobar el SHA de la ejecución y no reutilizar el resultado verde de un commit anterior.
7. La suite Playwright actual cubre el arranque, inicio de una partida y activación del juego desde la pantalla previa al nivel mediante Enter. Es una comprobación de rutas de interfaz, no una prueba de paridad de físicas, combate o audio.
8. Si un comando no se ejecutó, el entorno no estaba disponible o un resultado no puede consultarse, declararlo explícitamente. Nunca inventar resultados ni presentar un plan como una ejecución realizada.

## 5. Protocolo de validación manual

1. Reproducir el caso en el original y en el port con la misma configuración, personaje, nivel, estado, controles y condiciones iniciales.
2. Registrar pasos exactos, resultado esperado, resultado observado, commit probado y evidencia (captura, vídeo o notas temporizadas).
3. Comparar geometría y timing: posición, escala, hitbox, orientación, velocidad, duración de frames, orden de eventos y colisiones.
4. Para audio, comparar evento, recurso, volumen relativo, secuencia y sincronización.
5. Probar tanto el camino normal de campaña como herramientas QA; los atajos QA aceleran las pruebas, pero no sustituyen validar la obtención normal de objetos cuando esta sea parte del comportamiento.
6. No cerrar una discrepancia con "se ve bien" sin indicar qué escenario y qué referencia se compararon.

## 6. Git, commits y revisión

1. Mantener cada commit enfocado en una sola corrección o unidad coherente; separar refactor, documentación y cambio funcional cuando sea posible.
2. No integrar cambios con tests, type-check o build fallidos.
3. Revisar el diff para detectar archivos generados, recursos propietarios, secretos, logs y cambios accidentales.
4. Actualizar la documentación de hallazgos, arquitectura o paridad en el mismo cambio que altera una regla relevante.
5. No reescribir historia compartida ni forzar actualizaciones de rama salvo autorización explícita.
6. No afirmar que se modificó, probó, publicó o integró algo sin haber completado y verificado esa acción.

## 7. Assets, licencias y secretos

1. No versionar sprites, fondos, audio, SWF, EXE, ZIP ni otros assets propietarios extraídos del juego.
2. Mantener los assets extraídos en las rutas locales ignoradas por Git y documentar cómo reproducir la extracción desde una copia legítima.
3. No subir credenciales, tokens, archivos de configuración locales ni datos personales.
4. No alterar la procedencia, licencia o atribución del código y recursos originales.

## 8. Documentación y comunicación

1. Registrar cada hallazgo como **observado**, **inferido** o **pendiente de confirmar**.
2. Los resultados de CI deben incluir enlace/run ID y SHA exacto; los resultados locales deben indicar comando y entorno.
3. Distinguir siempre tests, type-check, build, validación de assets y prueba manual. Ninguno implica automáticamente los demás.
4. Mantener una lista explícita de pendientes y criterios de cierre; no borrar un pendiente hasta que exista evidencia de aceptación.
5. Las revisiones deben terminar con el siguiente trabajo prioritario, elegido por riesgo/paridad y no por facilidad de implementación.

## 9. Criterio general de terminado

Una tarea está terminada únicamente cuando:
- la causa raíz está respaldada por la referencia original;
- la implementación conserva la semántica del original;
- existe regresión automatizada cuando es viable;
- los comandos de verificación aplicables pasan en el SHA actual;
- la validación manual requerida está registrada;
- la documentación y los pendientes reflejan el estado real.

Un CI verde es condición necesaria para integrar cambios de código, pero nunca es prueba suficiente de fidelidad 1:1.
