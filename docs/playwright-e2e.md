# Playwright E2E

## Ejecución local

- Instalar dependencias: `bun install`
- Instalar Chromium si no está disponible: `bunx playwright install chromium`
- Ejecutar E2E: `bun run test:e2e`
- Ejecutar con interfaz visible: `bun run test:e2e -- --headed`

La configuración `playwright.config.ts` levanta Vite en `127.0.0.1:3000` y reutiliza un servidor local existente fuera de CI. Las pruebas están en `e2e/`.

## Cobertura actual

`e2e/smoke.spec.ts` comprueba que la aplicación arranca, presenta el título esperado, monta contenido dentro de `#root` y no emite errores JavaScript durante el arranque.

Validación local en Windows: Chromium / Playwright, 1 prueba aprobada (10.8 s), 12-12-2026. Esta prueba es solo un smoke test de arranque; no acredita todavía el flujo de juego ni la paridad funcional.

## Próxima cobertura

Añadir escenarios de menú, selección de personaje, entrada a nivel, controles, pausa y mecánicas de personajes. Cada escenario debe establecer estado y resultado observable, evitando depender de temporizadores arbitrarios.
