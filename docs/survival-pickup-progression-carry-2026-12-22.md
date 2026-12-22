# Survival pickup progression carry — 2026-12-22

## Change

- The canonical direct-pickup ID snapshot now survives both ordinary death/reload and same-character stage reconstruction.
- Both carry builders clone the array, preventing later mutations from changing an already-created carry snapshot.
- `createHeroEntity` gates the field by matching character ID, so switching characters starts with an empty snapshot.

## Verification

- Carry tests cover death, reconstruction, snapshot isolation, and character switching.
- This carries only obtained direct-pickup IDs. Full `available`, `viewed`, and tier state is still not connected, so damage-loss and restoration remain gated.
