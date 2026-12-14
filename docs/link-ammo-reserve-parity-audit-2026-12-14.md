# Link independent ammunition reserves — 2026-12-14

## Original source contract

Pinned original source: Jay Pavlina's SMB Crossover repository, revision `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`.

In `src/com/smbc/characters/Link.as` (blob `4d34976a423883328429d724aad4f018d70d4c51`):

- `AMMO_ARR` declares independent reserves: bombs start at 3 with capacity 20; bow arrows start at 10 with capacity 20.
- `AMMO_DEPLETION_ARR` charges one unit for each bomb and one for each arrow.
- `updAmmoMax()` raises bomb capacity to 40 while `LINK_BOMB_BAG` is active, and arrow capacity to 40 while `LINK_QUIVER` is active.
- The same class's `updDrops()` selects bomb-only, arrow-only, or combined drop tables according to active upgrades and classic mode. This audit does not implement those drop tables.

The relevant declarations are around lines 132–136; the capacity update is around lines 1355–1364.

## Port change

The previous port used the shared `HeroEntity.ammo` value for both Link's bombs and arrows, and charged two units for a bomb. This contradicted the original data.

The port now has separate `linkBombAmmo` / `linkArrowAmmo` values and corresponding maximum-capacity fields. New Link entities start at 3/20 bombs and 10/20 arrows. The reserves are carried when rebuilding the next level for the same character. Bomb and bow firing debit only their own reserve, at one unit per shot. The HUD displays both counts.

Files changed:

- `src/types.ts` — typed Link reserve fields.
- `src/engine/levels.ts` — source-backed initial values and same-character carry-over.
- `src/engine/combat.ts` — independent reserve spending and corrected bomb cost.
- `src/engine/renderer.ts` — separate Link reserve display.
- `src/__tests__/physicsCollision.test.ts` — initialization, carry-over, independent spending, and empty-reserve regressions.

## Explicit remaining gaps

- Bomb Bag and Quiver pickups now raise their respective capacities to 40, and the expanded caps carry across level rebuilds.
- Regular bomb/arrow ammo pickups now add two units to the matching reserve; bomb ammo also unlocks the bomb weapon when needed.
- Generic enemy drops, dynamic classic-mode drop-table transitions, and the shared random-drop pipeline remain unimplemented.
- The legacy shared `ammo` field remains for characters not yet migrated. It is not used to spend Link bombs or arrows.

## Verification

Executed locally on Windows with Bun:

- `bun run test -- src/__tests__/physicsCollision.test.ts` — 288 passed.
- `bun run test` — 564 passed across 16 files.
- `bun run lint` — passed.
- `bun run build` — passed; existing bundle-size warning remains.
- `git diff --check` — passed.

No original AS3 source was modified. Manual comparison in the browser against the Flash original remains pending.

## Follow-up: regular ammo pickups and capacity upgrades

The subsequent pickup-dispatch change wires Link's Bomb Bag/Quiver upgrades and regular bomb/arrow ammo pickups to the independent reserves. Bomb and arrow pickups each add two units, capped by their own reserve maximum. Bomb ammo also unlocks the bomb weapon when required.
