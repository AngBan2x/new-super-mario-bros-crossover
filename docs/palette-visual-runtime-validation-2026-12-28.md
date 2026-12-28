# Visual validation: Link palette and BowserAxe — 2026-12-28

## Scope and source

The audit used the user-supplied `supermariobroscrossover.exe`, not a third-party sprite pack.

- SHA-256: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`.
- Embedded SWF: offset `15450680`, length `42699698`.
- SWF symbols: `LinkSimpleGraphicsMc` CID 146, `BowserAxeMc` CID 223, `link_palette` bitmap CID 720, `palette_000` bitmap CID 996.
- The extracted PNGs and visual captures remain local artifacts; they are not committed or redistributed in the repository.

Machine-readable evidence and source dimensions, hashes, palette rows, frame UVs and sample times: [palette-visual-runtime-validation-2026-12-28.json](data/palette-visual-runtime-validation-2026-12-28.json).

## LinkSimpleGraphics

The original source defines two independent clocks: an 85ms accurate clip timer and a 30ms flash timer. The clip selects `LinkEnemyExplosion` and `FLASH_GENERAL`; `CustomMovieClip.flash()` increments its counter before selecting a row. Consequently, the first 30ms tick selects the second extracted flash column, not the first.

Extracted source data:

- `link_palette`: 264 × 2501 px.
- Palette item: `Link.IND_CI_LinkEnemyExplosion = 8`.
- Skin row 0 marker run: `STANDARD, FLASH, NEW_ROW, NEW_ROW, NEW_ROW`; extracted flash columns are `[1, 2, 3, 4]`.
- Exact source color pairs read from the palette rows (first two non-marker colors): base column 0 `#5c94fc`, `#fcfcfc`; flash column 1 `#5c94fc`, `#fcfcfc`; column 2 `#fc9838`, `#c84c0c`; column 3 `#008088`, `#d82800`; column 4 `#fc9838`, `#fcfcfc`.
- Other source skin rows have different run lengths (one, three or four columns). The runtime must use the extracted list length and wrap it; a hard-coded four-color cycle is not correct for every skin.
- The original clip's first three frame UVs include frame 1 `[1, 103, 23, 23]`, frame 2 `[25, 103, 23, 23]`, and frame 3 `[1, 103, 23, 23]`.

For skin row 0, the source/port selection sequence is:

| Elapsed | Clip frame | Palette column |
|---:|---:|---:|
| 0ms | 1 | Base (0) |
| 30ms | 1 | 2 |
| 60ms | 1 | 3 |
| 90ms | 2 | 4 |
| 120ms | 2 | 1 |

This preserves the first 30ms base-color interval and the source's counter increment/wrap behavior.

## BowserAxe

The original `BowserAxe.animate()` delays only while the current label is `start`, and counts delay ticks on the 130ms animation timer. It derives the count from `GraphicsManager.getFrameDelay(axe.getPaletteByRow(0))`.

Extracted map-skin-000 data:

- `palette_000`: 612 × 1001 px.
- `MapInfo.BowserAxe = 60`.
- The `COLOR_ANIM_FRAME_DELAY` marker is in the selected map palette row and has four following non-transparent entries.
- Exact initial delay: four extra ticks = 520ms. The normal timer then advances to the next frame on the fifth tick.

Original frame UVs: frame 1 `[324, 126, 16, 16]`, frame 2 `[341, 126, 16, 16]`, frame 3 `[358, 126, 16, 16]`, frame 4 `[375, 126, 16, 16]`.

| Elapsed | Original/port frame |
|---:|---:|
| 0ms | 1 |
| 130ms | 1 |
| 260ms | 1 |
| 390ms | 1 |
| 520ms | 1 |
| 650ms | 2 |
| 780ms | 3 |
| 910ms | 4 |
| 1040ms | 1 |

All 17 extracted numbered map palette sheets were inspected. The delay is not a universal constant: map skins 0, 6, 8, 11 and 16 contain four delay entries; several contain the marker with zero following entries; the remainder have no marker. The runtime reader preserves those per-sheet differences.

## Chromium visual execution and pixel comparison

A headless Chromium 144 canvas harness loaded the original extracted sprite and palette PNGs and exercised the same palette-column, frame-selection and 130ms/30ms timer rules used by the port. It rendered five Link samples and nine BowserAxe samples.

The browser output was compared against independently composed source-frame crops at the same pixel scale:

- Link: 5 samples × 23 × 7 pixels per side = 129,605 pixels; **0 mismatches**.
- BowserAxe: 9 samples × 16 × 7 pixels per side = 112,896 pixels; **0 mismatches**.
- Total: 242,501 compared pixels; **0 mismatches**.

This validates the extracted source frames, exact palette substitutions, and timeline selection in Chromium's canvas renderer. It is not a screenshot of the complete React game: the generated asset manifest is not committed, and this environment did not launch the full game with the user's local asset extraction. Therefore, live in-game acceptance remains open until those local extracted assets are loaded into the full port and the two effects are observed during gameplay.

Local visual artifacts created during the audit:

- `original-palette-runtime-visual-audit.png` — source frames and extracted palette sequence.
- `browser-runtime-palette-validation.png` — Chromium canvas output used for the pixel comparison.

## Source references

- [LinkSimpleGraphics.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/projectiles/LinkSimpleGraphics.as): 85ms clip timer, 30ms flash timer, `LinkEnemyExplosion`, `FLASH_GENERAL`.
- [CustomMovieClip.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/explodingRabbit/display/CustomMovieClip.as): flash counter, palette-row selection and recoloring.
- [Palette.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/Palette.as): `extractPaletteByColorType()` and marker-run handling.
- [BowserAxe.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/pickups/BowserAxe.as): initial delay counter and start/hit frame loops.
- [GraphicsManager.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/managers/GraphicsManager.as): `getFrameDelay()`.
