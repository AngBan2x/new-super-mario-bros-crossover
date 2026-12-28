# Ryu Classic throw-frame launch gap — 2026-12-25

## Verified source behavior

`src/com/smbc/characters/Ryu.as` starts a throw animation for the selected projectile family. Its `THROW_PROJECTILE_FRAMES_DCT` maps the launch to the second animation frame for standing, crouching, falling, and both climbing directions: `throw-2`, `crouchThrow-2`, `fallThrow-2`, `climbThrow-2`, and `climbThrowBackwards-2`.

`Ryu.checkFrame()` calls `addProjectile()` only when the current animation label reaches one of those frames. `addProjectile()` checks and then debits the weapon's Ninjitsu cost at launch.

The original `RyuProjectile.as` distinguishes launch families:

- Shuriken: 600 px/s throw speed.
- Windmill Shuriken: 800 px/s initial throw speed, 800 px/s cap, 2300 spring acceleration, 85 px/s vertical tracking, and a 300ms character-hit delay.
- Art of Fire Wheel: 600 px/s throw speed, initial vertical velocity of -450 px/s, and horizontal speed scaled to 75%.

## Current port gap

The TypeScript `fireSubWeapon()` path currently creates Shuriken, Windmill Shuriken and Fire Wheel projectiles immediately on input, and their launch speeds/trajectories are not yet source-equivalent. Fire Dragon Ball already has a separate delayed launch state, but the other three Ryu projectile families do not share the frame-gated launch contract.

## Next implementation

Port the second-frame launch boundary and debit ammo at projectile creation, then align each projectile's source launch speed/trajectory. Keep Windmill Shuriken's spring/return behavior isolated from ordinary Shuriken. Do not infer frame timing from a generic duration where the original frame-label transition can be represented directly.

## Verification status

This is a source-to-port gap record, not a claim that the behavior is implemented. The source ActionScript remains read-only.
