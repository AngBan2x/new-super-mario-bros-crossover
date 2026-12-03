# Informe de progreso — 3 de diciembre de 2026

## Sophia: geometría y probes de superficie

- Se conservan las hitboxes orientadas extraídas del manifiesto SWF y las transformaciones exactas de suelo, pared izquierda, techo y pared derecha.
- Los planes de probes mantienen X exacta donde el diccionario AS3 consulta claves exactas y alinean Y solo donde el original usa `getNearestGrid()`.
- Se separan tiles visibles y plataformas off-grid; los tiles ocultos sin revelar, rotos, fluidos y fuera de límites no se aceptan como soporte de grilla.

## Evaluación de escalada vertical

- `evaluateSophiaVerticalWallClimb()` reproduce el orden de contacto actual/diagonal, soporte normal, falso soporte por hueco, espacio de esquina y búsqueda invertida de 8 px.
- Incluye huecos de una y dos baldosas, back-check, botones locales exclusivos, `disallowWallTrans` y umbrales normal/invertido de 20/30 px.
- Los resultados son declarativos: transición solicitada, corrección Y, detención vertical, falso rectángulo y ruta tomada.

## Evaluación de suelo y techo

- `evaluateSophiaHorizontalSurfaceClimb()` distingue soporte normal de suelo/techo, falso soporte, contacto actual/diagonal del techo, espacio de esquina y búsqueda invertida.
- Conserva el snap de 24 px en techo, umbrales de distancia y las diferencias entre transiciones normales e invertidas.
- La rama de plataforma se evalúa antes de los probes de grilla; mantiene el giro desde suelo con abajo y el snap/giro desde techo en el borde.

## Callbacks de contacto

- `evaluateSophiaGroundContact()` traduce las decisiones principales de `groundOnSide()`, `groundAbove()` y `groundBelow()`.
- En paredes laterales comprueba el tile exterior antes de adherirse a la cara opuesta y respeta la mejora de escalada.
- La adhesión al techo exige las condiciones de velocidad, orientación, entrada, hover y mejoras; se distingue del golpe normal contra el techo y su desplazamiento al saltar.
- En paredes laterales aplica el snap tangencial correcto; desde el techo permite desprenderse. El soporte de plataforma solo se limpia al ser reemplazado por una baldosa, no por otra plataforma.
- Los tres evaluadores son puros: no mutan el jugador, no alteran el orden de colisión ni inician temporizadores.

## Alcance y pendientes

- **La escalada de Sophia todavía no está conectada al runtime.** No se debe considerar funcional en partida.
- Falta integrar estas decisiones en el orden real de `HitTester.calcAxis()`, manteniendo intactos los caminos de los demás personajes.
- Faltan la adhesión/desprendimiento efectivos, soporte lateral/inferior de plataformas, transición visual temporizada de 8/9 frames, cámara, daño y proyectiles con hitbox orientado.
- Se mantiene el gating original: `UPG_wallClimb` para paredes y, además, `UPG_ceilingClimb` para techo.

## Verificación

- Commit de código: `6b76bf5199450768c64db0e69e990f8dbbcabc7d`.
- GitHub Actions CI #206: **122 pruebas aprobadas**, TypeScript y build completados correctamente.
- Las pruebas cubren probes, evaluación vertical/horizontal, plataformas y decisiones de callbacks de contacto.
