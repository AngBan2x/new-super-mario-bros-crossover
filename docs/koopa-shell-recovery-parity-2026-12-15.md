# Koopa shell recovery parity — 2026-12-15

## Source behavior

`src/com/smbc/enemies/KoopaGreen.as` defines three sequential one-shot timers when a Koopa enters its shell:

- 3,800 ms: begin showing the legs.
- 900 ms: enable the intermediate shell-kick score window.
- 250 ms: finish the final score window and resume walking.

The total shell recovery is 4,950 ms. Kicking the shell resets all three timers. The same shell entry path is used for stomp and block-bounce transitions; damage-driven shell entry is handled by the source `takeDamage` threshold path and also calls `enterShell()`.

## Port change

- Stomped Koopa recovery changed from 6.0 seconds to 4.95 seconds in `src/engine/enemies.ts`.
- Block-bounce recovery in `src/engine/physics.ts` was already 4.95 seconds and remains unchanged.
- Added a focused regression test in `src/__tests__/physicsCollision.test.ts` asserting the stomped shell state, shell hitbox height and exact recovery duration.

## Scope and remaining parity gaps

This change aligns the total recovery duration only. The port still does not reproduce the original intermediate leg animation / score windows as separate timed phases, nor the damage-driven Koopa health thresholds (900 / 600 / 200 source health). Those depend on the coordinated attack-damage and enemy-health migration and must not be approximated by changing arbitrary current HP values. Beetle currently shares the port shell timer path, although the inspected source timer contract here is specifically Koopa; Beetle-specific source parity requires its own audit before sharing this behavior is considered correct.

## Verification

- `bun run test`: 627 tests passed across 22 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed.
- No Playwright E2E run was performed for this isolated timer correction.
- `git diff --check`: to be recorded after final diff review.

No AS3 source, proprietary assets, or original game files were modified.
