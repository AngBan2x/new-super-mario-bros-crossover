# Mega Man Super Arm contact audit — 2026-12-30

## Source evidence

The original `MegaManProjectile.as` creates the thrown brick with `new StatusProperty(PR_PIERCE_AGG)` and no explicit strength, so its piercing strength is 0. The source `Projectile` constructor also adds the same default property with strength 0.

On enemy contact, `Projectile.confirmedHit()` calls `attackObjPiercing()` for susceptible targets and destroys the projectile unless it has pass-through properties. `MegaManProjectile.attackObjPiercing()` breaks the carried brick. On a target that rejects the piercing property, `MegaManProjectile.attackObjNonPiercing()` also breaks the carried brick but does not destroy the carrier; the thrown object can continue.

The original `Brick.breakBrick(true)` creates four damaging `BrickPiece` objects. `BrickPiece` uses player projectile behavior when `damageEnemies` is true, sets damage to `MEGA_MAN_SUPER_ARM_DEBRIS`, and inherits the default zero-strength `PR_PIERCE_AGG` property. The pieces use horizontal speeds ±100 px/s, vertical launch speeds -600/-300 px/s, and gravity 1600 px/s².

## Port correction

The port previously assigned strength 10 to the thrown brick and its debris and kept the carrier alive after every enemy contact. That incorrectly allowed the Super Arm attack to pierce targets whose opposing property strength is greater than 0 and did not consume the carrier on susceptible targets.

The port now uses strength 0 for both the carrier and debris. On enemy contact it always creates the four brick fragments once; the carrier is consumed for susceptible enemies and continues only when the enemy resists the source piercing property. A later susceptible contact consumes the still-flying carrier without creating a second fragment burst.

## Carrier lifetime

The original Super Arm carrier is a `MegaManProjectile` using the base projectile off-screen cleanup; the source does not assign a four-second age timeout. The port's carrier previously used `maxAge: 4`, which could destroy it while still in view. It now uses the same non-expiring age sentinel as other source-driven projectiles and is removed by viewport culling. A regression test holds it stationary on-screen beyond 4 seconds, then confirms off-screen cleanup still removes it.

## Regression coverage

`superarmimpact.test.ts` now verifies:
- A susceptible enemy takes the source damage, triggers one four-piece burst, and consumes the carrier.
- A resistant enemy takes no damage; the carrier continues after the one-time burst and is consumed by a later susceptible enemy.
- Damaging debris uses the source zero-strength piercing property and cannot damage a target with resistance 5.

The existing terrain-impact and debris-damage tests remain in place.

## Debris physics parity

The original `BrickPiece.as` sets `gravity = 1600` and `vyMaxPsv = 700`. The port already reproduced the 1600 px/s² gravity using `gravityScale: 4 / 3` with the engine's 1200 px/s² base, but it did not apply the 700 px/s terminal fall-speed cap. The update loop now clamps `super_arm_debris` to 700 px/s after gravity, and a regression test verifies the cap and resulting movement.

The four fragment spawn offsets and velocities remain grounded in `BrickPiece.setDir()`: positions at the four quarter points of the original 32×32 brick, horizontal velocities ±100 px/s, and vertical launch velocities −600/−300 px/s. The source uses damaging player-owned pieces when `breakBrick(true)` is called. `DamageValue.MEGA_MAN_SUPER_ARM_DEBRIS = 250`, confirming the port's 2.5 damage units exactly.

## Debris terrain contacts

`BrickPiece.as` inherits the player-projectile target set (enemies and Bricks) and does not enable accurate ground-hit handling. Consequently, ordinary solid terrain is not a terminal contact for these fragments; Brick/ItemBlock contacts are. The port now lets `super_arm_debris` pass ordinary solid terrain without generating the generic fireball impact effect, while a Brick/ItemBlock overlap applies projectile damage and consumes that fragment. Regression tests cover both paths.

## Remaining carry/throw registration gap

The original `MegaManBase.drawObj()` positions the carried Brick from the live arm MovieClip transform:
`brick.x = nx - TILE_SIZE/2 + (abs(arm.x) + 4) * scaleX` and
`brick.y = ny - abs(arm.y) - arm.height - TILE_SIZE + 10`.
When thrown, `MegaManProjectile(TYPE_SUPER_ARM)` uses the Brick's current top-left plus half a tile as its projectile center. The port currently stores only the Brick variant and derives a fixed launch point from the hero body (`x + facing * 22`, `y - height * 0.68`). This does not yet prove source registration across arm frames, facing directions, skins, and grounded/airborne poses. Closing it requires extracting the original arm MovieClip transforms for the Super Arm carry pose and reproducing the same live registration; the current fixed offset must not be described as 1:1.

## Verification boundary

The tests establish contact and property behavior against the ActionScript source. They do not establish pixel-perfect fragment animation or runtime registration against the original Flash build.

## Rush Coil while carrying a Brick

The source `MegaManBase.attackIfPossible()` checks `carryingItem` before weapon dispatch, but explicitly excludes `MM_RUSH_COIL` from the Super Arm throw path. A quick Classic Select release requests Rush Coil; it must not consume or throw the carried Brick.

The port previously included `rushCoilRequested` in the Super Arm throw condition. This caused a quick Select/Rush Coil action to spend eight Super Arm energy and launch the Brick instead of activating Rush Coil.

The condition now launches the Brick only for a pressed primary or eligible secondary attack. Rush Coil continues through its own dispatch path. Regression coverage simulates the quick Select press/release and asserts that the Brick remains carried, Super Arm energy is unchanged, and the Rush Coil jump velocity is applied.

This correction is functional/source parity; it does not resolve the separate fixed launch-point registration gap described above.
