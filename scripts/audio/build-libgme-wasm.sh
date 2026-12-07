#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LIBGME_SOURCE_DIR="${LIBGME_SOURCE_DIR:-$ROOT_DIR/third_party/libgme}"
OUTPUT_DIR="${OUTPUT_DIR:-$ROOT_DIR/public/audio}"
BUILD_DIR="${BUILD_DIR:-$ROOT_DIR/build/audio/libgme-cmake}"
EXPECTED_LIBGME_COMMIT="579fc3b64ae20fe3c1adbd4561c44c9f222136b9"
EXPECTED_EMSCRIPTEN_VERSION="7.0.3"

if [[ ! -f "$LIBGME_SOURCE_DIR/CMakeLists.txt" ]]; then
  echo "libgme source not found at $LIBGME_SOURCE_DIR" >&2
  exit 2
fi
if ! command -v emcc >/dev/null 2>&1 || ! command -v emcmake >/dev/null 2>&1; then
  echo "Activate Emscripten before running this script (source emsdk_env.sh)." >&2
  exit 2
fi

if [[ -d "$LIBGME_SOURCE_DIR/.git" ]]; then
  ACTUAL_COMMIT="$(git -C "$LIBGME_SOURCE_DIR" rev-parse HEAD)"
else
  ACTUAL_COMMIT="$(cat "$LIBGME_SOURCE_DIR/UPSTREAM_REVISION" 2>/dev/null || true)"
fi
if [[ "$ACTUAL_COMMIT" != "$EXPECTED_LIBGME_COMMIT" ]]; then
  echo "Unexpected libgme revision: $ACTUAL_COMMIT" >&2
  echo "Expected: $EXPECTED_LIBGME_COMMIT" >&2
  exit 2
fi

EMSCRIPTEN_VERSION="$(emcc --version | sed -n '1p')"
if [[ "$EMSCRIPTEN_VERSION" != *"$EXPECTED_EMSCRIPTEN_VERSION"* ]]; then
  echo "Unexpected Emscripten version: $EMSCRIPTEN_VERSION" >&2
  echo "Expected: $EXPECTED_EMSCRIPTEN_VERSION" >&2
  exit 2
fi

mkdir -p "$OUTPUT_DIR"
emcmake cmake -S "$LIBGME_SOURCE_DIR" -B "$BUILD_DIR" \
  -DCMAKE_BUILD_TYPE=Release \
  -DGME_BUILD_SHARED=OFF \
  -DGME_BUILD_STATIC=ON \
  -DGME_BUILD_TESTING=OFF \
  -DGME_BUILD_EXAMPLES=OFF \
  -DGME_ZLIB=OFF \
  -DUSE_GME_AY=OFF \
  -DUSE_GME_GYM=OFF \
  -DUSE_GME_HES=OFF \
  -DUSE_GME_VGM=OFF \
  -DUSE_GME_SP2=OFF \
  -DUSE_GME_GBS=ON \
  -DUSE_GME_NSF=ON \
  -DUSE_GME_NSFE=ON \
  -DUSE_GME_KSS=ON \
  -DUSE_GME_SAP=ON \
  -DUSE_GME_SPC=ON

cmake --build "$BUILD_DIR" --config Release --parallel

em++ -O3 -I"$LIBGME_SOURCE_DIR/gme" \
  "$ROOT_DIR/scripts/audio/libgme-bridge.cpp" \
  "$BUILD_DIR/gme/libgme.a" \
  -o "$OUTPUT_DIR/smbc-gme.js" \
  -sMODULARIZE=1 \
  -sEXPORT_ES6=1 \
  -sENVIRONMENT=web,worker \
  -sALLOW_MEMORY_GROWTH=1 \
  -sFILESYSTEM=0 \
  -sEXPORTED_FUNCTIONS='["_malloc","_free","_smbc_gme_create","_smbc_gme_last_error","_smbc_gme_track_count","_smbc_gme_start_track","_smbc_gme_track_ended","_smbc_gme_tell","_smbc_gme_seek","_smbc_gme_set_fade","_smbc_gme_render","_smbc_gme_destroy"]' \
  -sEXPORTED_RUNTIME_METHODS='["HEAPU8","HEAP16","UTF8ToString"]'

echo "Built:"
ls -lh "$OUTPUT_DIR/smbc-gme.js" "$OUTPUT_DIR/smbc-gme.wasm"
