# Sophia playtest follow-up — 2026-12-06

## Falling-platform wall-jump lock

The playtest reproduced a second-frame collision loop after a wall-oriented Sophia lands on a `StepFall` platform. The vertical-orientation landing branch was correctly recording `onPlatform` and `standingPlatformId`, but it searched and snapped to that same platform again on every subsequent frame. That reset tangential `vy` to zero, so Sophia could jump but could not drive along the wall while the platform fell.

The collision search now excludes the platform already recorded as Sophia's support. The platform remains responsible for carrying her by its frame displacement, while wall-tangent input can update her own velocity. A two-frame regression exercises a triggered `StepFall` platform, verifies that it falls, verifies that Sophia's tangential velocity remains nonzero, and confirms that her wall orientation is preserved.

This follows the original `Sophia.groundBelow()` vertical branch, which resolves the rotated chassis against the platform top without changing the wall orientation, and `Sophia.checkPlatform()`'s separate platform-support tracking. The regression is automated; in-game confirmation is still required.

