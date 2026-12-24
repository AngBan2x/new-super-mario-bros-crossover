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

Cuando E2E falla, CI publica `playwright-test-results` (trazas, capturas y contexto de Playwright) durante siete días. Estas pruebas validan flujos de interfaz y persistencia concretos; no sustituyen la comparación de juego completa contra Flash. La suite unitaria cubre muerte/reselección y agotamiento del roster de Survival. El navegador también intenta verificar el relevo tras una muerte real; mientras ese recorrido no sea estable, sus trazas y capturas se conservan como artefacto de CI para diagnosticar el punto exacto de fallo.

La carga de campañas usa los XML versionados en assets/documents/ mediante URLs de assets de Vite. El E2E de muerte espera la respuesta correcta de levelDataSmb.xml; ver [auditoría de carga XML](./campaign-xml-runtime-loading-2026-12-24.md).

## Próxima cobertura

Añadir journeys para muerte y cambio a otro superviviente, reanimación en una puerta permitida y agotamiento del roster. Cada escenario debe establecer estado y resultado observable, evitando depender de temporizadores arbitrarios.
