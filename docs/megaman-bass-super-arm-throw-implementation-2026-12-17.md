# Mega Man / Bass Super Arm — throw and impact foundation (2026-12-17)

## Scope

This slice extends the 2026-12-16 empty-Brick pickup/carry foundation with the initial throw, projectile, impact and debris runtime. It is not complete Super Arm parity and does not enable the weapon in the selector.

## Source-backed behavior represented

- Mega Man and Bass throw the carried Brick on the next attack press.
- Pickup remains free; the throw debits 8 points from the independent `superArm` energy reserve. An insufficient reserve leaves both the Brick and energy unchanged.
- The Brick projectile starts at the player-side throw origin with horizontal speed 280, vertical speed -320, 32×32 bounds, and 1600 px/s² downward acceleration. The port's common integrator applies 1200 × `gravityScale`, so this projectile uses `4/3` without changing global gravity.
- The primary projectile uses typed attack identity `megaman_super_arm` and source damage 800 (8 normalized HP).
- The first enemy impact creates the four 16×16 BrickPiece projectiles exactly once and hides the Brick graphic. The invisible carrier remains active for later enemy contacts and is removed on terrain contact or viewport exit.
- Debris uses horizontal velocities -100/+100, upper vertical velocity -600, lower vertical velocity -300, and the same 1600 px/s² acceleration. Its separate typed identity maps source damage 250 (2.5 normalized HP). Debris is removed on terrain contact or when it leaves the viewport.

## Implementation

- Added `super_arm` to the weapon ID, energy-key mapping, menu label, source-order weapon selector and `MegaManIcon.superArm` frame mapping.
- Added `UPG_superArm` pickup handling for Mega Man/Bass so the weapon is unlocked without changing the currently selected primary weapon.
- Added `megaman_super_arm` and `megaman_super_arm_debris` attack identities and their source damage mappings.
- Added the attack-press throw transition, source projectile motion, one-shot debris creation, enemy-hit continuation, terrain impact handling and viewport cleanup.
- Added Brick and debris rendering using the extracted `Brick` clip.
- Confirmed newly constructed heroes do not inherit the carried Brick while preserving Super Arm unlock and energy across same-character level/player reconstruction.
- Added direct tests for Mega Man/Bass throw creation, velocity, gravity, damage, 8-energy debit, carry release and insufficient-energy behavior.

## Explicit remaining gaps

- Super Arm is selectable in the normal Mega Man/Bass primary weapon cycle after its `UPG_superArm` pickup. Classic secondary mapping and attack-button swapping are not implemented here.
- The Brick's in-flight visual registration/pose has not yet been compared frame-by-frame with Flash.
- Automated tests cover pickup, throw creation/cost, terrain impact, enemy impact, repeated enemy piercing, the four debris pieces' velocities/dimensions/gravity, and the 2.5 HP debris damage. Off-screen cleanup and death/reset lifecycle still need dedicated regressions; area/player reconstruction is covered.
- Carried/projectile cleanup across death, area changes, reset and all level transitions still requires source-backed verification.
- Browser comparison against the original and manual acceptance have not been performed.

## Verification

- `bun run lint`: passed.
- `bun run test`: 758/758 tests passed (30 files).
- `bun run build`: passed; Vite retains the existing large-chunk advisory.
- `bun run test:e2e -- --grep-invert audio`: 4/4 passed.
- `git diff --check`: passed.
- No GitHub Actions result has been checked for the new working-tree state; no CI pass is claimed.
