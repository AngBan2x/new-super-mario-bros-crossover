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

## Next Super Arm implementation gate

Use the extracted stand/throw transforms and source arm-layer bounds to replace the port's fixed launch offsets with a shared world-space carried-item position calculation. Preserve the original ordering: the projectile snapshots the carried block's current position before carry state is cleared and before the throw pose is applied. Validate both facing directions and separately inspect Bass before claiming complete parity. Do not infer unexported transforms or mirror offsets without verifying the renderer's coordinate convention.

## Runtime parity audit — 2026-12-30

Inspected the current port implementation in `src/engine/renderer.ts`, `src/engine/combat.ts`, and `src/__tests__/superarmcombat.test.ts` against the metadata artifact and the previously verified ActionScript call order.

| Case | Evidence in current port | Result |
|---|---|---|
| Carried Brick render origin | Renderer derives the Brick draw point from the active `MegaMan` parent frame's `MegaManArm` subclip transform and the `MegaManArm/superArm` layer height. | Geometry-aware rendering exists for MegaMan parent frames. |
| Projectile spawn origin | Combat still assigns `x = p.x + facing * 22` and `y = p.y - p.height * 0.68`. | **Not at parity**: launch origin is independent of the rendered carried Brick position. |
| Spawn before carry clear / throw pose | Combat pushes the projectile before clearing `superArmCarry`; the render throw pose is subsequently driven by the shooting timer. | Ordering is consistent with the source sequence; position snapshot remains wrong/unverified. |
| Left-facing launch | Combat mirrors the fixed X offset with `facing`; renderer applies its own arm/subclip transform and facing handling. | **Not validated**: no test compares the projectile origin to the rendered Brick in either direction. |
| Stand / walk / jump MegaMan poses | Artifact records different source arm transforms, including stand `(9,-23)`, walk offsets, and jump `(8,-27)`; renderer selects parent labels at runtime. | **Not at parity**: combat ignores pose-specific geometry. |
| Bass poses | Export artifact scope is explicitly MegaMan and MegaManArm only; no Bass parent-clip transforms are present. | **Not validated**; no Bass parity claim is supported by this artifact. |

Existing `superarmcombat.test.ts` covers projectile existence, velocity/damage/size, energy spending, insufficient energy, and the Rush Coil carry exception. It does not assert spawn coordinates, rendered-vs-projectile alignment, facing symmetry, pose-specific origins, or the pre-pose position snapshot.

The CI run triggered by the preceding documentation commit (#1525, run ID `52773893817`) has completed the Vitest suite, TypeScript type-check, and production build successfully. The Playwright browser smoke step was still running at the time of this audit; therefore the complete CI result is not yet claimed here.

### Required next validation gate

Before changing offsets, extract/verify the source coordinate convention that maps the carried Brick's display registration point to the projectile entity's center. Then add a shared pure world-space position helper used by renderer and combat, with tests asserting exact equality for each supported MegaMan pose and both facings. Extend the metadata exporter to include Bass parent-clip transforms from the original manifest before asserting Bass parity. Keep the projectile position snapshot before carry removal and before throw-pose mutation.
