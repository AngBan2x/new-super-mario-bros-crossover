# Sophia: colisión lateral de plataformas y munición de QA (2026-12-06)

## Causa confirmada: salto de pared hacia el lateral de una plataforma

El ActionScript original implementa `Sophia.groundOnSide()` en `src/com/smbc/characters/Sophia.as`. Cuando Sophia está en una orientación vertical y toca el lateral de un objeto `Ground`:

- solo intenta adherirse si no está en suelo, no mantiene el hover enganchado y se cumplen las reglas de agua/salto;
- para una `Platform`, comprueba que la celda adyacente al otro lado esté vacía;
- llama a `activateAttachToWall(g, side)`;
- `activateAttachToWall()` ejecuta `wallTransStart(g, side, true)`, cambia la orientación, resuelve la posición, invierte las escalas y termina con `landOnGround()`;
- si `g` es `Platform`, la registra como plataforma adherida; `Platform.setCharOnPlat()` activa el comportamiento propio de StepFall, StepConstantRight o Pully.

La ruta X del port solo comprobaba bloques del mapa. No comprobaba el cruce de la hitbox rotada contra las caras laterales de `state.platforms`. Por eso los tests previos que llamaban directamente a `attachSophiaToSurfaceImmediately()` no cubrían el contacto real que sucede durante el salto.

## Corrección de la colisión

- Se añade detección de cruce lateral barrida usando la hitbox HRect de Sophia antes y después del desplazamiento horizontal.
- Se comprueba solapamiento vertical y que el vecino exterior de la plataforma no contenga un bloque visible, como en `groundOnSide()`.
- Se llama a la misma ruta de adhesión inmediata para ambas direcciones, conserva la posición tangencial, registra el soporte y limpia el objetivo del salto.
- Se replica el efecto de `Platform.setCharOnPlat()` para StepFall, StepConstantRight y Pully.
- La prueba de integración de física cubre el contacto desde ambas paredes y verifica que el movimiento tangencial vuelve a funcionar mientras la StepFall se mueve.

## Causa y corrección: debug pickups de munición

El pickup de QA se desplazaba lateralmente usando `player.facing`. En una orientación rotada, `facing` representa la escala local del vehículo, no necesariamente la normal de la pared. El pickup podía quedar fuera del HRect real.

Ahora se genera centrado dentro de la hitbox orientada de Sophia. La prueba recorre suelo, pared izquierda, pared derecha y techo; en cada caso recoge ambos tipos de munición y comprueba que las reservas aumentan (+6 misiles, +2 homing) y que los pickups desaparecen.

## Validación

- `npm test -- --run`: 404 pruebas aprobadas en 9 archivos.
- `npm run lint`: aprobado (`tsc --noEmit`).
- `npm run build`: aprobado; bundle principal 508.38 kB minificados, con aviso de Vite por superar 500 kB.
- `git diff --check`: aprobado.

Las pruebas ejercitan la integración de `updatePlayerPhysics()` y `collectPickups()`, no una grabación del recorrido completo de la campaña. La reproducción visual dentro del juego sigue siendo una comprobación final distinta y no se declara verificada aquí.
