# Progress report — 2026-12-05

## Sophia audio: recovery and runtime integration

Recovered the named Sophia hover, landing, and jump samples from the user-supplied 1.2.03 Trilogy SWF and integrated them into the extracted-SFX runtime path. The source cues are now selected at the original Sophia jump-start completion and ground/platform landing transitions. Hover is played as an idempotent Web Audio loop synchronized to Sophia's hover state and stopped on exit.

Files:
- `public/assets/extracted/sfx/SophiaHoverSnd.mp3`
- `public/assets/extracted/sfx/SophiaLandSnd.wav`
- `public/assets/extracted/sfx/SophiaJumpSnd.wav`
- `public/assets/extracted/sfx-manifest.json`
- `src/utils/audio.ts`
- `src/engine/physics.ts`

Detailed implementation and provenance: `docs/sophia-audio-integration-2026-12-05.md` and `docs/sophia-audio-recovery-2026-12-05.md`.

Version limitation remains: samples are genuine named cues from 1.2.03, but equivalence with 3.1.21 is unverified because that supplied SWF contains no embedded sound tags.

## Validation

- TypeScript lint passed.
- 8 test files / 382 tests passed.
- Production build passed (Vite still reports the existing >500 kB chunk warning).
- Manifest and file presence/hash checks passed.
- Actual browser playback and listening test remains pending.

## Next

1. User/browser verification of jump, landing, hover start/stop, pause, death, and character switching.
2. Compare with target-version audio if a 3.1.21 sound bank is found.
3. Continue the independent Sophia surface/animation parity audit; no claim of complete 1:1 parity is made.

## Sophia regression fixes — wheels, turn frames, hover loop

Three additional fixes were completed and pushed after the audio integration:

1. **Turn-frame transforms:** `SophiaBase.turnStart` uses a 180-degree rotation and negative Y scale in the extracted manifest. The Canvas renderer now applies bitmap transforms through translate/rotate/scale instead of negative `drawImage` dimensions. This corrects the actual Flash transform rather than applying a visual offset workaround. See `docs/sophia-turn-rendering-regression-2026-12-05.md`.
2. **Wheel stopping:** the original `AnimatedObject.updateLoc()` clamps velocity components below `vxMin`/`vyMin` to zero; Sophia sets the minimum to 5 on the relevant axes. The web port now mirrors Sophia’s axis-specific minimums: horizontal tangential velocity uses 5 px/s at all times (`vxMin`), while vertical tangential velocity uses 5 px/s only while attached to a wall (`vyMin`). Surface wheel animation uses the same 5 px/s eligibility threshold, preventing friction residue from animating wheels forever. See `docs/sophia-wheel-stop-regression-2026-12-05.md`.
3. **Hover-loop seam:** the decoded Sophia hover sample now receives a 40 ms tail-to-head crossfade before looping, removing the hard MP3 buffer boundary while retaining one persistent source node. See `docs/sophia-hover-loop-regression-2026-12-05.md`.

Validation after all three fixes: 9 test files / 385 tests passed; TypeScript check passed; production build passed (505.69 kB JS, 149.29 kB gzip; Vite's existing >500 kB warning remains); `git diff --check` passed. Browser visual comparison and actual hover-audio listening remain pending, so these fixes are not represented as completed manual parity certification.

Commits pushed to `gpt/web-port`: `51d2d46`, `9de09de`, `55c1460`, `78f3eec`, `4dc5ff3`.

GitHub Actions CI completed successfully for code commits `51d2d46` through `4dc5ff3` (runs 700–705).

## Sophia video review (additional work)

Reviewed the user recording `comportamiento sophia debug pickups.mp4`. The main visual defect was traced to mixed coordinate conventions in extracted bitmap layers: masked layers expose transformed bounds while direct bitmap placements expose matrix translation. Added explicit `transformOrigin` metadata to the asset extractor and matching rendering paths. This corrects Sophia's `turnStart` and ±90° wall-transition/vine-transition layers without changing direct bitmap placements.

The Sophia wheel audit added regressions for sub-threshold residual speed and for the wheel frame remaining frozen after the original friction brings Sophia to rest. The hover loop overlap changed from a 40 ms linear fade to an 80 ms equal-power crossfade to reduce the audible power dip at repeat boundaries. The asset extractor now preserves the three separately recovered Sophia audio entries when rebuilding its manifest.

Detailed findings: `docs/sophia-video-debug-2026-12-05.md`. Browser visual and listening verification remain outstanding; the 1.2.03 provenance of the recovered Sophia sounds is not proof of equivalence with 3.1.21.
