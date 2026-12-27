# Ryu source-sheet pipeline integration — 2026-12-27

## Scope

The original executable contains 12 Ryu-family `BmdInfo` sheets (`Ryu000`–`Ryu011`). The standard SWF extractor already writes every `BmdInfo_*` bitmap to `public/assets/extracted/images/` and indexes it in `assets-manifest.json`; the runtime selects the matching sheet through the existing `bmdPrefix: Ryu` mapping and `resolveSourceSkinNum()`.

This change makes those existing pipeline steps explicit and fail-fast for Ryu:

- Extraction now validates all 12 named Ryu sheets against the committed source manifest.
- It verifies the Ryu clip labels and both `swordStg` / `swordWaveStg` layer crops and placements for all 18 stand/fall/crouch poses.
- `npm run extract:check` repeats those checks and fails if a source sheet, label, layer, crop, or transform is missing or changed.
- The runtime preloads `Ryu000` with the other core sheets; alternate skins continue to use the existing on-demand image cache.

The PNGs remain generated extraction output under `public/assets/extracted/`; the original executable/SWF remains the source of truth. Do not hand-edit or separately duplicate the extracted sheets.

## Geometry contract (unchanged)

The reference tuples in `docs/data/ryu-sword-frame-manifest.json` are `[uvX, uvY, uvWidth, uvHeight, x, y]`. The extractor stores the source SWF layer's unit scale (`scaleX=1`, `scaleY=1`) and the web renderer's `drawSpriteLayer()` applies the established 2× destination size. This is equivalent to the verified effective source transform `[2,0,0,2,x,y]`; multiplying the stored scale by two as well would incorrectly render at 4×.

Facing remains owned by the parent Ryu draw call: right uses the normal orientation and left uses `facing=-1`. The extractor and renderer changes do not modify any reference x/y, UV, scale, rotation, parent-facing, or Sword Extension visibility values.

## Verification

Run with the authentic original executable or SWF and the three campaign XML source files present:

```sh
npm run extract -- /path/to/supermariobroscrossover.exe
npm run extract:check
npm test -- --run
npm run lint
npm run build
npm run test:e2e
```

The extraction check is the pixel-source geometry gate: it compares the extracted runtime clip against the committed original-source manifest, including both sword layers on every audited frame. Browser screenshot comparison still requires the generated assets to be present and the browser smoke/e2e environment to run; a successful static geometry check alone is not reported as a screenshot-level pixel-diff pass.
