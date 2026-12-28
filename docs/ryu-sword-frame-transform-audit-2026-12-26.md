# Ryu swordStg / swordWaveStg frame-transform audit — 2026-12-26

## Scope and result

This audit compares the original ActionScript rules that govern Ryu's two sword display objects with the current web-port rendering contract. It deliberately separates verified behavior from numeric sprite data that is not present in the checked-out Git tree.

**Status:** timeline visibility and facing rules are source-verified; per-skin/per-frame bitmap matrices and pixel-level comparisons remain blocked by missing extracted Ryu graphics.

## Original ActionScript evidence

Sources inspected in the original source tree:

- `src/com/smbc/characters/Ryu.as`
- `src/com/explodingRabbit/display/CustomMovieClip.as`
- `src/com/smbc/graphics/BmdSkinCont.as`

### Display-object identity and visibility

`Ryu.as` names the two display objects `swordStg` and `swordWaveStg` (constants `SWORD_NAME` and `SWORD_WAVE_NAME`). `mcReplacePrep()` retrieves each object by its exact child name.

The original timeline removes/re-enables these objects on selected attack labels:

- `swordStg`: `attackStart`, `attack-2`, `attack-3`, `fallAttackStart`, `fallAttack-2`, `fallAttack-3`, `crouchAttackStart`, `crouchAttack-2`, `crouchAttack-3`, and the late `-4/-5` labels for all three poses.
- `swordWaveStg`: the initial three labels for standing, falling, and crouching attacks.
- `setSwordVisibility()` changes the late sword visibility and the wave visibility according to the actual `RYU_SWORD_EXTENSION` upgrade. It is also called when the current BMD skin changes, when the upgrade changes, and during power-up transitions.

The source attack timeline uses the labels `Start`, `-2`, `-3`, `-4`, `-5`, and `End`; the attack timer is 45ms. The skin-specific attack contact labels differ for Haggle Man (source skins 3 and 4) versus the other source skins. That contact distinction is separate from the visual matrices.

### Per-frame transforms

`CustomMovieClip` walks the source MovieClip frame by frame. For each frame it records the display objects and their `transform.matrix` in `STAT_VEC`; when a frame is activated, it restores that saved matrix to the child. During BMD extraction it also uses each child's matrix, scale, rotation and the SkinMask position to construct the transformed bitmap placement.

This proves the original transform is **per display object and per timeline frame**. The values cannot safely be replaced with a single sword offset, angle, or scale shared by all skins.

### Both attack directions

Ryu's source movement logic sets the parent character's `scaleX` to +1 when facing right and -1 when facing left. The sword children are part of the character MovieClip. Thus the original direction change mirrors the parent character hierarchy while preserving each child's own frame matrix. It is not evidence for separate hand-authored left-facing sword coordinates.

## Current port contract

The port's `SpriteLayer` representation carries `x`, `y`, `scaleX`, `scaleY`, `rotation`, UV bounds, and a transform-origin mode. `drawSpriteLayer()` applies the layer's matrix/bounds transform. Ryu's clip is drawn with the character-facing transform.

The existing renderer tests verify the sword/wave visibility rules over standing, falling, and crouching attack labels, including Sword Extension. They do **not** verify the original numeric UVs, matrices, pivot, blade tip, or pixel silhouette for each skin.

## Asset availability check

The current `gpt/web-port` tree does not include:

- `public/assets/extracted/sprites-manifest.json`
- the extracted Ryu BMD sprite sheets needed to resolve the sword layer UVs and source transforms.

The two conversation-provided archives were inspected. The Trilogy archive contains the three game SWF executables; the Offline archive contains a game SWF and a nested SMBC4 Unity web build. They do not provide a ready-to-use Ryu sprite manifest or extracted per-frame layer table. The source ActionScript alone does not encode the actual per-skin numeric matrices; those are captured from the compiled MovieClip/BMD data at runtime.

## Required evidence to finish the requested graphical comparison

For every Ryu source skin (0–11), and each of the standing, falling, and crouching attack timelines, the comparison must capture the six labels `Start`, `-2`, `-3`, `-4`, `-5`, `End` for both sword objects, recording:

- object presence/visibility;
- bitmap character ID and UV rectangle;
- original matrix coefficients (a, b, c, d, tx, ty), or equivalent x/y/scale/rotation with a documented transform origin;
- resulting blade base and tip positions in character-local coordinates;
- corresponding right-facing and left-facing rendered bounds/pixels;
- Sword Extension off/on state.

A valid comparison then computes the expected left-facing result from the original parent transform and compares it with the port output. It must not assume every skin shares the same sword UV, pivot, or child matrix.

## Completion gate

Do not mark the pixel-level comparison complete until the original SWF/BMD graphics have been extracted into a versioned manifest (or equivalent reproducible extraction output), the table above has been populated from those assets, and regression tests assert the captured per-skin/per-frame transforms in both directions.

No numeric per-skin sword transform or pixel-match claim is made in this audit.


## Superseding evidence update — 2026-12-27

The previously missing compiled graphics became available when the original `supermariobroscrossover.exe` was supplied. Its embedded FWS v14 SWF was extracted and the original Ryu BMD sheets and timeline matrices were inspected. The pixel-level and per-frame comparison is now recorded in:

- `docs/ryu-sword-visual-parity-2026-12-27.md`
- `docs/data/ryu-sword-frame-manifest.json`

The prior evidence limitation is therefore resolved for the Ryu sword layers. The new audit also corrected the Sword Extension late-frame visibility condition and added regression coverage. The original limitation text above is retained as a historical record of the evidence available on 2026-12-26.
