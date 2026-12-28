# Avisos de terceros: motor de música

## libgme

- Proyecto: [game-music-emu](https://github.com/libgme/game-music-emu)
- Versión identificada: 0.6.6
- Commit fijado: `579fc3b64ae20fe3c1adbd4561c44c9f222136b9`
- Código fuente vendorizado: [`third_party/libgme/`](../third_party/libgme/)
- Licencia: GNU Lesser General Public License, versión 2.1 (LGPL-2.1).
- Texto íntegro: [LGPL-2.1-libgme.txt](./LGPL-2.1-libgme.txt).

El puente C/C++ del proyecto está en `scripts/audio/libgme-bridge.cpp`. El módulo distribuido por este repositorio se genera en `public/audio/smbc-gme.js` y `public/audio/smbc-gme.wasm` mediante `scripts/audio/build-libgme-wasm.sh`. El archivo `third_party/libgme/UPSTREAM_REVISION` registra el commit exacto del código fuente incluido.

Para reconstruir el módulo:

```bash
npm run audio:setup
source "$HOME/.cache/smbc-emsdk/emsdk_env.sh"
npm run audio:build
```

El módulo WASM enlaza estáticamente libgme. El repositorio incluye el código fuente de libgme, el puente y el proceso de compilación para permitir reconstruir el módulo con una versión modificada de la biblioteca. Antes de una publicación formal hay que revisar la forma de cumplimiento de la sección 6 de LGPL-2.1 y conservar los avisos y fuentes correspondientes; este documento no sustituye una revisión legal.

## Emscripten runtime

El JavaScript generado por Emscripten puede incorporar partes de su runtime. El SDK fijado para la build es Emscripten 7.0.3, desde el commit `6f5f24bb9f054458008a460357f4c012f5808513`. Sus avisos MIT y University of Illinois/NCSA se incluyen en [EMSCRIPTEN-RUNTIME-LICENSES.txt](./EMSCRIPTEN-RUNTIME-LICENSES.txt).

La inclusión de estas licencias no concede derechos sobre los bancos musicales originales ni sobre las composiciones contenidas en ellos; son recursos distintos de libgme y mantienen sus propias condiciones.
