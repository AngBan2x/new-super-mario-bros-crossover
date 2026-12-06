# Progress report — 2026-12-06

## Sophia walls, hover audio and fuel HUD

Reviewed the new 30.65-second wall recording and confirmed a one-based Flash vs zero-based web frame indexing error in the Sophia hover meter: zero fuel now renders manifest frame 0, not frame 1. Added regressions.

The user's precise symmetric wall repros exposed an incorrect facing gate: after remapping, physical Up on a left wall and physical Down on a right wall are tangent movement, not movement into the wall. Removed that gate from held-facing updates and replaced the old misleading test with both repro combinations. No acceleration, friction, or collision constants changed.

The hover audio remains under investigation. The web player already uses a single native looping AudioBufferSourceNode; the loop seam overlap was lengthened from 80 ms to 160 ms to soften the remaining sample seam. The original cue was recovered from archive 1.2.03; equivalence to 3.1.21 and subjective continuity in-browser remain unverified. Details: `docs/sophia-video-debug-2026-12-06.md`.

## Validation

- Full Vitest suite: 389 passed across 9 files.
- TypeScript lint (`tsc --noEmit`): passed.
- Production build: passed; existing Vite warning remains for the 505.97 kB main JS chunk.
- `git diff --check`: passed.
