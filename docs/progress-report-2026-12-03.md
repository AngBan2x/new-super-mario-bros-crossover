# Informe de progreso — 3 de diciembre de 2026

## Sophia: evaluación de escalada vertical

- Se completó una primera capa de decisión para la rama vertical de `Sophia.checkWallsForClimb()`, encima del plan de probes existente.
- `evaluateSophiaVerticalWallClimb()` conserva el orden de consultas del original: contacto actual y diagonal, soporte normal, falso soporte por hueco, espacio de esquina y búsqueda invertida de 8 px.
- La evaluación contempla huecos de una y dos baldosas, back-check, dirección local exclusiva, `disallowWallTrans` y los umbrales de distancia normal (>20 px) e invertida (<30 px).
- La salida es declarativa: transición solicitada, corrección de posición, detención vertical, falso rectángulo y rama tomada. No modifica entidades ni inicia temporizadores; la integración de mutaciones queda separada.
- Se añadieron pruebas para soporte directo, ausencia de soporte por mera adyacencia, transición normal, entrada simultánea, bloqueo de transición, falso soporte y límite de distancia invertida.

## Alcance y límites

- La evaluación vertical todavía **no está conectada al runtime**. No se debe presentar la escalada de Sophia como funcional en partida.
- Las plataformas móviles continúan necesitando una ruta específica de soporte/colisión lateral y transferencia de velocidad.
- Faltan la evaluación completa de suelo/techo, callbacks de adhesión y desprendimiento, ciclo de transición visual de 8/9 frames y su integración con cámara, daño y proyectiles.
- Se mantiene el gating original: `UPG_wallClimb` para transiciones de pared y, adicionalmente, `UPG_ceilingClimb` para techo.
- No se ha activado ninguna ruta experimental en la física compartida de los demás personajes.

## Verificación

- Commit funcional: `037b5b9cd3f1b4861f9543dccfeab06e60ecb10c`.
- GitHub Actions, ejecución CI #193: pruebas, TypeScript y build completados correctamente.
- Los fallos de CI de los commits intermedios correspondieron a fixtures de prueba y una corrección de alcance del probe; se corrigieron antes del commit verificado.
- El árbol de trabajo remoto quedó en `037b5b9` al cerrar esta etapa de evaluación.

## Próximo paso

Completar la evaluación de la rama horizontal (suelo/techo) con la misma separación entre probes y decisiones. Después se podrán portar los callbacks de contacto y, con las cuatro orientaciones cubiertas, integrar de forma controlada el estado de transición y la adhesión en el runtime.
