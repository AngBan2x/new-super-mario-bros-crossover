#!/bin/sh
# Builds web/public/gme/gme.wasm from libgme (LGPL 2.1) at a pinned commit. Needs git, cmake and Emscripten (tested with 3.1.6).
# Only needed to rebuild the engine: the built file is committed.
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
COMMIT=579fc3b
WORK=${1:-$(mktemp -d)}
[ -d "$WORK/src" ] || git clone -q https://github.com/libgme/game-music-emu.git "$WORK/src"
git -C "$WORK/src" checkout -q "$COMMIT"
emcmake cmake -S "$WORK/src" -B "$WORK/build" -DCMAKE_BUILD_TYPE=Release -DGME_BUILD_SHARED=OFF -DGME_BUILD_STATIC=ON \
  -DGME_BUILD_TESTING=OFF -DGME_BUILD_EXAMPLES=OFF -DGME_ZLIB=OFF \
  -DUSE_GME_AY=OFF -DUSE_GME_GYM=OFF -DUSE_GME_HES=OFF -DUSE_GME_VGM=OFF -DUSE_GME_SP2=OFF
cmake --build "$WORK/build" --target gme_static -j4
mkdir -p "$ROOT/web/public/gme"
emcc -O3 -I "$WORK/src/gme" "$ROOT/tools/gme/glue.c" "$WORK/build/gme/libgme.a" -lstdc++ \
  -o "$ROOT/web/public/gme/gme.wasm" --no-entry -sSTANDALONE_WASM -sALLOW_MEMORY_GROWTH -sEXPORTED_FUNCTIONS=_malloc,_free
cp "$WORK/src/license.txt" "$ROOT/web/public/gme/LICENSE.txt"
