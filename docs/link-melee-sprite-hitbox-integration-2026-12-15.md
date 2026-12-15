# Link melee and extracted sprite hitbox integration — 2026-12-15

## Original source contract

The read-only AS3 `HitTester.hTest()` performs the ordinary `animObjHitTest()`, then runs `multipleHRectHitTest()` when either AnimatedObject has a `hRect2` and the other object is not Ground.

- The ordinary attack check compares a Character's `ahRect` world bounds against the other object's primary `hRect` and calls `landAttack()` when `checkAtkRect` is active.
- The secondary pass separately compares `ahRect` against `hRect2`. It also performs the secondary rectangle's neutral/stomp contact checks.
- KoopaGreen returns from the secondary pass after its attack-rectangle check.
- The original rectangles are children of the current MovieClip frame and use the same facing/scale transform as the rendered object.
- The original `Link` clip's `ARect` changes with pose: ground sword, up thrust and down thrust have different local bounds.

The implementation below is intentionally limited to Link's sword path and the five enemy clips for which the manifest contains source-authored secondary rectangles.

## Implemented

- Added `aRect` to the typed `SpriteFrame` manifest contract.
- Added reusable world-space rectangle transforms that mirror local X bounds for left-facing objects and apply the renderer's upside-down Y pivot.
- Added current-frame selection for Bowser, BowserFake, KoopaGreen, KoopaRed and HammerBro, matching the frame selection in `drawEnemy()`.
- Link's sword attack now reads the selected `Link` frame's `aRect` (ground, up-thrust or down-thrust) and checks it against the current enemy frame's extracted `hRect` and `hRect2` for those five clips.
- If extracted frame data is unavailable, Link retains the existing melee AABB fallback. Other enemy kinds retain their existing collision path.
- Added deterministic tests for facing, vertical flip, edge-inclusive overlap, Link ground/down-thrust attack rectangles, Koopa primary/secondary frame rectangles and enemy frame selection.

## Verification

- `bun test ./src/__tests__/spritehitboxes.test.ts`: 8/8 passed.
- `bun run test`: 20 files, 612/612 passed.
- `bun run lint`: passed.
- `bun run build`: passed; Vite's existing main-chunk-size advisory remains.
- `bun run extract:check`: passed; 573 images, 189 clips, 23 sounds, 3 campaigns.
- `bun run test:e2e`: 7/7 passed locally with extracted original assets, including audio warning transitions and the SMB 6-2 pipe round trip.
- GitHub Actions [run 49609114972](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49609114972) passed on exact HEAD `c859b01c73b5e1d3695bb2ce4d66fa456f15c945`: 607 unit tests passed / 5 original-asset tests skipped; hosted Playwright smoke tests 3 passed / 4 original-media tests skipped.

## Remaining parity gaps

- The port does not yet model the full original `checkAtkRect`/ `landAttack` lifecycle or the original per-object `HT_ENEMY`/`HT_CHARACTER` registration rules. In particular, Koopa shell and HammerBro airborne category transitions are not implemented by this slice.
- Link's current primary melee path still uses a legacy AABB for enemies outside the five source-rect clips, and its tile-breaking path still uses the existing melee box.
- Simon and Ryu melee are not implemented yet. Their original ahRect values are code-defined in AS3 (Simon HIT_BOX_VEC, Ryu A_RECT_*) rather than the extracted SWF aRect; see [Simon/Ryu melee source audit](./simon-ryu-melee-hitbox-source-audit-2026-12-15.md).
- `SecondaryHRect` previous-frame bounds/swept collision are not stored or resolved yet.
- RyuProjectile's direct `Enemy.hRect2` path and its `MIN_HIT_DELAY_TMR` remain unported.
- No original-versus-port manual playtest has been performed for these new hitbox interactions. Automated tests verify transforms and selected source metadata, not full gameplay parity.
