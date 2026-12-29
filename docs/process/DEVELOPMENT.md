# Reglas de desarrollo

## 1. La documentacion se mantiene al dia (regla del proyecto)
Cada cambio que altere comportamiento, formato de datos, controles, herramientas, decisiones o el estado de una fase **actualiza la documentacion en el mismo commit**. Asi nadie (persona o IA) tiene que suponer como funciona algo.

Que documento tocar:
| Cambio | Documento |
|---|---|
| Decision de arquitectura, stack, pipeline de assets, estado de fases | `docs/architecture/` (`ARCHITECTURE.md`, `I18N.md`...) |
| Tareas, hallazgos y riesgos de una fase concreta | `docs/phases/phase<N>/PHASE<N>.md` (marcar `[x]`, `[~]` parcial, `[ ]` pendiente) |
| Controles, teclas de depuracion, parametros de URL, como ejecutar | `docs/guide/RUNNING.md` |
| Problemas encontrados, causa y solucion (historial) | `docs/phases/phase<N>/PHASE<N>_LOG.md` |
| Reglas del proceso | este archivo |

Lista de comprobacion antes de cada commit:
- [ ] Las casillas de la fase reflejan lo realmente hecho (nada se marca hecho si falta algo; lo parcial se dice).
- [ ] Los hallazgos nuevos sobre el original (constantes, reglas, formatos) estan escritos con su fuente AS3 (`archivo`, clase/metodo).
- [ ] Las limitaciones conocidas y lo pendiente estan listados, no omitidos.
- [ ] Controles/teclas/parametros nuevos estan en `docs/guide/RUNNING.md`.
- [ ] Las decisiones del usuario y su fecha/contexto estan en `docs/architecture/ARCHITECTURE.md`.
- [ ] Comentarios y mensaje de commit nuevos estan en ingles; los textos de jugador usan `t('key')`.
- [ ] Tras cerrar una fase estable: refrescar el espejo `docs/en/` (cuando exista).

## 2. Pruebas y verificacion
- `npm test` y `npx tsc --noEmit` en `web/` deben pasar antes de commitear.
- Los cambios visuales se verifican con una captura (Chromium/Playwright) y sin errores de consola.
- Las constantes se portan del AS3 tal cual; si se desvia, queda documentado el porque.
- No leer pixeles de canvas (`getImageData`/`toDataURL`) para logica: algunos navegadores (Brave) los alteran. Usar `core/png.ts`.
- Camara y sprites se dibujan en pixeles enteros.
- Cada bug corregido se registra en el `PHASE<N>_LOG.md`: sintoma, diagnostico, causa, solucion, verificacion, archivos. Los bugs que dependen del navegador se prueban simulando la diferencia (como el `getImageData` alterado).

## 2b. Idioma (decidido 2026-12-01, ver `docs/architecture/I18N.md`)
- Comentarios de codigo y mensajes de commit **nuevos en ingles**; lo existente se traduce al tocar cada archivo.
- La documentacion canonica sigue en espanol; el espejo `docs/en/` se genera al cerrar la Fase 3 y despues al cerrar cada fase.
- Todo texto de cara al jugador va por `web/src/i18n/` (`t('key')`, ingles por defecto), nunca incrustado. El HUD de depuracion queda fuera (salvo las etiquetas de la pantalla de entradas).
- Cada subfase de la Fase 3 en adelante termina con un video corto de comprobacion (grabado por Claude) cuando sea visual.

## 3. Assets y legalidad
- Los assets de terceros nunca se versionan (`web/public/assets/`, `original/` estan en `.gitignore`).
- No se ejecuta el binario original: solo se parsea.

## 4. Git
- Rama de trabajo: `claude/web-port-scaffold`. Commits pequenos y descriptivos.
