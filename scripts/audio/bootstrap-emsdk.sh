#!/usr/bin/env bash
set -euo pipefail

EMSDK_ROOT="${EMSDK_ROOT:-$HOME/.cache/smbc-emsdk}"
EMSDK_COMMIT="6f5f24bb9f054458008a460357f4c012f5808513"
EMSCRIPTEN_VERSION="7.0.3"

if [[ ! -d "$EMSDK_ROOT/.git" ]]; then
  mkdir -p "$(dirname "$EMSDK_ROOT")"
  git clone -q https://github.com/emscripten-core/emsdk.git "$EMSDK_ROOT"
fi

git -C "$EMSDK_ROOT" checkout -q "$EMSDK_COMMIT"
"$EMSDK_ROOT/emsdk" install "$EMSCRIPTEN_VERSION"
"$EMSDK_ROOT/emsdk" activate "$EMSCRIPTEN_VERSION"

cat <<EOF
Emscripten $EMSCRIPTEN_VERSION is ready.
In this shell, run:
  source "$EMSDK_ROOT/emsdk_env.sh"
  npm run audio:build
EOF
