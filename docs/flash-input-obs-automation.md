# Automatización reutilizable de entradas Flash + OBS

Ejecutar desde la raíz del repositorio en Windows, con Flash visible y OBS WebSocket disponible:

```powershell
$env:OBS_WEBSOCKET_PASSWORD = '<contraseña local de OBS>' # solo si OBS exige autenticación
node scripts/flash_input_capture.mjs --keys X --hold-ms 4000 --count 50 --interval 120 --out test-results/flash-x
```

Teclas admitidas: `X`, `Z`, `LEFT`, `UP`, `RIGHT`, `DOWN`, `SPACE`, `ENTER`, `SHIFT`, `CTRL`, `ALT`. Varias teclas se ejecutan secuencialmente; cada una permanece pulsada `--hold-ms`. El título de ventana predeterminado es `Adobe Flash Player 32` y puede cambiarse con `--window-title`.

El orquestador Node inicia primero `capture_obs_source.mjs` y después el helper PowerShell. Este localiza una ventana Flash visible, la trae al frente e inyecta key-down/key-up mediante Win32. La liberación se encuentra en `finally` para evitar dejar una tecla presionada ante errores durante la espera. OBS valida el PNG y registra SHA-256 por captura. Las imágenes quedan en `test-results/`, ignorado por Git.

Opciones: `--keys`, `--hold-ms`, `--count`, `--interval`, `--source`, `--out`, `--window-title`. La conexión OBS conserva `OBS_WEBSOCKET_URL` y `OBS_WEBSOCKET_PASSWORD`.

## Límites y precauciones

- Envía entradas reales al escritorio: no ejecutarlo mientras se escribe en otra aplicación.
- Flash debe permanecer visible; se observó que minimizarlo produce capturas negras.
- Las teclas se procesan una a una, no como acordes simultáneos.
- Si el helper falla, el orquestador detiene la captura. El `finally` libera cada tecla cuyo key-down haya sido enviado correctamente.

## Validación de integración (2027-01-02)

- `node --check scripts/flash_input_capture.mjs`: correcto.
- `bun run lint`: correcto.
- La entrada no admitida `INVALID` fue rechazada antes de buscar o inyectar teclas.
- Smoke test real de una tecla: `test-results/reusable-flash-x-smoke-2027-01-02/`, 25 PNG válidos. En los fotogramas 015–017 se observa el disparo y el proyectil; el log registra `KEY_DOWN X` y `KEY_UP X` y SHA-256 por imagen.
- Smoke test multitecla `Z,X`: `test-results/reusable-flash-multikey-smoke-2027-01-02/`, 8 PNG válidos. El log confirma `KEY_DOWN/KEY_UP` para ambas teclas en secuencia.
- Las capturas son locales y permanecen excluidas de Git por `test-results/`.
