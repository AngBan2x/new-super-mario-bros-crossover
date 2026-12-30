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

The existing original extraction run #4 succeeded before these workflow changes. The new exporter and artifact path have **not yet been executed by GitHub Actions**; do not treat the new output as verified until a new extraction workflow run passes its unit tests and uploads the geometry-only artifact.

## Next Super Arm implementation gate

Inspect the new JSON artifact and compare its exact source frame/subclip transforms against the renderer and launch path. Only then change the projectile origin. Required checks include all source parent frames carrying MegaManArm, the source `superArm` arm-layer bounds, Mega Man and Bass runtime pose selection, and both facing directions. Do not infer left-facing coordinates by guessing or apply a pose-independent offset.
