# Local visual-regression capture workflow

## Purpose

Create repeatable web-port screenshots and compare them with original Flash frames without uploading videos or images to ChatGPT. Original/reference captures remain on the developer's computer. Playwright artifacts are written under the ignored `test-results/` directory and are not committed.

## Web-port capture (Playwright)

The dedicated test fixes the SMB map skin and selected character skin to index 0, launches the requested character, and captures the game canvas at three checkpoints:

- idle (after a short settling period),
- walk (Right held for 420 ms),
- walk-jump (default Jump/Z pressed for 160 ms while Right remains held).

Run from the repository root:

```powershell
$env:SMBC_VISUAL_CHARACTER = "megaman"
bun run test:e2e -- e2e/visual-capture.spec.ts
```

For Bass, set `SMBC_VISUAL_CHARACTER` to `bass`. The output PNGs are saved to `test-results/visual-port/`. The test uses the app's normal settings bootstrap and browser keyboard input; it does not automate the Flash desktop application.

## Compare locally stored frames

Install Pillow only if it is not already available:

```powershell
python -m pip install Pillow
```

Capture/crop the original Flash stage to PNG locally, then compare matching states:

```powershell
python scripts/compare_visual_frames.py .\references\megaman-idle.png .\test-results\visual-port\megaman-idle.png --out .\test-results\visual-diff --size 512x480
```

The comparison utility normalizes both frames to the requested dimensions using nearest-neighbor resampling and emits:

- side-by-side image,
- 50/50 overlay,
- raw difference image,
- contrast-amplified difference image,
- JSON report with MAE, RMSE and percentage of pixels above the selected channel threshold.

These metrics are triage aids, not proof of parity. Crop/align the same stage area, use matching skins and gameplay state, and account for animation timing before interpreting differences. Do not compare screenshots containing different browser/Flash window chrome.

## OBS and original Flash capture

OBS is optional and is not a dependency of Playwright or CI. Configure one OBS scene with a dedicated Game Capture or Window Capture source for the Flash Player, and set the source/canvas to preserve the original 512x480 stage without scaling or overlays. Keep recordings and exported PNG frames on the local PC. For repeatable snapshots, use OBS's screenshot hotkey or its obs-websocket screenshot request against the named capture source; this can be driven by a local script once the OBS WebSocket server is enabled and its password is stored locally. Never put the WebSocket password in the repository.

Original Flash desktop input and OBS capture can now be automated locally with `scripts/flash_input_capture.mjs`; see `docs/flash-input-obs-automation.md`. Playwright capture remains independent of OBS.

## Current scope and known limits

- The automated port capture currently covers Mega Man/Bass idle, walk and walk-jump only.
- It does not yet isolate the nested `MegaManArm` subclip or create the original `shoot`, `throw`, `standThrow`, and `fist` states.
- Those four poses in both facing directions still require a deterministic in-game setup and original Flash reference captures before claiming visual parity.
- Captures are local, ignored test artifacts; only scripts, tests and this workflow documentation belong in Git.


## Required local assets and false-positive prevention

The visual Playwright test requires the extracted original sprite metadata and bitmap sheets. These files are intentionally not committed to Git. In a clean local worktree, copy `public/assets/extracted/*.json` and the `public/assets/extracted/images/` directory from the developer's asset-prepared checkout before running the visual capture. Do not copy or commit private source executables, audio, or unrelated extracted content for this purpose.

Without the sprite manifest and Mega Man bitmap sheet, the renderer intentionally draws a colored fallback rectangle for the player. A Playwright test can still complete successfully while capturing that fallback, so `e2e/visual-capture.spec.ts` now checks the extracted manifests and skips with an explicit reason when required assets are unavailable. A skipped run is not visual evidence and must not be reported as a successful character capture.

On 2027-01-02, the isolated worktree was missing all extracted manifests and images even though the primary developer checkout had them. Copying the five extracted JSON manifests and 574 image files restored the actual Mega Man sprite. The rerun produced a visible Mega Man idle frame and passed the visual capture test. Local PNGs remain ignored under `test-results/`.

## Deterministic keyboard mapping

The Playwright setup explicitly seeds `smbc_key_mappings_v3` from `DEFAULT_KEY_MAPPINGS` before boot. This prevents a developer's previously saved remapping from changing what the capture means. The walk-jump checkpoint holds Right and presses the default Jump key `KeyZ`; `KeyX` is the default attack key. A local run on 2027-01-02 initially exposed a stale saved mapping that made the supposed jump checkpoint render an attack/grounded pose. With the defaults seeded, the screenshot showed Mega Man airborne. The e2e capture passed after this correction.
