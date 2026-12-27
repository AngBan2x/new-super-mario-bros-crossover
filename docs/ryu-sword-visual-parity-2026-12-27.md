# Ryu swordStg / swordWaveStg visual comparison — 2026-12-27

## Evidence source and extraction

The uploaded `supermariobroscrossover.exe` is an Adobe Flash projector. Its PE payload contains a complete embedded, uncompressed SWF (FWS version 14). The embedded SWF was extracted and parsed directly; it contains the original Ryu MovieClip (character ID 175, 80 timeline frames), both named display objects, and all twelve Ryu BMD sheets.

Relevant original source files were also checked against the compiled data:

- `src/com/smbc/characters/Ryu.as`: `SWORD_NAME`, `SWORD_WAVE_NAME`, `SWORD_FRAMES_1_ARR`, `SWORD_FRAMES_2_ARR`, `SWORD_WAVE_FRAMES_ARR`, `setObjsToRemoveFromFrames()`, `setCurrentBmdSkin()`, and `setSwordVisibility()`.
- `src/com/explodingRabbit/display/CustomMovieClip.as`: `removeObjsFromFrames()`, per-frame `STAT_VEC` matrix capture, and `draw()` bitmap/mask conversion.
- `src/com/smbc/graphics/BmdInfo.as`: the twelve `Ryu000`–`Ryu011` BMD sheets and their source-skin metadata.
- `src/com/smbc/managers/GraphicsManager.as`: `BMD_SCALE = 2`.

The extracted coordinates and frame records are stored in `docs/data/ryu-sword-frame-manifest.json`. The source bitmap sheets are 388×351 pixels. Each layer record stores `[uvX, uvY, uvWidth, uvHeight, x, y]`; the final bitmap placement is 2× with 0° rotation.

## Per-frame comparison

The table below reports the actual crop and local placement for each object. The same timeline geometry is used by all twelve source skins; the source bitmap artwork differs by skin.

### Standing attack

| SWF frame / label | swordStg: UV, x/y | swordWaveStg: UV, x/y |
|---|---|---|
| 6 `attackStart` | `[87,222,20,20]`, (29,-64) | `[44,222,42,20]`, (27,-52) |
| 7 `attack-2` | `[109,222,20,20]`, (27,-64) | `[44,244,42,20]`, (27,-52) |
| 8 `attack-3` | `[109,222,20,20]`, (27,-64) | `[44,244,42,20]`, (27,-52) |
| 9 `attack-4` | `[87,244,20,20]`, (15,-70) | `[44,244,42,20]`, (27,-52) |
| 10 `attack-5` | `[87,244,20,20]`, (15,-70) | `[44,244,42,20]`, (27,-52) |
| 11 `attackEnd` | raw placement remains; runtime removes it | raw placement remains; runtime removes it |

### Falling attack

| SWF frame / label | swordStg: UV, x/y | swordWaveStg: UV, x/y |
|---|---|---|
| 24 `fallAttackStart` | `[87,222,20,20]`, (23,-68) | `[44,222,42,20]`, (21,-56) |
| 25 `fallAttack-2` | `[109,222,20,20]`, (21,-68) | `[44,244,42,20]`, (21,-56) |
| 26 `fallAttack-3` | `[109,222,20,20]`, (21,-68) | `[44,244,42,20]`, (21,-56) |
| 27 `fallAttack-4` | `[87,244,20,20]`, (9,-74) | `[44,244,42,20]`, (21,-56) |
| 28 `fallAttack-5` | `[87,244,20,20]`, (9,-74) | `[44,244,42,20]`, (21,-56) |
| 29 `fallAttackEnd` | raw placement remains; runtime removes it | raw placement remains; runtime removes it |

### Crouching attack

| SWF frame / label | swordStg: UV, x/y | swordWaveStg: UV, x/y |
|---|---|---|
| 68 `crouchAttackStart` | `[87,222,20,20]`, (27,-54) | `[44,222,42,20]`, (25,-42) |
| 69 `crouchAttack-2` | `[109,222,20,20]`, (25,-54) | `[44,244,42,20]`, (25,-42) |
| 70 `crouchAttack-3` | `[109,222,20,20]`, (25,-54) | `[44,244,42,20]`, (25,-42) |
| 71 `crouchAttack-4` | `[87,244,20,20]`, (15,-60) | `[44,244,42,20]`, (25,-42) |
| 72 `crouchAttack-5` | `[87,244,20,20]`, (15,-60) | `[44,244,42,20]`, (25,-42) |
| 73 `crouchAttackEnd` | raw placement remains; runtime removes it | raw placement remains; runtime removes it |

## Skin-by-skin findings

The original BMD order is:

| Source index | Sheet | Skin |
|---:|---|---|
| 0 | `Ryu000` | Ryu NES |
| 1 | `Ryu001` | Ryu SNES |
| 2 | `Ryu002` | Ryu Game Boy |
| 3 | `Ryu003` | Haggle Man NES |
| 4 | `Ryu004` | Haggle Man SNES |
| 5 | `Ryu005` | Shadow (Final Fantasy VI) |
| 6 | `Ryu006` | Ryu X1 |
| 7 | `Ryu007` | Ryu Atari |
| 8 | `Ryu008` | Ryu Master System |
| 9 | `Ryu009` | Ryu Clone |
| 10 | `Ryu010` | Hayate |
| 11 | `Ryu011` | Kaede |

All twelve sheets share the same crop UVs and timeline transform geometry. Their sword/wave pixels and palette treatments differ. The original menu order in `Ryu.SKIN_ORDER` is `[0,1,2,8,6,7,9,10,11,5,3,4]`; the current curated web menu exposes a subset and maps its entries through `resolveSourceSkinNum()`.

## Both attack directions

The original character sets parent `scaleX = +1` when facing right and `scaleX = -1` when facing left. The sword layers are children of that same character hierarchy; the source does not define separate left-facing UVs or hand-authored left-facing sword offsets.

After `CustomMovieClip.draw()` applies `BMD_SCALE = 2`, the right-facing layer matrix is:

`[2, 0, 0, 2, x, y]`

Composing the original left-facing parent reflection produces:

`[-2, 0, 0, 2, -x, y]`

The bitmap UV rectangle remains unchanged. The renderer must mirror the complete child transform through the parent facing transform; it must not mirror the source UV rectangle or add a second direction-specific offset.

## Sword Extension visibility — corrected source parity

The original `removeObjsFromFrames()` documents `changeVisOnly = 0` as invisible and `1` as visible. Combining that behavior with `Ryu.setObjsToRemoveFromFrames()` and `setSwordVisibility()` yields:

- Without Sword Extension: `swordStg` is visible on `Start`, `-2`, `-3`, `-4`, and `-5`; `swordWaveStg` is hidden.
- With Sword Extension: both `swordStg` and `swordWaveStg` are visible on `Start`, `-2`, and `-3`; `swordStg` is hidden on `-4` and `-5`.
- On `End`, both objects are removed by the original `setObjsToRemoveFromFrames()` rules.

This exposed an inverted late-frame condition in the web port. `resolveVisibleLayersForClip()` now keeps the late `swordStg` frames only when Sword Extension is **not** active. Regression tests cover standing, falling, crouching, both upgrade states, and end labels.

## Validation boundary

This comparison is based on the compiled SWF's bitmap definitions, display-list matrices, mask bounds, and the original AS3 transform/visibility code. It is not an estimate from screenshots. The JSON manifest is the reproducible numeric record. The left-facing output is the exact parent-matrix composition of the right-facing source placement.
