# Original asset extraction verification — 2026-12-30

## Run evidence

- Visual CI repository: `AngBan2x/new-super-mario-bros-crossover-visual-ci`
- Workflow run: [#4 / 52770833274](https://github.com/AngBan2x/new-super-mario-bros-crossover-visual-ci/actions/runs/52770833274)
- Result: `success`
- Runner: `DESKTOP-LH1IC4G` (Windows self-hosted)
- Game repository checkout: `AngBan2x/new-super-mario-bros-crossover`, ref `gpt/web-port`
- Preserved output: `C:\SMBC-Original\extracted\latest`
- Original executable SHA-256 reported by the workflow: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`

## Verified extraction

The completed job reports:

- 573 bitmap sheets / PNG assets (574 PNG files including the additional extracted image).
- 189 MovieClip sprite timelines.
- 23 sound manifest entries and 23 extracted audio files.
- 436 original music resources: 20 GBS, 1 KSS, 30 NSF, 10 NSFE, 4 SAP and 371 SPC.
- Music catalog: 83 games, 436 resources and 1,601 song entries (1,585 linked to resources).
- Campaign indexes: SMB 33 levels / 62 areas; Lost Levels 52 / 110; Special 32 / 74.
- Asset validation passed: 573 images, 189 clips, 23 sounds and 3 campaigns.
- The workflow did not upload original media or publish a workflow artifact.

## Super Arm follow-up

The extraction run proves that the original assets were extracted and preserved on the runner machine. It does **not** expose the relevant `MegaMan` and `MegaManArm` frame metadata in the GitHub run output, so no new launch coordinates can yet be claimed as source-verified.

The port currently renders the carried Brick from the active `MegaMan` frame's `MegaManArm` subclip origin and the `MegaManArm/superArm` layer height in `src/engine/renderer.ts`. The launch path in `src/engine/combat.ts` still uses fixed offsets (`facing * 22`, `height * 0.68`). These two paths must be unified using the extracted frame metadata before Super Arm throw-origin parity can be marked complete.

The next validation artifact should contain only the relevant frame/subclip geometry and its source labels for the applicable Mega Man/Bass poses and both facing directions. Do not upload original sprite sheets, SWF data, audio, or other copyrighted media.
