# Sophia moving-platform side attachment render parity — 2026-12-06

## Report

After a wall jump onto the side of a moving/falling platform, Sophia could retain an incorrect mirrored chassis orientation.

## Cause and source comparison

The immediate side-attachment path reused the generic `sophiaScaleX` unchanged for both side destinations. The original `Sophia.activateAttachToWall()` path combines the destination `reverseScaleX` state with a post-attachment scale inversion. On a platform-side attachment to a destination without `reverseScaleX`, the resulting logical scale must be inverted; the reverse-scale destination keeps the current logical scale.

## Change

- Apply the mirrored logical scale only for vertical platform-side attachments whose destination does not use `reverseScaleX`.
- Preserve existing static-block and ceiling attachment behavior.
- Keep platform-side vertical velocity handling intact.

## Regression coverage

`physicsCollision.test.ts` checks both directions of platform-side attachment and verifies orientation, rotation, facing, and render scale. Existing generic immediate-attachment tests remain in place to guard against collateral changes.

## Validation boundary

Automated render-transform and physics tests pass. This does not replace a visual in-game check on the exact level/platform configuration reported by the player.
