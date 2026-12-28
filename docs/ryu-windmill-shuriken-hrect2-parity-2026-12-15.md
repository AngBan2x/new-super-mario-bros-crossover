# Ryu Windmill Shuriken `hRect2` parity — 2026-12-15

## Original source contract

Static inspection of the read-only AS3 establishes:

- `RyuProjectile.windmillShuriken()` adds `PR_PASSTHROUGH_ALWAYS`; the ordinary shuriken does not use this path.
- `RyuProjectile.hitAttackableObject()` maintains current-frame and previous-frame hit dictionaries (`C_HIT_DCT` / `L_HIT_DCT`). An object already contacted on the immediately preceding update is not damaged again while contact remains continuous.
- For an `Enemy` with `hRect2`, the method checks `Enemy.MIN_HIT_DELAY_TMR`. If it is running, it returns; otherwise it starts the timer and calls `confirmedHitProj()`.
- `Enemy.MIN_HIT_DELAY_TMR` is 250 ms for Ryu and 350 ms for Link. Its completion handler resets the timer.
- `Projectile.updateObj()` rolls the current hit dictionary into the previous-frame dictionary and clears the current dictionary. This makes a later re-entry eligible for another hit, subject to the enemy cooldown.
- The extracted `RyuProjectile` windmill frame has `hRect=[-10.45,-10.5,20.9,21]`.

## Implemented

- Added optional `EnemyEntity.ryuHitDelayTimer` and decremented it on simulation updates.
- Windmill Shuriken now uses the extracted 20.9×21 source projectile hit rectangle when the clip metadata is available.
- For Bowser, BowserFake, KoopaGreen, KoopaRed and HammerBro, projectile overlap uses the frame-selected extracted enemy `hRect` and `hRect2`; unsupported/missing metadata retains the prior AABB fallback.
- Windmill Shuriken's `hitIds` now represent previous-frame contact only. They are rebuilt every update, so continuous overlap does not repeatedly damage, but leaving and re-entering contact can.
- An enemy with a source secondary rectangle starts the 250 ms Ryu cooldown on contact. Re-entry while the cooldown runs is suppressed; the projectile must leave contact again before a later eligible hit.
- Added an integration regression that exercises the real `updateProjectiles()` and `updateEnemiesAndHazards()` paths: first hit, continuous-overlap suppression, early re-entry suppression, cooldown expiry and successful re-entry.

## Verification

- Targeted Ryu windmill integration regression: passed.
- `bun run test`: 20 files, 615/615 passed.
- `bun run lint`: passed.
- `bun run build`: passed; existing Vite main-chunk-size advisory remains.
- `bun run extract:check`: passed; 573 images, 189 clips, 23 sounds, 3 campaigns.
- `bun run test:e2e`: 7/7 passed locally with original assets, including GME signal/sample-rate validation, NES/SNES warning transitions, SMB 6-2 pipe round trip and gameplay smoke tests.
- GitHub Actions [run 49614477489](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49614477489) passed on exact HEAD `171b0bbc1975091bcff3bb0d1d6557155feadcfa`: 610 unit tests passed / 5 original-asset tests skipped; hosted Playwright smoke tests 3 passed / 4 original-media tests skipped.

## Remaining gaps

- `Enemy.as` configures the same timer to 350 ms when Link is selected, but the only source references that check/start it are in `RyuProjectile.as`. Whether any Link gameplay path actually uses this configured value remains unresolved; it should not be ported speculatively.
- Full original hit-test category registration and all primary/secondary rectangle paths for enemy kinds without the current frame selectors remain incomplete.
- Ryu's non-windmill projectiles retain their existing collision path; only the source `PR_PASSTHROUGH_ALWAYS` windmill-shuriken route is covered here.
- Stopwatch interaction and timer behavior have not been compared manually against the original.
- No original-versus-port manual gameplay acceptance has been performed for this projectile.
