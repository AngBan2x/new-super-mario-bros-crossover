# CI and locally extracted original assets

## Why the asset-dependent browser tests need local extraction

The repository intentionally ignores `public/assets/` because it contains media and campaign data extracted from the original game. A normal GitHub Actions checkout therefore does not contain the original runtime assets.

The following Playwright tests exercise real extracted content and cannot pass meaningfully without it:

- NES gameplay audio and the NES 100-second warning: `music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf`.
- SNES 100-second warning: `music/446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc`.
- SMB 6-2 pipe round trip: `assets-manifest.json`, `campaigns/levelDataSmb.xml`, and the NES music bank above.

These are not generic browser tests: substituting invented or silent media would invalidate their purpose.

## Test behavior

The tests in `e2e/audio.spec.ts` and `e2e/pipe-audio.spec.ts` check their exact required files before opening the browser. If any prerequisite is absent, Playwright reports the test as **skipped with an explicit reason**. If the files exist, the original end-to-end assertions run unchanged.

This is not a blanket skip for CI or a suppression of failures: a failure after the prerequisites are found remains a failure. The boot, Mario-run and Mega Man input smoke tests continue to run in a clean checkout.

## Running the full asset-dependent browser suite locally

1. Place the legally obtained original reference archive/SWF under the ignored `original/` directory; do not commit it.
2. Generate the runtime image, campaign and sound assets with `bun run extract`.
3. Generate the music banks and catalog with `bun run audio:extract` (the script expects `original/smbc-original-extracted.swf`).
4. Verify extraction with `bun run extract:check`.
5. Run `bun run test:e2e`.

The exact asset prerequisites are intentionally local. Do not upload the original SWF, extracted NSF/SPC files, campaign XML, sprites or other extracted media to GitHub just to make hosted CI green.

## Verification boundary

A skipped asset-dependent E2E test is **not a passing parity test**. Hosted CI can validate the asset-independent smoke paths in a clean checkout; full audio and real-level pipe acceptance still requires a local run with the original extracted assets. Keep both results distinct in reports.
