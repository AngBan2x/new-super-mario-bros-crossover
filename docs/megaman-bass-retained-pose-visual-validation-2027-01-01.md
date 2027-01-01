# Mega Man / Bass retained-pose visual validation — 2027-01-01

> **Superseded for skin/palette conclusions:** this initial comparison did not normalize the randomly selected map and character skins. Its Bass palette-mismatch observation is not a valid parity finding. See the corrected, controlled comparison in [megaman-bass-retained-pose-visual-validation-controlled-smb-2027-01-01.md](./megaman-bass-retained-pose-visual-validation-controlled-smb-2027-01-01.md). The pose observations below are retained only as historical notes; use the controlled report for current conclusions.

## Scope and method

Compared the original Flash movie at `original/smbc-original-extracted.swf` in Adobe Flash Player 32 with the web port running from the `gpt/web-port` checkout. Both runs used SMB World 1-1 and were captured at the native 512×480 stage size (the browser canvas capture was normalized from its CSS-scaled 667.7×625.75 screenshot).

For each character, captures cover:
- Idle: after entering the level and allowing the spawn pose to settle.
- Walk: Right held for 420 ms.
- Walk-to-jump: Jump pressed for 160 ms while Right remains held, so the transition starts from a moving grounded state.

The original Flash input used its configured jump key; the web capture used the port's configured jump key. The comparison sheets and raw captures were generated on the local Windows runner under the ignored `test-results/` directory:
- `visual-compare-megaman.png`
- `visual-compare-bass.png`
- `original-swf-*-{idle,walk,walk-jump}.png`
- `web-*-{idle,walk,walk-jump}-controlled.png`

These local captures are not committed as game assets.

## Findings

### Mega Man

- The idle silhouette and facing direction are consistent between Flash and web.
- The grounded walk pose is visually consistent at the sampled point.
- In the walk-to-jump transition, both builds show the same broad airborne silhouette, with the arms raised and legs separated.
- No obvious full-body pose regression was visible in these three sampled states.

### Bass

- The idle and grounded walk silhouettes are broadly consistent.
- The walk-to-jump transition also shows the same broad raised-arm airborne silhouette in both builds.
- A strict sprite-level comparison is not yet valid: the original Flash session displayed a blue/yellow Bass variant while the web default capture displayed an orange/black variant. The original skin picker showed the label `MEGA MAN 10`; the web catalog identifies Bass skin 0 as `Bass (NES)` from Mega Man 10, but the rendered appearances did not visually match in this run. The skin selection/index mapping must be reconciled before claiming sprite or pixel parity for Bass.

## Important limits

- The full-scene renders are not pixel-identical: the sampled Flash scene uses a deep-blue background and red brick palette, while the web scene uses a lighter sky and orange/brown brick palette. The HUD presentation also differs. These are separate map/HUD parity gaps and must not be mistaken for character-pose differences.
- The comparison is a visual inspection of complete character renders, not an isolated pixel diff of the `MegaManArm` subclip. It supports a qualitative pose check, not a pixel-perfect claim.
- Vine-climb and slide states were not exercised in this level-1-1 capture. They remain unverified by this visual pass.

## Conclusion and follow-up

For Mega Man, the sampled idle, walk, and walk-to-jump poses show no obvious visual regression from the retained-grounded-pose change. Bass shows the same broad pose progression, but its original/web skin mismatch blocks a strict visual verdict. Next, reconcile the Bass skin selection against the Flash skin picker, then repeat the captures for the matched skin and on a level that provides a vine/slide transition. Capture and inspect the arm subclip separately before describing the result as pixel-level parity.
