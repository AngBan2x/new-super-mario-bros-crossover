# Sophia: soporte de plataformas y pickups de depuración (2026-12-06)

## Contexto

Las pruebas manuales del usuario confirmaron que los dos arreglos previos no resolvieron los síntomas. Se abrió una sesión de Chromium/Playwright en el Codespace para inspeccionar el estado real del juego, tomar capturas y grabar vídeo. Las primeras comprobaciones del pickup en suelo confirmaron que los atajos de depuración incrementan la munición (misiles normales +6 y guiados +2). Esto no reproduce el caso fallido sobre paredes; por ello se añadieron pruebas dirigidas a la hitbox orientada de Sophia y no se considera validación visual.

## Hallazgo: soporte obsoleto al tocar suelo

En `Sophia.as`, `groundBelow()` limpia `onPlatform` y los datos de la plataforma cuando el contacto vertical corresponde a suelo sólido, y retorna tras ajustar el chasis. El siguiente ciclo de `checkState()` vuelve a evaluar el soporte de pared. En el port, la rama de contacto vertical de Sophia podía ajustar `y` contra el suelo sin limpiar el soporte de una plataforma móvil; al final del mismo paso se reevaluaba inmediatamente el movimiento de superficie. Esto deja mezclados dos soportes durante la transición plataforma-suelo.

Se modificó `updatePlayerPhysics()` para limpiar `onPlatform`, `standingPlatformId`, `standingPlatformX` y `standingPlatformY` al resolver suelo sólido desde la rama de pared vertical. Se difiere la reevaluación de movimiento de superficie hasta el siguiente paso, conservando el orden de fases del original.

## Hallazgo: pickup de depuración

La colocación previa utilizaba el centro de la hitbox como referencia vertical, pero situaba el pickup a un lado de la hitbox con un margen completo. Esa geometría no garantiza solapamiento con el HRect rotado y puede dejar el objeto fuera de alcance según el sentido de facing. Ahora el spawn usa el centro real del AABB orientado y solapa la hitbox horizontalmente 6 px, manteniendo la recolección normal mediante `collectPickups()`.

## Pruebas añadidas

- `physicsCollision.test.ts`: el contacto de Sophia adherida a una pared con suelo sólido bajo una plataforma libera el soporte de plataforma; el siguiente paso puede volver a usar el movimiento de pared sin soporte obsoleto.
- `sophiaDrops.test.ts`: los pickups de depuración de munición normal y guiada se solapan y se recogen usando la geometría de pared derecha con `scaleX=1` y `reverseScaleX=true`.

## Validación

- `npm test -- --run`: 397 pruebas, 9 archivos aprobados.
- `npm run lint`: aprobado.
- `npm run build`: aprobado; permanece la advertencia de chunk principal >500 kB (507.43 kB minificado).
- `git diff --check`: aprobado.

## Pendiente de validación visual

No se declara resuelto el síntoma visual de orientación al aterrizar en el lateral de la plataforma. Los escenarios sintéticos de Playwright inspeccionaron estados internos y la secuencia de soporte, pero todavía no constituyen una reproducción fiel del recorrido manual del usuario. Se debe mantener separado el arreglo de soporte (respaldado por la comparación con `groundBelow()`) de cualquier ajuste de escala/orientación que requiera una captura reproducible del estado exacto.
