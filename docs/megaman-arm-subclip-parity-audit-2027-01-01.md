# Mega Man arm subclip parity audit — corrected 2027-01-01

## Correction to the previous audit

The original finding in this document was incorrect for the current `gpt/web-port` branch: the arm-subclip implementation was already present before the audit commit. The audit was based on an outdated renderer snapshot and must not be used to claim that the renderer only supports `normal`, walk, `shoot`, and `superArm`.

This correction supersedes the earlier "Current web renderer finding" and "Required implementation" sections. No production source changes were needed in this follow-up.

## Verified implementation on `gpt/web-port`

The branch contains an explicit arm-subclip state and transition helpers:

- `HeroEntity.superArmRetainedArmFrame` stores the explicit `shoot`, `throw`, `fist`, or `standThrow` arm frame.
- `HeroEntity.superArmGroundArmFrame` stores the last grounded `normal` / `walk-1` / `walk-2` / `walk-3` arm frame.
- `setMegaManArmFrame()` models the source `shootStart()` assignment and clears the old Super Arm throw timer / airborne hold.
- `updateSuperArmGroundArmFrame()` models the grounded `finalCheck()` restoration and does not overwrite the retained frame while airborne, climbing, sliding, carrying, or shooting.
- `getSuperArmArmFrameLabel()` resolves the nested `MegaManArm` frame independently from the parent `MegaMan` frame.
- `getSuperArmParentFrameLabel()` keeps the source distinction between custom parent throw labels and arm-subclip labels, including Proto Man-family / Ice Man Mega Man skins; Bass uses the default parent-frame rule.
- The renderer passes the selected arm frame through `overrideSubClipFrames.MegaManArm`.
- Combat transitions assign explicit arm frames for buster shots, Super Arm release, Pharaoh Shot, Screw Crusher, and Hard Knuckle. Physics updates the grounded retained pose before movement and after collision resolution.

Relevant implementation:
- `src/engine/superArm.ts`
- `src/engine/combat.ts`
- `src/engine/physics.ts`
- `src/engine/renderer.ts`
- `src/types.ts`

## Verification performed

On a clean isolated clone of the remote `gpt/web-port` branch at the audit commit:

- `bun test src/__tests__/superarmposition.test.ts src/__tests__/superarmcombat.test.ts src/__tests__/superArm.test.ts`: **124 passed, 0 failed**.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed. Vite emitted the existing large-chunk advisory; build completed successfully.
- GitHub Actions run #1596 for commit `54fbadd`: tests, type-check, build, Chromium installation, and browser smoke tests all completed successfully.

A broader ad-hoc run that included `physicsCollision.test.ts` outside the repository's CI setup failed 11 unrelated cases because the test process had no browser `window` global when audio fallback BGM started. This is not evidence of an arm-subclip regression; those failures were not included in the targeted result above.

## Remaining validation boundary

The unit tests verify state transitions and pose selection, including jump/vine/slide retention, landing restoration, facing directions for carried-brick geometry, and skin-specific parent labels. They do not prove pixel-perfect runtime parity of the isolated nested arm clip. A controlled Flash-vs-web visual capture of each explicit arm pose remains the outstanding visual validation.

## Original source references

The extracted ActionScript source is in `src/com/smbc/characters/base/MegaManBase.as`. The relevant behavior is implemented by `finalCheck()`, `shootStart()`, and the skin setup in `setCurrentBmdSkin()`; attack call sites in the same file select the throw/fist arm variants.
