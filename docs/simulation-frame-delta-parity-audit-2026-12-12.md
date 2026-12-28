# Simulation frame-delta cap parity audit - 2026-12-12

## Finding

**Observed in source:** `src/com/smbc/level/Level.as` declares `DT_MAX = .045` and clamps the measured frame delta to that maximum in the level update loop (`if (dt > DT_MAX) dt = DT_MAX`).

**Observed in the web port before this change:** `src/components/GameCanvas.tsx` clamped the requestAnimationFrame delta to `0.05` seconds.

The web port therefore allowed a simulation step up to 50 ms, while the original Level loop capped it at 45 ms. At the cap, 50 ms advances 11.1% more simulated time than 45 ms. This affects every subsystem driven by the shared frame delta during stalls, including player physics, enemies, projectiles, platforms, timers and effects.

## Change

`GameCanvas.tsx` now uses the source-aligned `MAX_FRAME_DT = 0.045` constant for the requestAnimationFrame simulation delta. The existing lower bound, normal frame cadence, fixed debug step (1/60 s), and title-demo-specific cap are unchanged.

## Scope and limits

This aligns the level simulation's maximum frame delta with `Level.as`; it does not establish complete timing parity for every AS3 object. The original source itself notes that other elements such as MessageBox have separately configured maxima. No collision algorithm, movement speed, gravity, or gameplay timer value was changed.

## Verification

- `bun run test`: passed, 494 tests across 16 files.\n- `bun run lint`: passed (`tsc --noEmit`).\n- `bun run build`: passed; Vite emitted the existing 568.81 kB chunk-size warning.\n- `git diff --check`: passed.\n\nBrowser comparison under a deliberately stalled frame remains a manual follow-up; normal 60 Hz play is unaffected by this cap change.