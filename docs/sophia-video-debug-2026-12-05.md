# Sophia video debug — 2026-12-05

## Source reviewed

User-provided recording: `comportamiento sophia debug pickups.mp4` (approximately 64.8 seconds). The recording was inspected as a frame sequence and its audio stream was extracted for signal-level review. No claim of browser-side playback verification is made here.

## Findings and corrections

### 1. Turn frames and tile transitions: transformed bounds were treated as matrix origins

The extraction code emits two different coordinate conventions for bitmap layers:

- `SkinMask`-clipped layers store `x/y` as the top-left of the already transformed axis-aligned bounds.
- Direct bitmap placements store `x/y` as the actual matrix translation.

`drawSpriteLayer()` previously treated both conventions as matrix translations. This displaced mirrored and rotated `SkinMask` layers. It affects the exact Sophia resources visible in the recording:

- `SophiaBase.turnStart`: rotation 180°, `scaleY = -1`, bounds `x=-40`, `y=-66`.
- `Sophia.wallTrans-6/-7/End`: rotation -90°.
- `Sophia.wallTransInv-4..End`: rotation 90°.
- The same transform class also occurs in Sophia's vine transition frames.

The extractor now writes `transformOrigin: "bounds"` for masked layers and `transformOrigin: "matrix"` for direct bitmap placements. The renderer uses the source center and the transformed AABB dimensions for the former, while retaining the original matrix-translation path for the latter. This fixes the origin error instead of adding hand-tuned offsets to individual Sophia frames.

### 2. Wheel stopping

The current Sophia movement model uses the original exponential ground friction (`0.001`) and the original minimum tangential speed threshold (`5 px/s`). The wheel animation freezes below that threshold and preserves the current MovieClip frame, matching `stopWheelAnimation()` rather than rewinding the wheels.

The recording prompted an additional long-run regression: start at 185 px/s with no directional input, allow friction to settle, and verify that the wheel frame remains unchanged for subsequent simulation ticks. A second test checks the sub-threshold residual-speed boundary directly. No new physics constant was introduced because the original friction and minimum-speed values were already present.

### 3. Hover audio loop

The loop preparation previously used a linear crossfade over 40 ms. With two uncorrelated portions of a sound, the linear midpoint has lower combined power, which can be perceived as a dip at each repeat. It now uses an 80 ms equal-power cosine/sine crossfade. The first and last loop samples remain adjacent in the source sequence, and the prepared buffer is still played by one idempotent looping source rather than restarted on every physics tick.

The three Sophia cues remain sourced from the recovered 1.2.03 archive. Their equivalence to the 3.1.21 sound library is still unverified. The extraction script now preserves these separately recovered entries when regenerating the 3.1.21 asset manifest, provided the versioned audio files are present.

## Regression coverage

- Masked 180°/negative-scale frame bounds (`SophiaBase.turnStart`).
- Masked ±90° wall-transition bounds (`wallTrans` and `wallTransInv`).
- Direct bitmap matrix-origin behavior remains unchanged.
- Equal-power loop overlap and boundary continuity.
- Sophia wheels freeze below 5 px/s and remain frozen after friction brings a moving Sophia to rest.

## Validation and limits

- Full Vitest suite: passed, 389/389 tests across 9 files.
- TypeScript/lint: passed.
- Production build: passed; bundle 506.07 kB (149.41 kB gzip), with Vite's existing >500 kB warning.
- Asset extractor validation: passed; 573 images, 189 clips, 15 sound entries, 3 campaigns.
- `git diff --check`: passed.
- Browser visual comparison and listening test: not yet performed. The user should verify the turn frames, both wall-transition directions, wheel stop, and hover repeat in the running game.
