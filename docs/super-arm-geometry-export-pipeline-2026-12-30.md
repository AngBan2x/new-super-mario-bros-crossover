# Super Arm source geometry export pipeline — 2026-12-30

## Purpose

Make the original Super Arm launch-origin investigation reproducible without committing or publishing copyrighted game media. The extraction workflow now emits a small JSON artifact containing only source timeline labels, MegaManArm subclip transforms, and the Super Arm layer transform/bounds metadata.

## Visual CI changes

Repository: `AngBan2x/new-super-mario-bros-crossover-visual-ci`, branch `main`.

- `scripts/export_super_arm_geometry.py` reads the locally extracted `sprites-manifest.json` and writes `super-arm-geometry.json`.
- `scripts/test_super_arm_geometry.py` covers successful metadata extraction and missing-source-data failures.
- `.github/workflows/original-asset-extraction.yml` runs the unit tests, exports the metadata after original asset validation, preserves it at `C:\SMBC-Original\extracted\latest\super-arm-geometry.json`, and uploads only that JSON as a 14-day workflow artifact.
- The full sprites manifest, SWF, bitmap sheets, audio, and other original media are not uploaded by this new artifact step.

Commits:
- `bc3f87a` — add metadata-only exporter.
- `583f8c5` — add exporter unit tests.
- `271eb99` — wire the exporter and artifact upload into extraction workflow.

## Validation status

The first three attempts exposed workflow wiring issues (test discovery against the wrong checkout, then a missing workflow-repository checkout, then an unset staging-path input). These were corrected by placing the exporter and its tests in the game repository and using an explicit default for the staging path.

- Run #10 (`52773516270`, commit `946f717`) completed successfully on the self-hosted Windows runner.
- All 13 workflow steps passed, including the exporter tests, EXE hash verification, original asset extraction, validation, geometry export, preservation, and artifact upload.
- Artifact: `super-arm-source-geometry-52773516270`, 1,095-byte ZIP containing only `super-arm-geometry.json` (11,533 bytes), SHA-256 `d243bacdf9669dd5f5d3fe55110f2377886cd048bcb9f35d012584057770ca28`.
- The original EXE remained local; no original media was uploaded.

## Extracted source facts

- `MegaMan` source label `stand` is frame 2; its `MegaManArm` subclip transform is `(x=9, y=-23, scaleX=1, scaleY=1, rotation=0)`.
- `MegaMan` source label `throw` is frame 4; its `MegaManArm` subclip transform is `(x=15, y=-25, scaleX=1, scaleY=1, rotation=0)`.
- `MegaManArm` source label `superArm` is frame 3. Its only exported layer is `skin`, with UV bounds `[307,187,17,17]`, transform `(x=-6, y=-24, scaleX=1, scaleY=1, rotation=0)`, and `runtimeCurrentMaxLayerHeight=34`.
- The export currently contains Mega Man parent-clip transforms only. It does not establish Bass-specific pose transforms or left-facing runtime behavior; those remain separate validation requirements.

## Runtime implementation — 2026-12-30

The fixed combat launch offsets have been removed. The renderer and combat now use the same functions in `src/engine/superArm.ts`:

- `getSuperArmParentFrameLabel()` resolves the same current parent pose for both paths.
- `getSuperArmCarriedBrickPosition()` applies the original `MegaManBase.finalCheck()` transform:
  `x = player.x - TILE_SIZE/2 + (abs(arm.x) + 4) * facing`
  and
  `y = player.y - abs(arm.y) - armHeight - TILE_SIZE + 10`.
- `getSuperArmProjectileCenter()` converts the carried Brick draw origin to the projectile entity's center, matching the projectile renderer's `x - width/2`, `y - height/2` convention for its 32×32 Brick.
- Combat reads the active parent frame's `MegaManArm` transform and the `superArm` layer height, snapshots the projectile position, and only then clears `superArmCarry` and starts the shooting animation. If required source geometry is unavailable, it does not spend energy or create a projectile using a guessed fallback.

## Runtime regression coverage

Added/extended:

- `src/__tests__/superarmposition.test.ts`: source pose-label selection, exact stand/walk/jump/jump-shoot geometry, mirrored X transform, and conversion from Brick draw origin to projectile center.
- `src/__tests__/superarmcombat.test.ts`: launch alignment for both facings across stand, walk-1, walk-2, jump, and jumpShoot; also verifies the source pose is sampled before the throw timer is set, while retaining energy and Rush Coil regressions.
- `src/__tests__/classicMegaManControls.test.ts`: supplies extracted-geometry fixtures for the Classic secondary-button launch paths.

The regression fixtures use the source metadata values from the verified artifact, not hand-estimated offsets. The runtime tests mock the manifest frames because the original media manifest is not committed to the repository.

## Current validation and remaining scope

CI run #52778626718 for commit `ac1a27186000062396e124bca5543e325c8782c0` has passed Vitest (all 44 files; 1,248 tests total, 5 skipped), TypeScript type-check, and production build. Playwright browser smoke tests were still running when this document was updated.

**Mega Man:** the tested source parent poses now share the same world-space transform for rendering and launch. The extraction artifact documents the exact MegaMan source values used by the fixtures.

**Bass:** still not certified. The artifact contains no Bass-specific parent timeline. The current port routes Bass through the same `MegaMan` clip, but that implementation detail does not prove original Bass parity. Export and compare the original Bass timeline before closing this part of the gap.

**Visual proof:** the current CI smoke test is a browser-level regression gate, not a pixel-diff against the original Flash runtime. Exact visual comparison of carried Brick and launched Brick remains a separate verification task.
