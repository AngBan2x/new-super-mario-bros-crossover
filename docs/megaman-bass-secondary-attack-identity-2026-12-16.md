# Mega Man / Bass Secondary Attack Identity — 2026-12-16

## Scope

This change extends the typed `AttackId` metadata to the Mega Man/Bass secondary-weapon projectiles that the web port currently produces. It does not change projectile behavior, damage, collision, hit suppression, ammo costs, speed, gravity, lifetime, or weapon selection.

## Implemented identities

| Port weapon / projectile | Attack identity | Evidence |
|---|---|---|
| Metal Blade | `megaman_metal_blade` | `fireSubWeapon()` creates `metal_blade`; original `MegaManProjectile.TYPE_METAL_BLADE`. |
| Pharaoh Shot | `megaman_pharaoh_shot` | Port's `pharaoh_shot` producer; original `TYPE_PHARAOH_SHOT`. |
| Flame Blast | `megaman_flame_blast` | Port's `flame_blast` producer; original `TYPE_FLAME_BLAST`. |
| Hard Knuckle | `megaman_hard_knuckle` | Port's `hard_knuckle` producer; original `TYPE_HARD_KNUCKLE`. |
| Screw Crusher | `megaman_screw_crusher` | Port's `screw_crusher` producer; original `TYPE_SCREW_CRUSHER`. |
| Water Shield orbs | `megaman_water_shield` | Four port `water_shield_orb` entities represent the source `TYPE_WATER_SHIELD` orbiting projectiles. |

The shared producer paths only assign an identity when `p.subWeapon` matches one of the listed weapons. Other subweapon kinds retain an undefined identity rather than being misclassified.

## Source-backed gaps

The original `src/com/smbc/projectiles/MegaManProjectile.as` also declares Super Arm, Magma Bazooka, Magma Bazooka Charge, and Pharaoh Balloon projectile types. The current port's `fireSubWeapon()` has no corresponding Super Arm or Magma Bazooka projectile producer, and the Pharaoh Balloon charge/launch lifecycle is not represented as a distinct producer. These are not assigned invented identities in this change.

The original class distinguishes weak and strong charge shots. The current port's primary charge producer still emits its existing `megaman_charge_shot` identity; weak-charge parity remains a separate implementation gap.

## Verification boundary

This commit is metadata-only. The identity is carried on `ProjectileEntity.attackId`, independently of the presentation `kind`. No enemy-specific rule is changed and no source damage constants are applied. Automated validation is recorded with the commit; manual Flash-vs-port gameplay comparison remains required for full parity.
