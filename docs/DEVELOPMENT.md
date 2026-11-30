# Reglas de desarrollo

## 1. La documentacion se mantiene al dia (regla del proyecto)
Cada cambio que altere comportamiento, formato de datos, controles, herramientas, decisiones o el estado de una fase **actualiza la documentacion en el mismo commit**. Asi nadie (persona o IA) tiene que suponer como funciona algo.

Que documento tocar:
| Cambio | Documento |
|---|---|
| Decision de arquitectura, stack, pipeline de assets, estado de fases | `docs/ARCHITECTURE.md` |
| Tareas, hallazgos y riesgos de una fase concreta | `docs/PHASE<N>.md` (marcar `[x]`, `[~]` parcial, `[ ]` pendiente) |
| Controles, teclas de depuracion, parametros de URL, como ejecutar | `docs/RUNNING.md` |
| Reglas del proceso | este archivo |

Lista de comprobacion antes de cada commit:
- [ ] Las casillas de la fase reflejan lo realmente hecho (nada se marca hecho si falta algo; lo parcial se dice).
- [ ] Los hallazgos nuevos sobre el original (constantes, reglas, formatos) estan escritos con su fuente AS3 (`archivo`, clase/metodo).
- [ ] Las limitaciones conocidas y lo pendiente estan listados, no omitidos.
- [ ] Controles/teclas/parametros nuevos estan en `docs/RUNNING.md`.
- [ ] Las decisiones del usuario y su fecha/contexto estan en `docs/ARCHITECTURE.md`.

## 2. Pruebas y verificacion
- `npm test` y `npx tsc --noEmit` en `web/` deben pasar antes de commitear.
- Los cambios visuales se verifican con una captura (Chromium/Playwright) y sin errores de consola.
- Las constantes se portan del AS3 tal cual; si se desvia, queda documentado el porque.

## 3. Assets y legalidad
- Los assets de terceros nunca se versionan (`web/public/assets/`, `original/` estan en `.gitignore`).
- No se ejecuta el binario original: solo se parsea.

## 4. Git
- Rama de trabajo: `claude/web-port-scaffold`. Commits pequenos y descriptivos.
