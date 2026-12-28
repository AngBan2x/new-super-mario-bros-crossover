# Sophia turn-frame rendering regression — 2026-12-05

## Finding

The extracted sprite manifest defines `SophiaBase.turnStart` with `rotation: 180`, `scaleX: 1`, and `scaleY: -1` (bitmap origin `x=-40`, `y=-66`). The renderer previously encoded layer scales by multiplying destination width/height passed to `CanvasRenderingContext2D.drawImage`. A negative destination dimension is not a pixel reflection in Canvas, so this did not reproduce the Flash bitmap transform used by the original intermediate turn frame.

## Correction

`drawSpriteLayer()` now applies the Flash layer matrix in order: translate to the layer origin, rotate, then scale; it draws the bitmap using positive destination dimensions. Untransformed layers retain the previous integer-position path. This also corrects other extracted bitmap layers that use negative scale values, rather than introducing a Sophia-only positional offset.

## Regression coverage

`rendererSprites.test.ts` verifies the exact `turnStart` transform sequence and positive destination dimensions. Full test suite: 9 files, 385 tests passing; TypeScript and production build passed. The build retains the existing Vite warning for a minified chunk above 500 kB.

Browser comparison against the original SWF remains necessary to certify visual parity.
