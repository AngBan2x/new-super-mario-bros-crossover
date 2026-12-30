# Mega Man / Bass Super Arm — throw pose and launch-origin audit (2026-12-30)

## Source facts confirmed

Inspected the checked-in original ActionScript sources:

- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/graphics/MegaManArm.as`

The original attack path is ordered:

1. `attackIfPossible()` detects `carryingItem` and any weapon other than Rush Coil.
2. It constructs `new MegaManProjectile(this, MM_SUPER_ARM, carryingItem)` **before** clearing `carryingItem`.
3. It removes the level-index listener, clears `carryingItem`, and calls `shootStart(MM_SUPER_ARM, true, FL_ARM_THROW)`.
4. `shootStart()` changes the arm subclip pose to `throw`, or to `standThrow` when grounded and stationary / stop-walking. The character's parent pose is changed to `shoot` unless the skin uses custom throw frames. The throw arm pose is therefore a post-spawn animation; it is not the pose from which the carried brick's launch coordinates are sampled.

The carried brick's position is continuously updated in `MegaManBase.finalCheck()` using the current parent MovieClip's embedded `arm` transform and the arm subclip's live height:

```as3
carryingItem.x = nx - TILE_SIZE/2 + (Math.abs(arm.x) + SUPER_ARM_ITEM_X_OFS)*scaleX;
carryingItem.y = ny - Math.abs(arm.y) - arm.height - TILE_SIZE + SUPER_ARM_ITEM_Y_OFS;
```

The source audit identifies `SUPER_ARM_ITEM_X_OFS = 4` and `SUPER_ARM_ITEM_Y_OFS = 10`. Facing is applied to the horizontal offset through `scaleX`.

The Super Arm projectile constructor receives the existing Brick object. Its exact initial coordinates must therefore be taken from that Brick's current world position at construction time, before the throw pose transition. Replacing this with a player-relative fixed offset, or sampling the later `throw` / `standThrow` pose, would not reproduce the source order.

## Port discrepancy

At this audit point, `src/engine/combat.ts` still creates the projectile at:

- `p.x + direction * 22`
- `p.y - p.height * 0.68`

The carried Brick renderer in `src/engine/renderer.ts` instead uses the extracted parent-pose arm subclip transform and the `MegaManArm.superArm` frame layer height. These paths are not geometrically shared, so the launch origin can diverge from the last rendered carried-brick position.

## Why implementation is gated on extracted runtime data

The checked-in source file `MegaManArm.as` is a thin `SubMc` subclass; the actual frame artwork, frame labels, layer bounds, and parent/subclip transforms are timeline data embedded in the original SWF. The generated runtime manifests are not tracked in this repository. The source audit document records previously extracted pose transforms, but the current branch does not contain the generated `sprites-manifest.json` needed to independently verify every skin/pose combination here.

Before replacing the fixed launch origin, use the existing Visual CI extraction workflow against the user's local original executable to make the original SWF timeline manifest available to the Windows validation job. Then capture and verify the actual carried-brick world position for both facings and the relevant parent poses. The launch should snapshot that same position before clearing carry state and before starting the throw arm pose.

## Validation boundary

- Confirmed from source: attack ordering, Rush Coil exception, carried-brick position formula, and the post-construction throw-pose transition.
- Confirmed in current port: renderer uses current parent pose arm transform; combat still uses fixed player offsets.
- Not yet verified: runtime frame-by-frame registration of the carried Brick and the exact generated transform/bounds across Mega Man/Bass skins.
- Not claimed: Super Arm launch-origin or throw-animation 1:1 parity.
