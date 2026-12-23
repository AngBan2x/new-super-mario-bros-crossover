# Playwright E2E

## Ejecución local

- Instalar dependencias: `bun install`
- Instalar Chromium si no está disponible: `bunx playwright install chromium`
- Ejecutar E2E: `bun run test:e2e`
- Ejecutar con interfaz visible: `bun run test:e2e -- --headed`

La configuración `playwright.config.ts` levanta Vite en `127.0.0.1:3000` y reutiliza un servidor local existente fuera de CI. Las pruebas están en `e2e/`.

## Cobertura actual

- `e2e/smoke.spec.ts`: arranque, título, montaje de `#root` y errores JavaScript.
- `e2e/survival.spec.ts`: inicio de Survival, selección inicial de héroe, persistencia del roster y coste de una vida; también verifica que Infinite Lives conserva las vidas durante la selección de reanimación.
- `e2e/settings.spec.ts`: preferencias de armas Classic y Attack Strength, incluidos sus valores persistidos tras recargar.

Estas pruebas validan flujos de interfaz y persistencia concretos; no sustituyen la comparación de juego completa contra Flash. La suite unitaria cubre muerte/reselección y agotamiento del roster de Survival, pero el recorrido real de muerte y cambio de personaje todavía no está automatizado en navegador.

## Próxima cobertura

Añadir journeys para muerte y cambio a otro superviviente, reanimación en una puerta permitida y agotamiento del roster. Cada escenario debe establecer estado y resultado observable, evitando depender de temporizadores arbitrarios.
