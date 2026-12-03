# Informe de progreso — 3 de diciembre de 2026

## Geometría y probes de Sophia

- Se conservaron las hitboxes orientadas extraídas del manifiesto SWF y las transformaciones originales de suelo, pared izquierda, techo y pared derecha.
- Los probes mantienen X exacta donde el diccionario AS3 consulta claves exactas y alinean Y solo donde el original usa `getNearestGrid()`.
- Los tiles ocultos sin revelar, rotos, fluidos y fuera de límites no se consideran soporte de grilla. Las plataformas móviles permanecen separadas como soportes off-grid.

## Evaluación de escalada vertical

- `evaluateSophiaVerticalWallClimb()` reproduce el orden de contacto actual/diagonal, soporte normal, falso soporte por hueco, espacio de esquina y búsqueda invertida de 8 px.
- Incluye huecos de una y dos baldosas, back-check, botones locales exclusivos, `disallowWallTrans` y umbrales normal/invertido de 20/30 px.
- Conserva la evaluación invertida posterior a la corrección normal, de modo que un segundo probe puede prevalecer según el orden original.

## Evaluación de suelo y techo

- `evaluateSophiaHorizontalSurfaceClimb()` distingue soporte normal, falso soporte, contacto actual/diagonal del techo, espacio de esquina y búsqueda invertida.
- Conserva el snap de 24 px en techo, los umbrales de distancia y las diferencias entre transiciones normales e invertidas.
- La rama de plataforma se evalúa antes que la grilla; desde suelo, abajo en el borde solicita el giro y desde techo el botón hacia el borde solicita el giro o aplica el snap de 8 px.
- La búsqueda invertida se ejecuta después del snap normal cuando el original detiene la velocidad tangencial.

## Decisiones de callbacks de contacto

- `evaluateSophiaGroundContact()` traduce las decisiones principales de `groundOnSide()`, `groundAbove()` y `groundBelow()`.
- La adhesión a una pared opuesta comprueba el tile exterior y exige `UPG_wallClimb`.
- La adhesión al techo conserva las condiciones de velocidad, orientación, entrada, hover y mejoras. Se distingue del golpe normal contra el techo y su desplazamiento de rebote.
- Los contactos desde abajo permiten desprenderse del techo y aplican el snap tangencial de las paredes. El soporte de plataforma solo se limpia cuando una baldosa lo reemplaza.

## Renderizado orientado

- Se añadió `getSophiaRenderTransform()` y el renderer aplica los ángulos originales 0°, +90°, 180° y −90° junto con `sophiaScaleX` y `revScaleX` independientes.
- La geometría de colisión y la transformación visual comparten la orientación, pero permanecen como cálculos separados.

## Alcance y pendientes

- **La escalada todavía no está conectada al runtime.** Las funciones nuevas son evaluadores puros; la física normal aún no inicia adhesiones ni transiciones.
- Falta enlazar los resultados con el orden real de `HitTester.calcAxis()`, implementar el estado temporal de transición de 8/9 frames y sus posiciones/velocidades finales, y conservar la cámara durante la animación.
- Falta soporte lateral/inferior de plataformas y aplicar la hitbox orientada a daño/proyectiles. No se ha modificado la ruta de colisión de los demás personajes.
- Las transiciones siguen condicionadas por `UPG_wallClimb`; el techo requiere además `UPG_ceilingClimb`.

## Verificación

- Commit de código: `13421ff692bc8164b1e8e74cbbe3d33a3df119c2`.
- GitHub Actions CI #210: **123 pruebas aprobadas**, TypeScript y build completados correctamente.
