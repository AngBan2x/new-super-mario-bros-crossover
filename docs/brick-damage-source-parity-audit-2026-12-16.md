# Brick Damage Source Parity Audit — 2026-12-16

## Original source behavior

Brick.as defines source brick health as HealthValue.BRICK (125). Its damage path is:

- Brick.takeDamage(dmg) subtracts int(dmg * DamageValue.dmgMult).
- It breaks when the resulting health is at or below zero.
- Brick.confirmedHitProj() calls takeDamage(projectile.damageAmt) for an ordinary brick.
- Brick.hitByAttack() breaks a non-item brick directly; it does not use the supplied damage amount.
- Brick.hitCharacterBounceOrBreak() checks the player's BRICK_BREAKER state; otherwise it bounces the block.
- Brick.hitProj() rejects projectiles marked doesntHitBricks or PR_PASSTHROUGH_ALWAYS.
- Item blocks bounce/reveal their item rather than taking ordinary brick damage.

Therefore AttackStrength affects projectile damage to bricks in the original game, but it does not replace the separate direct-break and head-hit policies.

## Current port behavior

The port represents brick durability with TileData.hitCount and a threshold of 125 in hitBlockWithProjectile().

- Generic player projectile collision passes ProjectileEntity.damage * 100 to hitBlockWithProjectile().
- Sophia normal/hyper/crusher cannon projectiles use their damage field (1/2/3), converted to 100/200/300 source-like units.
- Sophia missiles pass a fixed 400.
- Bill projectiles pass through the block path.
- Mario fireballs and Simon Holy Water are explicitly excluded from brick collisions.
- Link and Samus bombs stop on tile collision through their own branch; they do not currently call hitBlockWithProjectile().
- Other player projectiles generally call hitBlockWithProjectile() using their legacy port damage.
- hitBlockWithProjectile() increments hitCount directly and does not apply the selected AttackStrength multiplier.

The base Sophia cannon/missile values happen to align with their original source damage, but the AttackStrength option currently has no effect on brick durability. Other attacks inherit the same port-vs-source damage differences recorded in combat-damage-port-vs-source-matrix-2026-12-16.md.

## Direct-break policy

The shared source-damage module now exposes applyAttackStrengthToSourceDamage() to preserve the Brick integer source scale, with table-driven tests for truncation. It is not yet wired into hitBlockWithProjectile().

The port's head-hit helper canBreakBricksOnHeadHit() currently allows:
- Mario/Luigi when powerTier > 0.
- Mega Man for the two original Cut Man skins (skinNum 13 and 21).

All other characters bounce ordinary bricks in this path. This is a separate policy from projectile damage and must remain separate during migration.

## Migration requirements

1. Use original source damage in AS3 integer units for projectile-to-brick damage.
2. Apply AttackStrength and Math.trunc in source units before subtracting from the source 125 HP.
3. Preserve source projectile flags that prevent Brick interaction (doesntHitBricks and passthrough).
4. Preserve character melee/direct-break behavior and BRICK_BREAKER head-hit behavior separately from projectile damage.
5. Preserve item-block bounce/reveal semantics; do not let source damage break an item block.
6. Audit Link/Samus bomb and HammerWeapon Brick behavior against their source projectile flags before changing their current tile-collision branches.
7. Do not route every Brick hit through enemy damageEnemy(); Brick is a distinct IAttackable source path with different direct-break and item-block behavior.

## Evidence

- Original source: src/com/smbc/ground/Brick.as, src/com/smbc/data/HealthValue.as, src/com/smbc/data/DamageValue.as, projectile source classes.
- Port: src/engine/physics.ts (hitBlockWithProjectile, hitBlockFromBelow, canBreakBricksOnHeadHit), src/engine/combat.ts (projectile-vs-block dispatch), src/types.ts (TileData / ProjectileEntity).
- Related: combat-damage-port-vs-source-matrix-2026-12-16.md and combat-migration-dependency-audit-2026-12-15.md.

## Verification boundary

Audit only. No brick hitCount, damage, AttackStrength, projectile filtering, item-block, or head-hit behavior changed.
