# Remaining Player Projectile Attack Identities — 2026-12-16

## Scope

Adds typed identities for the currently implemented Bill and Sophia attacks, plus the shared Mario/Luigi hammer projectile. This is metadata only: no damage, cadence, collision, hitbox, speed, lifetime, ammunition, piercing, or rendering behavior is changed.

## Bill

The original `src/com/smbc/projectiles/BillBullet.as` defines `TYPE_NORMAL`, `TYPE_MACHINE`, `TYPE_SPREAD`, `TYPE_LASER`, and `TYPE_FLARE`. The port producers map as follows:

| Port producer | Identity |
|---|---|
| `bill_normal` | `bill_normal_shot` |
| `bill_red` from machine gun | `bill_machine_gun` |
| `bill_red` from spread gun | `bill_spread` |
| each `bill_laser` segment | `bill_laser` |
| visible `bill_flare` | `bill_flare` |

The flare's invisible source center is not a separate damaging attack in the port, so it receives no additional identity.

## Sophia

The original `src/com/smbc/projectiles/SophiaBullet.as` distinguishes normal, hyper, crusher, standard missile, and homing missile shot types. The port preserves those distinctions in identities:

- Cannon: `sophia_normal_shot`, `sophia_hyper_shot`, `sophia_crusher_shot`.
- Triple missile: `sophia_triple_missile` (applied to each of its three emitted projectiles).
- Homing missile: `sophia_homing_missile`.

## Mario / Luigi hammer

The port shares one `player_hammer` producer for Mario and Luigi's hammer upgrade. It is tagged `mario_hammer`; the held/overhead hammer's active contact damage uses the same identity. This names the shared port attack family, not a claim that the original source has identical character-specific behavior.

## Ryu melee distinction

The port now distinguishes the ordinary Ryu slash (`ryu_slash`) from the airborne upgrade jump slash (`ryu_jump_slash`). The original attack-damage audit records separate source damage values for these attacks (400 and 800 respectively), so collapsing them would lose information needed by the coordinated damage migration.

## Source-backed gaps

The original project includes Pit and `PitProjectile.as`, but the current web-port player/combat dispatch has no Pit player producer. No Pit identity is added until that character's attack behavior is actually ported.

Ryu's original projectile source also includes Fire Dragon Ball; the current port still has no corresponding producer. Super Arm and Magma Bazooka / Pharaoh Balloon gaps are recorded in the Mega Man/Bass secondary-identity audit.

## Verification boundary

The new fields are carried on `ProjectileEntity.attackId` and remain separate from visual `kind`. The Bill, Sophia, and bomb collision paths now forward that identity to `damageEnemy()` as well, so the metadata survives special collision dispatch and bomb explosions. When Holy Water lands, its identity transitions from `simon_holy_water` (bottle) to `simon_holy_water_flame`, matching the original 50-to-200 source-damage phase change. No damage values or enemy exceptions are migrated in this change. Manual original-vs-port gameplay acceptance remains outstanding.
