# Sophia audio integration — 2026-12-05

## Integrated cues

The three recovered samples from the user-supplied 1.2.03 Trilogy SWF are installed in `public/assets/extracted/sfx/` and registered in `public/assets/extracted/sfx-manifest.json`:

- `SophiaJumpSnd.wav` → `sophiaJump`, one-shot at the end of Sophia's original 60 ms jump-start delay.
- `SophiaLandSnd.wav` → `sophiaLand`, one-shot on the airborne-to-ground/platform landing transition.
- `SophiaHoverSnd.mp3` → `sophiaHover`, looping source synchronized with `p.sophiaHovering`.

The loop API is idempotent: repeated physics ticks do not restart an active loop. It stops the source when hover ends, the sound is disabled, or global loop cleanup runs. Audio decoding remains part of the existing extracted-SFX preload path and Web Audio unlock policy.

## Source fidelity

The cue symbols and their classifications are corroborated by `src/com/smbc/sound/SoundInfo.as`: hover is a `LoopingSoundEffect`; jump and land are `SoundEffect` one-shots. The corresponding calls are present in `src/com/smbc/characters/Sophia.as`.

**Version limitation:** all three audio samples are recovered from the supplied 1.2.03 compiled SWF. The supplied 3.1.21 SWF has no `DefineSound` tags, so the samples are authentic named Sophia effects but their equivalence to the 3.1.21 target is not established. Keep that provenance explicit; do not claim full-version audio parity.

## Validation

- TypeScript: `npm run lint` passed.
- Unit tests: 8 files, 382 tests passed.
- Production build: `npm run build` passed. Existing Vite chunk-size warning remains (bundle about 505 kB).
- Asset manifest JSON parsed; all three referenced files exist and their SHA-256 hashes match the extraction report.
- Browser playback/volume/loop listening test is still pending.

The generated `public/assets/` tree is ignored by the repository's existing `.gitignore`; the three required sample files and the updated SFX manifest must therefore be explicitly force-added so deployments receive the integrated cues.
