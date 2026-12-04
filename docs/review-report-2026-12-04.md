# Informe de revisión — 4 de diciembre de 2026

## Alcance y criterio de evidencia

Este documento consolida la revisión de la rama `gpt/web-port` realizada el 4 de diciembre de 2026. La revisión de referencia identificó como HEAD el commit `63e61f9de9db54efe9dd6aaf37d1012d9dda94e5`. Este SHA es una referencia histórica de esa revisión, no una afirmación de que siga siendo el HEAD actual.

Se separan tres tipos de evidencia:

- **Código/documentación inspeccionados:** comportamiento y reglas visibles en el repositorio.
- **Ejecuciones registradas:** resultados de GitHub Actions asociados a un commit/run concreto.
- **Validación manual pendiente:** comportamiento visual, audiovisual o de juego que no queda probado por compilar ni por tests unitarios.

No se debe presentar una ejecución local, resultado de CI, comparación contra el SWF o prueba en navegador como realizada si no existe un registro verificable.

## Resumen ejecutivo

La rama ha recibido un conjunto amplio de correcciones de Sophia III: hover y desprendimiento de superficies, escalada, movimiento y salto, proyectiles, pickups, mejoras persistentes, animación de ruedas y secuencia del mástil. La documentación de pruebas de Sophia contiene los detalles y las referencias a las fuentes AS3 contrastadas.

La automatización cubre tests, comprobación TypeScript y build de producción. El workflow `.github/workflows/ci.yml` define esos tres pasos para pushes a `gpt/web-port` y pull requests. Esto demuestra que existe una puerta de CI configurada, pero no demuestra por sí solo que el último HEAD tenga una ejecución aprobada. Para afirmar el estado actual de CI se debe consultar la ejecución vinculada al SHA actual.

**No declarar fidelidad 1:1** hasta completar la matriz de aceptación manual contra el juego original (SWF v3.1.21), además de las pruebas automatizadas pertinentes.

## Avance funcional documentado

Los cambios y correcciones de Sophia registrados en `sophia-playtest-findings-2026-12-03.md` incluyen:

- Drops de Sophia asociados al final del efecto de muerte, selección de pickups, renderizado, sonido, fade y expiración.
- Diferenciación de Triple Missiles y Homing Missiles: orientación, rotación, movimiento y colisiones.
- Colisiones de proyectiles con terreno, ladrillos e ItemBlocks según las reglas observadas en AS3.
- Hover desde paredes/techo, comprobaciones de espacio libre, escalada y readhesión tras saltos.
- Persistencia de upgrades y recarga de reservas de munición.
- Sincronización de estados de salto, aterrizaje, giro, apuntado y transiciones de pared.
- Ajustes de animación de ruedas/chasis y de la secuencia de bandera/mástil.
- Correcciones de renderizado de máscaras y hitboxes que no deben dibujarse como sprites.

La lista de commits y el diff deben consultarse en GitHub para cada revisión; no inferir el avance desde el nombre de un commit ni contar como nueva una corrección ya integrada.

## Fidelidad respecto al original

La referencia canónica de comportamiento son las fuentes AS3 y los datos originales del juego incluidos en el repositorio, especialmente las clases concretas citadas en la documentación de cada hallazgo.

Estado: **paridad parcial; 1:1 no certificada**.

Áreas que requieren comparación directa en navegador con el SWF:

1. Sophia: hover, pared/techo, transferencias entre superficies y saltos desde pared/techo.
2. Disparo normal, Triple Missiles y Homing Missiles en las cuatro orientaciones; origen, ángulo, hitbox, animación y colisiones.
3. Drops, power-ups, upgrades y munición: selección, aparición, recogida, sonido, duración y persistencia.
4. Animación de chasis/ruedas, giro, apuntado y movimiento en reversa.
5. Final de nivel: bandera, deslizamiento, auto-marcha, bonus, música/efectos, celebración y transición.
6. Menús, personajes, físicas generales y audio: comparación sistemática, no solo inspección de código.

Los tests automatizados prueban reglas y regresiones modeladas; no certifican por sí mismos la apariencia, el timing audiovisual ni la sensación de juego.

## CI, tests, lint y build

El workflow actual definido en `.github/workflows/ci.yml` ejecuta:

- `bun install`
- `bun run test` (Vitest)
- `bun run lint` (TypeScript `tsc --noEmit`)
- `bun run build` (Vite)

La documentación de Sophia registra, entre otros, resultados históricos de CI: run `47246009525` (262 tests, TypeScript y build aprobados), `47247471965` (268 tests, TypeScript y build aprobados), `47346958220` (275 tests, TypeScript y build aprobados) y `47347891324` (276 tests, TypeScript y build aprobados). Son resultados históricos de los commits indicados en el documento de hallazgos; **no deben presentarse como resultado del HEAD actual**.

La comprobación `bun run extract:check` no aparece en el workflow CI inspeccionado. Debe ejecutarse por separado cuando se requiera validar los assets extraídos locales. El número y resultado de tests debe tomarse del log de la ejecución concreta, no estimarse por el número de archivos de test.

## Pendientes y riesgos

### P1 — Cerrar la validación de Sophia

- Ejecutar la matriz manual completa contra el SWF.
- Registrar por caso: versión/commit probado, configuración, pasos, resultado esperado, resultado observado y evidencia visual.
- Convertir cada discrepancia reproducible en una regresión automatizada cuando sea razonable.

### P1 — Final de nivel y proyectiles

- Completar comparación audiovisual fase a fase de la secuencia de mástil/final.
- Validar origen, orientación, hitbox y colisiones de los proyectiles en las cuatro orientaciones.

### P2 — Paridad transversal

- Auditar cada personaje y sistema con el mismo estándar: fuentes originales, pruebas automatizadas y comparación manual.
- Revisar renderizado de sprites, clips, máscaras, hitboxes, audio y timing.

### Riesgos técnicos

- Regresiones en sistemas de estado compartidos al ajustar una mecánica específica.
- Diferencias entre simulación interna y representación en Canvas.
- Dependencia de assets originales extraídos localmente y excluidos de Git.
- Falsa confianza por CI verde: compilación y tests no equivalen a fidelidad 1:1.
- Documentación desactualizada si las correcciones, limitaciones o resultados no se registran junto al cambio.

## Siguiente trabajo prioritario

**Congelar la expansión de funcionalidades de Sophia y ejecutar una campaña de aceptación manual reproducible.** Usar el inyector QA `#debug-pickups` descrito en el informe de Sophia para probar upgrades y munición sin modificar los datos de campaña. Priorizar: escalada/hover, las cuatro orientaciones de disparo, ciclo completo de pickups y secuencia del mástil. Registrar cada discrepancia antes de corregirla.

Después, repetir el mismo proceso de paridad para el siguiente personaje/sistema; no ampliar alcance hasta que los criterios de aceptación de la unidad actual estén documentados.

## Acciones que requieren el Codespace del usuario

La sesión remota de Codespace y el navegador del usuario no forman parte de la verificación del repositorio. Para validar el entorno real:

```bash
git status --short
git branch --show-current
git log -5 --oneline
bun install
bun run extract:check
bun run test
bun run lint
bun run build
bun run dev
```

Abrir el puerto 3000, cargar los assets extraídos de una copia legítima del juego original y ejecutar las pruebas manuales descritas arriba. No subir los assets propietarios extraídos al repositorio.

---

**Regla de comunicación:** informar siempre qué se inspeccionó directamente, qué resultado procede de CI y qué sigue sin poder ejecutarse o confirmarse. No inventar ejecuciones, cantidades, cambios, comparaciones ni estados.
