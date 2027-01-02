# Mega Man default keyboard controls parity — 2027-01-02

## Finding

The project default keyboard mapping in `src/engine/menuState.ts` had Jump on `KeyX` and Attack on `KeyZ`. The original game's default controls, confirmed during the Flash reference session, are the opposite: **X attacks and Z jumps**.

## Change

- Set the default `attack` mapping to `KeyX`.
- Set the default `jump` mapping to `KeyZ`.
- Added an input unit test asserting both mappings and their resulting `InputSnapshot` actions.

This changes only the default mapping. User-configured mappings remain user-configurable and are not rewritten here.

## Verification

- `bun run test -- src/__tests__/input.test.ts`: passed, 1 file / 3 tests.
- `bun run lint`: passed (`tsc --noEmit`).
- `git diff --check`: passed.

## Flash capture note

The OBS capture `test-results/megaman-default-x-2027-01-02/` contains 40 frames. Sampled frames show Mega Man idle throughout; no projectile or shoot pose is visible. The capture is therefore inconclusive as an attack reference and is not treated as evidence of successful or failed X input. `test-results/` is local/ignored and is not committed.
