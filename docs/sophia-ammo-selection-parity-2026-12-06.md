# Sophia — selección de misil y lectura de munición

Fecha: 2026-12-06

## Hallazgo

El original `src/com/smbc/characters/Sophia.as` procesa tanto `UPG_missile` / `UPG_homingMissile` como `REG_missileAmmo` / `REG_homingMissileAmmo` llamando a `updSubWeapon()`. Ese método selecciona automáticamente el único misil desbloqueado; cuando ambos están desbloqueados conserva el misil que ya estaba seleccionado (y usa el estándar como fallback si no hay selección válida).

El port estaba asignando incondicionalmente `p.subWeapon = weapon` al recoger cada mejora o recarga. Así, recoger munición del otro tipo cambiaba el recurso que el HUD mostraba, aunque la reserva correspondiente sí aumentara. La lectura del contador podía parecer un contador que no incrementaba porque saltaba a la reserva separada del otro misil.

## Corrección

- Añadido `updateSophiaSubWeapon()` como equivalente de `Sophia.updSubWeapon()`.
- Centralizada la lectura de munición visible en `getSophiaSelectedAmmo()`, compartida por el HUD del canvas y la sincronización del HUD React, para evitar que ambos muestren reservas distintas.
- Los pickups de mejora y de munición desbloquean el tipo correspondiente, pero ya no fuerzan un cambio de selección si ambos tipos están disponibles.
- La munición sigue acumulándose en reservas independientes: estándar (+6, máximo 60) y teledirigido (+2, máximo 20).
- El HUD consulta explícitamente la reserva del arma seleccionada mediante `getSophiaSelectedAmmo()`; recoger munición del arma no seleccionada aumenta su reserva sin alterar el contador visible hasta cambiar de arma.

## Regresión cubierta

- Recoger ambos tipos aumenta ambas reservas independientemente y conserva el misil seleccionado.
- Cambiar manualmente al otro misil y recoger munición del primero no cambia la selección.
- Desbloquear el segundo misil no desplaza la selección del primero.
- El HUD sigue la reserva del misil seleccionado y no la del último pickup recogido.
- Prueba adicional recorre el spawn de munición desde un bloque, su emergencia y la recogida.

## Referencia original

- `src/com/smbc/characters/Sophia.as`, `hitPickup()` y `updSubWeapon()`.
- `src/com/smbc/characters/Character.as`, `increaseAmmoByValue()` y `setAmmo()`.
- Port web: `src/engine/combat.ts` (`updateSophiaSubWeapon`) y `src/engine/sophia.ts` (`getSophiaSelectedAmmo`).

## Validación

- `npm test -- --run`: 410 pruebas aprobadas en 9 archivos.
- `npm run lint`: aprobado (`tsc --noEmit`).
- `npm run build`: aprobado; bundle JS 508.52 kB minificado (aviso de Vite por superar 500 kB).
- `git diff --check`: aprobado.
- Prueba end-to-end con Chromium/Playwright sobre la ruta real de menús y partida, usando `#debug-pickups`: Sophia comenzó con 9 misiles y 3 teledirigidos; `[` dejó 15/3 y seleccionó estándar; `]` dejó 15/5 sin cambiar la selección estándar; al mantener Select (`Tab`, configuración predeterminada) cambió a teledirigido y el HUD mostró `HOM:5`.

## Comportamiento esperado en juego

- `UPG_missile` y `UPG_homingMissile` desbloquean las armas; por sí solos no recargan munición en el original.
- `REG_missileAmmo` añade 6 misiles estándar; `REG_homingMissileAmmo` añade 2 teledirigidos.
- El HUD muestra solo la reserva del misil seleccionado. Select (`Tab` por defecto, configurable en Options > Controls) alterna entre ambos cuando los dos están desbloqueados. Por ello, recoger munición del misil no seleccionado aumenta su reserva, pero no cambia la cifra visible hasta seleccionarlo.

La prueba de navegador cubrió el flujo de teclado de depuración y la selección del arma; no sustituye una validación manual con el teclado físico del usuario.

## Robustez de las teclas de depuración (investigación posterior)

- Reproducción local con Chromium, partida real de Sophia y URL `#debug-pickups`: `[` aumentó la reserva estándar de 9 a 15 y `]` la reserva teledirigida de 3 a 5. El arma estándar quedó seleccionada, por lo que la cifra visible del HUD corresponde a esa reserva.
- La implementación anterior resolvía las teclas solo mediante `KeyboardEvent.code` (posición física). Se añadió `resolveDebugSophiaPickupKind(code, key)`: conserva los atajos físicos existentes y prioriza los caracteres producidos `[` / `]` para los dos pickups de munición. Esto cubre distribuciones de teclado donde el carácter se produce desde una posición física distinta.
- Prueba de navegador adicional: se despacharon eventos equivalentes a `key='[' / code='Digit8'` y `key=']' / code='Quote'`; ambas reservas aumentaron correctamente (9→15 y 3→5).
- Pruebas: `sophiaDrops.test.ts` (17/17) y suite completa (411/411); `npm run lint`, `npm run build` y `git diff --check` aprobados. El build mantiene el aviso de Vite por bundle JS superior a 500 kB.
- Límite de validación: no se ha podido reproducir la distribución física del teclado del usuario. Esta corrección hace la resolución independiente de esa diferencia, pero la confirmación final en su navegador queda pendiente.


### Corrección de distribución española

La validación anterior cubría `[` y `]`, pero no correspondía a las teclas físicas/caracteres usados en un teclado español. El usuario confirmó que sus atajos producen `'` y `¡`. `resolveDebugSophiaPickupKind` ahora reconoce explícitamente esos caracteres: `'` invoca munición normal y `¡` munición teledirigida, manteniendo compatibilidad con `[` y `]`. Se añaden pruebas para ambas variantes. La comprobación de eventos reales en Chromium con teclado físico español queda pendiente; los tests verifican la resolución exacta de `e.key`.
