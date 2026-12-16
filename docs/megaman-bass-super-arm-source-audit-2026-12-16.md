# Mega Man / Bass Super Arm — source audit (2026-12-16)

## Scope

Audit the original Super Arm interaction and projectile lifecycle before adding it to the selectable weapon list. The port currently has no Super Arm producer or carried-brick state; this document is a source-backed implementation contract, not a claim of implementation.

## Original AS3 contract

Inspected source files:

- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/projectiles/BrickPiece.as`
- `src/com/smbc/ground/Brick.as`
- `src/com/smbc/ground/ItemBlock.as`
- `src/com/smbc/data/PickupInfo.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/characters/MegaMan.as`
- `src/com/smbc/characters/Bass.as`

### Upgrade and energy

- Upgrade identity: `PickupInfo.MEGA_MAN_SUPER_ARM = "UPG_superArm"`.
- Both Mega Man and Bass include Super Arm in `OBTAINABLE_UPGRADES_ARR`, `NEVER_LOSE_UPGRADES`, `RESTORABLE_UPGRADES`, `ICON_ORDER_ARR`, and `AMMO_ARR`.
- Both characters set Super Arm's ammo depletion cost to 8 energy units in `AMMO_DEPLETION_ARR`.
- Super Arm is at index 1 in `MegaManBase.WEAPON_VEC_DEF`, immediately after Mega Buster.

### Which objects can be grabbed

- `Brick.initiate()` adds `TYPE_SUPER_ARM_GRABBABLE_PAS` only when `itemName == null`.
- `Brick.getPickup(item)` removes the grabbable property when an item is assigned.
- `ItemBlock` explicitly removes the grabbable property.
- Therefore, the target is an ordinary, empty Brick. Item-bearing bricks and ItemBlocks are not eligible.
- `MegaManBase.hitGround()` grabs only when the selected primary/secondary weapon is Super Arm, its corresponding attack button is held, ammo is sufficient, the character is not sliding, the character is not already carrying a brick, the character is not in a shooting state, and the contacted ground object has the grabbable property.
- The original has distinct primary and secondary attack-button paths, but not two arbitrary selectable weapon slots. `primaryWeapon` is the weapon selected from `weaponVec`; `secondaryWeapon` is resolved from `classicWeapon` only while `GameSettings.classicMode` is active and that classic upgrade is owned. A primary Super Arm uses `primaryAttackButtonIsPressed`; the secondary branch can only apply when the configured classic weapon resolves to Super Arm and uses `secondaryAttackButtonIsPressed`.

### Carry state and attachment

- `pickUpWithSuperArm(brick)` sets `brick.stopHit = true`, stores it as `carryingItem`, sets its normalized position to the player's position with the brick one character-height above the player, and switches the arm graphic to `superArm`.
- While carried, `drawObj()` positions the brick relative to the animated arm:
  - x = `player.nx - TILE_SIZE/2 + (abs(arm.x) + 4) * scaleX`
  - y = `player.ny - abs(arm.y) - arm.height - TILE_SIZE + 10`
- This means exact carry placement depends on the original arm subclip's live x/y/height and facing, not just a fixed player-relative offset.

Additional renderer evidence from `public/assets/extracted/sprites-manifest.json`:

- `MegaMan` embeds `MegaManArm` as a subclip, rather than as a standalone layer in the character bitmap. In the manifest's first `MegaMan` frame (`start`), the arm subclip transform is x=9, y=-23, scale 1; the head is a separate subclip.
- `MegaManArm` has ten frames, including `normal`, `standThrow`, `superArm`, `shoot`, `throw`, `fist`, `noHand`, and three walking frames. Its `superArm` frame's skin layer has a local offset of x=-6, y=-24; other arm frames have different local offsets.
- The port renderer currently selects the arm subclip frame through `overrideSubClipFrames`, but does not expose the resolved subclip transform/bounds to gameplay rendering. The manifest's first-frame transform is therefore useful evidence, but is not a valid universal carry offset for every player pose.

The parent `MegaMan` manifest stores a different arm subclip transform for different poses. The values below are source manifest transforms (pixels relative to the character registration point), not guessed offsets:

| Parent pose label | Arm subclip x | Arm subclip y |
|---|---:|---:|
| `start`, `stand`, `walk-0` | 9 | -23 |
| `shoot`, `throw` | 15 | -25 |
| `walk-1`, `walk-3`, `walkShoot-1`, `walkShoot-3` | 8 | -23 |
| `walk-2`, `walk-4`, `walkShoot-2`, `walkShoot-4`, `takeDamage`, `jump` | 8 | -27 |
| `jumpShoot`, `jumpThrow`, `climbStart`, `climbEnd`, `dash`, `slide`, teleport and directional shoot/climb poses | 6 | -39 |

The `MegaManArm.superArm` frame is a 17×17 skin layer in the supplied manifest. Combined with the source `drawObj()` formula, the carry renderer can derive its position from the current parent pose's arm subclip transform and the 17px arm height; it must not hardcode only the standing pose.

### Throw lifecycle

- A subsequent attack while carrying creates `MegaManProjectile(this, MM_SUPER_ARM, carryingItem)`, removes the level-index listener, clears `carryingItem`, and starts the `throw` arm animation.
- The Super Arm projectile itself is hidden; the original Brick remains the visible carried/flight object and follows the projectile's normalized coordinates.
- Projectile initial position is the brick center.
- Velocity: `vx = 280 * facing`, `vy = -320`; gravity = `1600`; gravity is enabled.
- It adds all ground objects to its hit-test list, deals `DamageValue.MEGA_MAN_SUPER_ARM = 800` (8 HP in the port's normalized HP units), and carries `PR_PIERCE_AGG`.
- The projectile continues through enemies susceptible to the piercing property. On ground contact it calls `blowUp()`, which calls `superArmBrick.breakBrick(true)` and destroys the projectile.
- If the projectile is cleaned up before a ground impact, its cleanup destroys the carried brick so it cannot remain orphaned.

### Brick debris

- `Brick.breakBrick(true)` creates four `BrickPiece` projectiles with enemy damage enabled.
- Each piece deals `DamageValue.MEGA_MAN_SUPER_ARM_DEBRIS = 250` (2.5 HP).
- Piece launch parameters:
  - horizontal speed magnitude 100;
  - top pieces start at vertical velocity -600;
  - bottom pieces start at vertical velocity -300;
  - gravity = 1600;
  - passive vertical-speed cap = 700;
  - pieces are destroyed off-screen.
- The four pieces originate at the quarter points of the broken 32px brick and are tagged as player projectiles; their base projectile collision contract includes piercing behavior.
- The piece sprite alternates its two frames on its animation timer.

## Port gap and implementation gates

The current web port does not expose `super_arm` in `SubWeaponId` or the Mega Man/Bass selector, and has no carried-brick reference, grabbable-brick collision contract, hidden carrier projectile, or four-piece debris lifecycle.

### Additional port architecture findings (2026-12-16)

- `HeroEntity` currently stores one selected `subWeapon` and an `unlockedWeapons` list. This matches the original primary weapon selector; the original secondary weapon is a separate classic-mode concept, not a second free-selection slot.
- The original `pressAtkBtn()` dispatches primary or secondary fire according to `attackButtonsAreSwapped`; `pressSpcBtn()` dispatches the other path in classic mode, or cycles the primary selector outside classic mode. The port previously had no dedicated `special` action for source `spcBtn`. It now exposes `special` through keyboard/gamepad remapping and capture. Provisional port defaults are `KeyC` and gamepad button index 3; these are not claims about original defaults. Outside classic mode, the port now uses this action to cycle the primary weapon forward, matching `pressSpcBtn()`; the configured classic secondary-weapon firing path remains pending.
- `GameSettings.classicMode` is derived from `powerupMode == PowerupMode.Classic`. The original defaults `megaManWeapon` to Metal Blade and `bassWeapon` to Water Shield; these preferences select `classicWeapon`, which maps to the matching upgrade identity. The port has `powerupMode`, but does not yet model either classic weapon preference or `attackButtonsAreSwapped`.
- Original button-swap handling differs by character: Mega Man starts a 350 ms timer on Select; holding through the timer toggles primary/secondary attack-button assignment, while a quick release activates Rush Coil. Bass toggles the assignment immediately on Select when a non-Charge-Kick classic secondary weapon exists. Charge Kick has its own Special-button toggle path. These character-specific semantics are not yet implemented by the port; `classicUpgrades` is not a substitute for the source `classicMode` setting.
- The renderer resolves `MegaManArm` as an embedded subclip via `overrideSubClipFrames`, but the gameplay state currently has no arm pose/transform result to use for positioning a carried tile.
- Next integration step is to map the original classic-mode secondary weapon and button-swap semantics onto the port's settings/state while preserving the existing primary selector. Do not add a generic second selectable weapon slot unless the source contract requires it.

Do not expose Super Arm in the weapon selector until all of these are implemented and tested:

1. Upgrade acquisition/unlock for both characters and the 8-energy throw cost (not a pickup-time debit).
2. Eligibility restricted to empty normal bricks; ItemBlocks and bricks containing items remain ineligible.
3. Primary/secondary attack-button semantics, no pickup while sliding/shooting/already carrying.
4. Carry attachment tied to the arm animation's actual frame geometry and facing.
5. Throw animation and brick-following projectile at the source velocity/gravity.
6. Source 8 HP damage and piercing behavior against enemies.
7. Ground-impact brick break, four damage-capable debris pieces, and orphan-safe cleanup on death/area changes/off-screen cleanup.
8. Tests for both Mega Man and Bass, item-block exclusion, cost timing, projectile trajectory, enemy hits, ground impact, debris damage and cleanup.
9. Browser comparison of carry placement, throw animation, brick flight and debris against the original Flash build.

## Evidence boundary

The source contracts above are directly inspected in the AS3 files. The porting behavior remains unimplemented. Sprite-frame placement and collision timing still require browser/manual comparison; no unsupported assumptions should be promoted to accepted parity.
