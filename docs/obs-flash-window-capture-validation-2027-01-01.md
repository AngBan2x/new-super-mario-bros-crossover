# OBS Flash window-capture probe — 2027-01-01

## Environment
- OBS Studio 33.1.0; obs-websocket 5.7.6; local WebSocket endpoint `127.0.0.1:4455`.
- Original game process: `supermariobroscrossover.exe`, window title `Adobe Flash Player 32`.
- OBS scene: `Escena`; window source: `Captura de ventana`.
- Source configured to `Adobe Flash Player 32:ShockwaveFlash:supermariobroscrossover.exe`.

## Capture results
- OBS WebSocket connection and unauthenticated Identify succeeded.
- `GetSourceScreenshot` returned a valid PNG for the Flash window after an initial black frame.
- Valid foreground/visible capture: `test-results/obs-probe/flash-window-retry.png` (1280x720, 91,975 bytes).
- Follow-up capture after the user was asked to cover the Flash window: `test-results/obs-probe/flash-window-covered-test.png` (1280x720, 91,091 bytes). The image still contains the game scene, and the character pose changed between captures, consistent with a live source rather than a stale still.
- A five-frame probe returned five valid PNGs with five distinct SHA-256 hashes, demonstrating that the source can deliver changing frames.
- A subsequent three-frame run using the reusable script returned three valid PNGs; two hashes repeated because the observed selection/menu screen can remain static between samples. Repeated hashes are therefore not treated as a capture failure.
- The capture API is operational without video uploads; PNGs are saved locally and the directory is gitignored.

## Reusable capture script
`scripts/capture_obs_source.mjs` uses Node's built-in WebSocket client and OBS WebSocket v5 protocol; it adds no npm dependencies.

Example:
```powershell
node scripts/capture_obs_source.mjs --source "Captura de ventana" --out test-results/obs-captures --count 5 --interval 1000 --width 1280 --height 720
```

If OBS authentication is enabled, set `OBS_WEBSOCKET_PASSWORD` in the process environment. Do not commit credentials. Optional `OBS_WEBSOCKET_URL` overrides the default `ws://127.0.0.1:4455`. Use `--source`, `--out`, `--count`, `--interval`, `--width`, and `--height` to configure the capture.

## Repository validation
On the clean `gpt/web-port` checkout outside the parent repository's `.git` directory:
- `bun run test`: 44 files passed; 1,342 tests passed, 5 skipped.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; Vite reports the existing >500 kB JS chunk warning.
- `SMBC_VISUAL_CHARACTER=megaman bun run test:e2e -- e2e/visual-capture.spec.ts`: 1 passed.
- `SMBC_VISUAL_CHARACTER=bass bun run test:e2e -- e2e/visual-capture.spec.ts`: 1 passed.
- `node --check scripts/capture_obs_source.mjs`: passed.
- The initial unit-test invocation from a checkout nested inside `.git` could not resolve test modules because Vite treated that location as an internal path. Re-running from a clean sibling checkout resolved the environment issue; no application source change was needed.

## Limitations
- The remote agent did not independently verify which window was in the foreground at the instant of the second capture. The user was asked to cover Flash and then requested the next capture, so the result is evidence consistent with successful covered-window capture, but not a fully instrumented foreground-state assertion.
- Do not claim minimized-window support; it has not been tested.
- The first capture after selecting the Flash source was black; a later request produced the valid frame. Callers should treat an empty/black first frame as transient and retry only after checking source/window readiness.

## Next
1. Keep Flash unminimized and covered by another window; repeat PNG captures and confirm changing game frames.
2. Test minimized state separately; do not assume it works.
3. Use OBS PNG capture as the original-game reference source for controlled visual comparisons.


## Recovery and source-target correction (2027-01-02)

After the workstation restarted, OBS WebSocket was reachable at `ws://127.0.0.1:4455` and both OBS Studio 33.1.0 and `supermariobroscrossover.exe` were running. The first recovery capture was valid PNG data but showed the Brave browser, not Flash. Inspecting `GetInputSettings` for `Captura de ventana` identified the stale target as `New Super Mario Bros. Crossover - Brave:Chrome_WidgetWin_1:brave.exe`.

The OBS input was corrected through the official OBS WebSocket v5 `SetInputSettings` request to target `Adobe Flash Player 32:ShockwaveFlash:supermariobroscrossover.exe`. A fresh three-frame capture then returned valid 1280x720 PNGs:
- `test-results/obs-flash-recovery-2027-01-02/capture-001.png` — 73,522 bytes, SHA-256 `4d64be48502df8738d3a95d373f87ac1d9d1c2317af6dbb08247210bf48bf8ad`.
- `test-results/obs-flash-recovery-2027-01-02/capture-002.png` — 73,330 bytes, SHA-256 `11a56fea40c382be1760854371d29d604d807e75a79f428a97f7b7547637227f`.
- `test-results/obs-flash-recovery-2027-01-02/capture-003.png` — 73,522 bytes, SHA-256 `4d64be48502df8738d3a95d373f87ac1d9d1c2317af6dbb08247210bf48bf8ad`.

The first image was visually inspected and contains the original Flash game scene and its in-game world/level menu, confirming that the OBS source now targets Flash rather than the browser. The repeated first/third hash is consistent with the menu remaining static during those samples; the second frame differed. The captures are local test artifacts under the gitignored `test-results/` directory and are not committed.

The earlier minimized-window probe (five identical 3,674-byte black PNGs, SHA-256 `dd0f646bd06936974602e4d708317c3fb1b80de3dffc9b15cae499ff3112dad6`) remains evidence that minimized Flash does not provide useful frames in this setup. Keep Flash unminimized for subsequent visual validation. The covered-window experiment remains inconclusive because foreground state was not independently instrumented.
