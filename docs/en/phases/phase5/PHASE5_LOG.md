# Phase 5: problem log

## L1. The engine did not load in the browser (2026-12-25)
- **Symptom:** total silence, although the Node tests passed.
- **Cause:** the CSP of `web/index.html` (`script-src 'self'`) blocks compiling WebAssembly.
- **Fix:** added `'wasm-unsafe-eval'`, which allows WebAssembly but not JavaScript `eval`.
- **Verification:** in Chromium (dev and build) the output has signal while playing, goes silent on death and returns on respawn.
