# Mega Man Magma Bazooka contact audit — 2026-12-30

## Source behavior

The original `MegaManProjectile.magmaBazookaSetDir()` creates a three-way volley using `MAGMA_BAZOOKA_SPEED = 450`:

- Middle projectile: horizontal speed 450 px/s.
- Upper/lower projectiles: horizontal speed 337.5 px/s and vertical speed -337.5/+337.5 px/s.
- Diagonal components are multiplied by 0.75 when both axes are nonzero.
- Gravity is disabled by `defyGrav = true`.

The charged variant uses the same trajectories, sets `PR_PASSTHROUGH_DEFEAT`, and applies `DamageValue.MEGA_MAN_MAGMA_BAZOOKA_CHARGE`. The ordinary variant does not receive that passthrough property. Both variants use the original `setDir()` muzzle registration, including facing, grounded/airborne and supported skin-specific vertical offsets.

## Port mapping

The port creates three projectiles in the source order (up, middle, down), uses the corresponding 450/337.5 px/s vectors, preserves the source muzzle offsets, and disables gravity. The charged variant maps `PR_PASSTHROUGH_DEFEAT` to `pierce_on_defeat`; the ordinary volley has no such property.

The existing `magmabazooka.test.ts` suite covers both Mega Man and Bass, normal and charged trajectories, the 1450 ms full-charge boundary, energy costs, Classic Mode controls, and skin-specific muzzle heights.

## Added contact regression coverage

The physics integration suite now creates the charged volley through the real combat input path and verifies both branches of the source passthrough contract:

1. A lethal enemy contact does not consume the charged projectile; it continues to the next target.
2. A nonlethal enemy contact consumes the charged projectile.

This confirms the charged variant's contact transition rather than merely checking that its property array contains `pierce_on_defeat`.

## Verification boundary

These tests cover launch vectors, charge input, energy and enemy-contact behavior. They do not establish pixel-perfect animation registration, sprite rendering, or sound waveform parity against the original Flash runtime.
