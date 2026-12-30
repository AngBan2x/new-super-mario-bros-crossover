# Mega Man Magma Bazooka launch audit — 2026-12-30

## ActionScript source

`MegaManProjectile.magmaBazookaSetDir()` sets horizontal speed to `MAGMA_BAZOOKA_SPEED * megaMan.scaleX`, with `MAGMA_BAZOOKA_SPEED = 450`. The UP and DOWN subtypes set vertical speed to -450 and +450 respectively. When both axes are nonzero, the source multiplies both components by 0.75. The MID subtype therefore travels horizontally at ±450 px/s; UP and DOWN travel diagonally at ±337.5 px/s on each axis.

`magmaBazooka()` sets damage to `DamageValue.MEGA_MAN_MAGMA_BAZOOKA = 100` (1.0 port damage). `magmaBazookaCharge()` adds `PR_PASSTHROUGH_DEFEAT` and sets damage to `DamageValue.MEGA_MAN_MAGMA_BAZOOKA_CHARGE = 300` (3.0 port damage). Both variants use the same direction calculation and remain gravity-independent.

## Port coverage

The port creates three projectiles for each volley with the source UP, MID and DOWN vectors, uses the source damage and charged pass-through-on-defeat property, and preserves the original three-frame 30 fps projectile animation mapping. The normal-weapon regression test now asserts all three launch vectors in both facing directions and confirms normal damage/property values. Existing charged tests cover pass-through after a lethal hit and consumption after a surviving hit.

## Verification boundary

This is a source-driven launch/contact audit. It does not certify pixel-perfect projectile artwork, registration, or audio parity in the React runtime.
