# OBS Flash window-capture probe — 2027-01-01

## Environment
- OBS Studio 33.1.0; obs-websocket 5.7.6; local WebSocket endpoint `127.0.0.1:4455`.
- Original game process: `supermariobroscrossover.exe`, window title `Adobe Flash Player 32`.
- OBS scene: `Escena`; window source: `Captura de ventana`.
- Source configured to `Adobe Flash Player 32:ShockwaveFlash:supermariobroscrossover.exe`.

## Results
- OBS WebSocket connection and unauthenticated Identify succeeded.
- `GetSourceScreenshot` returned a valid PNG for the Flash window after an initial black frame.
- Valid foreground/visible capture: `test-results/obs-probe/flash-window-retry.png` (1280x720, 91,975 bytes).
- Follow-up capture after the user was asked to cover the Flash window: `test-results/obs-probe/flash-window-covered-test.png` (1280x720, 91,091 bytes). The image still contains the game scene, and the character pose changed between captures, consistent with a live source rather than a stale still.
- The capture API is now operational without video uploads; PNGs are saved locally and the directory is gitignored.

## Limitation
The remote agent did not independently verify which window was in the foreground at the instant of the second capture. The user was asked to cover Flash and then requested the next capture, so the result is evidence consistent with successful covered-window capture, but not a fully instrumented foreground-state assertion. Do not claim minimized-window support; it has not been tested.

## Next
1. Keep Flash unminimized and covered by another window; repeat several PNG captures and confirm changing game frames.
2. Test minimized state separately; do not assume it works.
3. If covered capture remains stable, use OBS PNG capture as the original-game reference source for controlled visual comparisons.
