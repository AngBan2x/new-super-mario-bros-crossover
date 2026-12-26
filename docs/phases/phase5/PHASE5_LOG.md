# Fase 5: registro de problemas

## L1. El motor no cargaba en el navegador (2026-12-25)
- **Sintoma:** silencio total, aunque las pruebas en Node pasaban.
- **Causa:** la politica CSP de `web/index.html` (`script-src 'self'`) bloquea compilar WebAssembly.
- **Solucion:** se anadio `'wasm-unsafe-eval'`, que permite WebAssembly pero no `eval` de JavaScript.
- **Verificacion:** en Chromium (dev y build) la salida tiene senal al jugar, calla al morir y vuelve al reaparecer.
