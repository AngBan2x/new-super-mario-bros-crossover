# Sophia: paridad de adhesión inmediata a plataformas (2026-12-06)

## Hallazgo

La traducción anterior de `activateAttachToWall()` aplicaba una inversión de `sophiaScaleX` condicionada a que el destino no usara `reverseScaleX` y a que el contacto fuera lateral de plataforma. Esa condición no coincide con el ActionScript original.

En `src/com/smbc/characters/Sophia.as`, `activateAttachToWall()` ejecuta, en este orden:

1. `wallTransStart(g, side, true)`.
2. `attachToWall()`.
3. Resuelve la posición y conserva/restaura la velocidad tangencial según si el contacto es una `Platform`.
4. Ejecuta `scaleX = -scaleX` y `sophiaScaleX = -sophiaScaleX`.
5. Ejecuta `checkWallsForClimb(true, true)` y `setSophiaDirBtns()`.

`attachToWall()` primero asigna `revScaleX = wallTransEndRevScaleX`, luego copia el `scaleX` visual a `sophiaScaleX` y lo invierte si `revScaleX` está activo. Por tanto, la escala lógica final debe reconstruirse como:

`-(current.sophiaScaleX * currentReverseSign) * targetReverseSign`

con los signos de reversa representados por `-1` cuando están activos y `1` cuando no.

## Corrección

- `attachSophiaToSurfaceImmediately()` ahora reconstruye la escala visual actual desde `sophiaScaleX` y `sophiaReverseScaleX`, aplica el `reverseScaleX` del destino como lo hace `attachToWall()` y reproduce la inversión final de `activateAttachToWall()`.
- La adhesión inmediata lateral coloca el registro en `ground.right` para `left-wall` y `ground.left` para `right-wall`. El margen de 8px pertenece a la ruta temporizada `wallTransEnd()` sobre plataformas verticales, no a la ruta inmediata `activateAttachToWall()`.
- Se ampliaron las pruebas para ambas direcciones, ambos signos de escala y los dos tipos de reversa; se actualizaron las expectativas de posición que antes codificaban el desplazamiento adicional de 8px.

## Validación

- `npm test -- --run`: 401 pruebas aprobadas en 9 archivos.
- `npm run lint`: aprobado (`tsc --noEmit`).
- `npm run build`: aprobado; permanece el aviso preexistente de bundle principal de aproximadamente 507 kB minificados.
- `git diff --check`: aprobado.

## Alcance y limitaciones

Esta corrección está respaldada por la secuencia del ActionScript original y pruebas unitarias. No se considera todavía una validación visual end-to-end del recorrido exacto descrito (salto desde una pared hacia una plataforma StepFall, caída hasta el suelo y continuación del movimiento). Esa reproducción real sigue siendo necesaria antes de declarar cerrada la incidencia visual. La corrección previa de liberación del soporte al contactar suelo sigue siendo una pieza separada y ya está en `c58098f`.
