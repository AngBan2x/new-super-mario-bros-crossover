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

## Sophia: evaluación de suelo y techo

- Se completó `evaluateSophiaHorizontalSurfaceClimb()` sobre los probes de suelo/techo.
- Se conserva la diferencia de soporte entre suelo y techo, el snap de 24 px en techo, los falsos rectángulos de hueco, las comprobaciones de contacto actual/diagonal, los espacios de esquina y la búsqueda invertida.
- La evaluación distingue la dirección de transición normal de la invertida y exige los botones exclusivos correspondientes; la rama de plataforma se evalúa antes que la grilla.
- Se añadieron pruebas para el snap de techo, el requisito de entrada de suelo y los giros/snap en bordes de plataformas.
- El evaluador permanece puro y no se conecta aún a la física compartida.

## Verificación actualizada

- Commit de esta etapa: `cbc333cb497e4d01985cf2e397fe90bc650e9dcd`.
- CI #196: **117 pruebas aprobadas**, TypeScript y build completados correctamente.
- La primera ejecución del evaluador horizontal pasó las pruebas pero detectó un tipo de unión demasiado amplio en el destino de plataforma; se estrechó el discriminante y la ejecución final quedó verde.

## Próximo paso

Portar los callbacks de contacto y pérdida de soporte (`groundOnSide`, `groundAbove`, `groundBelow`) y conectarlos con la resolución de colisiones sin modificar el comportamiento de los demás personajes. Después integrar el ciclo de transición y la adhesión con temporizador, hitbox orientado y cámara.
