# Sophia carry fixture discriminator — 2026-12-22

## CI finding

CI run 1076 failed in `levelData.test.ts`: the test supplied a partial previous hero with viewed-upgrade IDs but omitted its `type`.

## Correction

The fixture now identifies the previous hero as Sophia. This matches the runtime carry contract: Sophia-only viewed state is preserved only when reconstructing the same character. The production guard remains unchanged.

## Validation

The focused regression is part of the full CI workflow; no release or deployment is authorized.
