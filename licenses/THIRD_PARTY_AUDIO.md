# Avisos de terceros: motor de música

## libgme

- Proyecto: [game-music-emu](https://github.com/libgme/game-music-emu)
- Versión identificada: 0.6.6
- Commit fijado para la build WASM: `579fc3b64ae20fe3c1adbd4561c44c9f222136b9`
- Licencia: GNU Lesser General Public License, versión 2.1 (LGPL-2.1).
- Texto íntegro: [LGPL-2.1-libgme.txt](./LGPL-2.1-libgme.txt).

La ABI de este proyecto se encuentra en `scripts/audio/libgme-bridge.cpp`; la compilación reproducible está en `scripts/audio/build-libgme-wasm.sh`. El código fuente upstream se mantiene fuera del repositorio durante el desarrollo y se obtiene en el commit exacto indicado.

**Distribución pendiente:** el repositorio no incluye ni publica por ahora el módulo WASM/JavaScript enlazado con libgme. Antes de distribuirlo, hay que empaquetar los avisos correspondientes, facilitar el código fuente exacto y las modificaciones del puente, e implementar el mecanismo exigido por LGPL-2.1 para que los destinatarios puedan sustituir o volver a enlazar la biblioteca. No se debe tratar el WASM estático como un artefacto ya liberado de esas obligaciones. El JavaScript generado por Emscripten también requiere revisar e incluir los avisos de su runtime si se distribuye.

La inclusión del texto de licencia no concede derechos sobre los bancos musicales originales ni sobre las composiciones contenidas en ellos; son recursos distintos de libgme y mantienen sus propias condiciones.
