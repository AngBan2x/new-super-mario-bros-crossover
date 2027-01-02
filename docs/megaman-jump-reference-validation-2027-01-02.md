# Validación de salto de Mega Man en Flash y port (2027-01-02)

## Referencia original Flash

Se ejecutó `scripts/flash_input_capture.mjs --keys Z --hold-ms 160 --count 25 --interval 120` contra Adobe Flash Player 32 y la fuente OBS `Captura de ventana`. La ejecución terminó correctamente, registró `KEY_DOWN Z` y `KEY_UP Z`, y generó 25 PNG de 1280×720 con SHA-256 en `test-results/flash-z-jump-reference-2027-01-02/`.

Los fotogramas 014–016 muestran a Mega Man en el aire con la pose de salto. Esto confirma en ejecución que Z es el control de salto del original; X continúa siendo el disparo según la prueba automatizada anterior.

## Port web

La captura Playwright `test-results/visual-port/megaman-walk-jump.png` se regeneró después de fijar el mapping por defecto `DEFAULT_KEY_MAPPINGS` en el bootstrap de la prueba. El fotograma muestra a Mega Man en el aire durante el estado walk-jump. La ejecución Playwright pasó y `bun run lint` pasó.

## Hallazgo de determinismo

La prueba anterior heredaba `smbc_key_mappings_v3` de localStorage del perfil local. Una remapeación guardada podía convertir Z en ataque, por lo que la captura etiquetada como walk-jump no representaba un salto. La prueba ahora inicializa explícitamente los controles por defecto antes de cargar la aplicación y usa Z para saltar mientras mantiene Right.

## Alcance de la comparación

Las dos capturas confirman la respuesta de salto en cada ejecución, pero todavía no constituyen una comparación pixel-perfect: la captura Flash está a 1280×720 y la captura Playwright del canvas a 626×587; además, la prueba web mantiene Right durante el salto y la referencia Flash de esta ejecución prueba Z desde posición estacionaria. No se afirma paridad exacta de trayectoria, altura, duración o pose hasta normalizar el recorte/escala y automatizar la misma secuencia simultánea de entradas en ambos entornos.

## Evidencia y reproducibilidad

- Flash: `test-results/flash-z-jump-reference-2027-01-02/capture-014.png` a `capture-016.png`.
- Web: `test-results/visual-port/megaman-walk-jump.png`.
- Las capturas son artefactos locales ignorados por Git; este documento registra el método y los límites sin añadir binarios al repositorio.
