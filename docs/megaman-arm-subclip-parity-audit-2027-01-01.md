# Mega Man arm subclip parity audit — 2027-01-01

## Scope

Read-only comparison of the original ActionScript source and the current TypeScript renderer on `gpt/web-port`. This is a source audit, not a visual or pixel-diff validation.

## Original source facts

The extracted sprite manifest `public/assets/extracted/sprites-manifest.json` contains:
- `MegaMan`: 33 frames, with `MegaManArm` nested in the body frames.
- `MegaManArm`: 10 frames: `normal`, `standThrow`, `superArm`, `shoot`, `throw`, `fist`, `noHand`, `walk-1`, `walk-2`, `walk-3`.

The original `src/com/smbc/characters/base/MegaManBase.as` establishes these semantics:
- `finalCheck()` sets the arm to `normal` on `stand` / `step`, and to the appropriate walk frame on walk labels. If no arm frame is assigned (e.g. jump, climb, slide), Flash retains the arm MovieClip's previous frame.
- When carrying an object, the arm is set to `superArm`.
- `shootStart()` assigns an explicit arm frame. It defaults to `shoot`, and converts `throw` to `standThrow` for grounded throws while stationary or when the attack stops walking.
- The attack call sites include Super Arm release, Metal Blade, Pharaoh Shot, Screw Crusher (throw poses), and Hard Knuckle (fist pose).
- Proto Man-family Mega Man skins and Ice Man NES enable `customThrowFrames` / `throwUsesNonShootFrames`; other skins still use the explicit arm frame selected by `shootStart()`, even when the parent body clip remains `shoot`.

The original source's relevant methods are `finalCheck()` and `shootStart()` in `MegaManBase.as`, plus `setCurrentBmdSkin()` for the skin-specific custom-throw behavior.

## Current web renderer finding

In `src/engine/renderer.ts`, the Mega Man / Bass branch currently computes `armLabel` as only:
- `superArm` while carrying,
- `shoot` while `shootAnimTimer` is active,
- one of `walk-1`, `walk-2`, `walk-3` while walking,
- otherwise `normal`.

This does not represent the original explicit `standThrow`, `throw`, or `fist` arm-frame assignments. It also recomputes the arm frame from the current body state rather than carrying an independently retained arm-frame value across body labels that do not assign a new arm pose.

This is a concrete source-level parity gap. The earlier visual comparison of idle / walk / walk-to-jump did not exercise these attack-specific arm frames and therefore cannot close it.

## Required implementation and verification

1. Add an explicit Mega Man/Bass arm-frame state with a constrained union matching the original arm clip labels.
2. Update that state only at source-equivalent transitions: stand/step, walk frame changes, pickup/carry, and each attack's `shootStart` equivalent. Do not reset it merely because the body enters jump/climb/slide/damage labels.
3. Preserve the original distinction between body labels and arm labels. In particular, skin-specific `customThrowFrames` changes the parent body clip, not the set of arm frames that `shootStart()` assigns.
4. Keep Bass behavior on the shared base rules unless the Bass source overrides them.
5. Add unit tests for each arm-frame transition, retention across jump/climb/slide, and reset on return to stand/walk.
6. Re-run the controlled Flash-vs-web capture with fixed SMB NES map skin and fixed character skin, sampling each supported arm pose and both facing directions. Keep full-scene and isolated-subclip comparisons distinct.

## Non-goals

- Do not infer missing animation frames from the screenshot.
- Do not change global character animation visibility rules to force the arm visible in states where the original hides it.
- Do not claim pixel parity from this source audit alone.
