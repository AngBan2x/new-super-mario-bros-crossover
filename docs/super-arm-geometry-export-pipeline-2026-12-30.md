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
