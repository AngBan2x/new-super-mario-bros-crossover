# Combat attack damage source audit — 2026-12-15

## Scope and decision

This is a source-to-port audit of attack damage identity and the existing runtime call sites. It does not change gameplay values. The candidate scale remains **100 original AS3 damage points = 1 port damage point**, with the original integer truncation applied before conversion. The runtime migration remains blocked until enemy HP, attack values, strength settings, and special transitions can be changed coherently.

## Original source contracts inspected

- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/data/HealthValue.as`
- `src/com/smbc/enemies/Enemy.as` (previous audit: `takeDamage` applies `int(dmg * DamageValue.dmgMult)`)
- `src/com/smbc/enemies/KoopaGreen.as`
- `src/com/smbc/enemies/KoopaRed.as`
- `src/com/smbc/characters/Link.as`, `Simon.as`, `Ryu.as`, `Samus.as`
- `src/com/smbc/projectiles/BillBullet.as`, `LinkProjectile.as`, `MarioFireBall.as`, `MegaManProjectile.as`, `PitProjectile.as`, `RyuProjectile.as`, `SamusBomb.as`, `SamusShot.as`
- Port call sites in `src/engine/combat.ts` and `src/engine/enemies.ts`.

## Verified source damage catalog

Values below are original AS3 integer damage values; normalized candidates are shown in parentheses.

| Character / attack | Original source damage | Candidate normalized damage |
|---|---:|---:|
| Bill normal shot / laser | 100 | 1 |
| Bill flare | 200 | 2 |
| Bill machine gun / spread | 125 | 1.25 |
| Link sword levels 1 / 2 / 3 | 200 / 275 / 400 | 2 / 2.75 / 4 |
| Link sword levels 1 / 2 / 3 (Zelda skins) | 150 / 225 / 350 | 1.5 / 2.25 / 3.5 |
| Link arrow / bomb / shooting sword | 350 / 800 / 200 | 3.5 / 8 / 2 |
| Mario fireball | 1,000 | 10 |
| Mario/Luigi HammerWeapon | `int.MAX_VALUE / 4` | effectively instant defeat |
| Mega Man / Bass buster | 100 / 50 | 1 / 0.5 |
| Mega Man weak / full charge (normal) | 200 / 300 | 2 / 3 |
| Mega Man Super Arm / debris | 800 / 250 | 8 / 2.5 |
| Mega Man charge kick | 350 | 3.5 |
| Mega Man Metal Blade / Hard Knuckle | 150 / 800 | 1.5 / 8 |
| Mega Man Pharaoh Shot small / medium / big | 150 / 200 / 400 | 1.5 / 2 / 4 |
| Mega Man Flame Blast / Magma Bazooka / Water Shield | 350 / 100 / 275 | 3.5 / 1 / 2.75 |
| Mega Man Magma Bazooka charged / Screw Crusher | 300 / 175 | 3 / 1.75 |
| Pit arrows / fireball / shield | 300 | 3 |
| Ryu sword / fire wheel / fire dragon ball | 400 | 4 |
| Ryu shuriken / windmill shuriken | 300 | 3 |
| Ryu jump slash | 800 | 8 |
| Samus Screw Attack | `int.MAX_VALUE / 4` | effectively instant defeat |
| Samus short / long beam | 150 | 1.5 |
| Samus ice beam / wave beam | 125 / 225 | 1.25 / 2.25 |
| Samus missile / bomb | 400 / 400 | 4 / 4 |
| Simon short whip / morning star / flame whip | 200 / 275 / 400 | 2 / 2.75 / 4 |
| Simon axe / cross / dagger | 350 / 300 / 300 | 3.5 / 3 / 3 |
| Simon holy-water bottle / flame | 50 / 200 | 0.5 / 2 |
| Sophia normal / hyper / crusher bullet | 100 / 200 / 300 | 1 / 2 / 3 |
| Sophia missile | 400 | 4 |

Additional constants exist for other characters/projectiles (for example Fighter, Thief and Black Mage) but are not currently represented as playable attack paths in the audited port slice. Samus Screw Attack is intentionally an effectively-infinite source damage constant, not a normal finite attack.

## Source-backed melee mismatches in the current port

- Link's source sword is 200 / 275 / 400 depending on sword upgrade. The current port calls `damageEnemy` with 2 or 3 only; the level-2 and level-3 distinction is not faithfully represented by those values.
- Simon's source whip is 200 / 275 / 400. The current port uses 2 or 3 based on `whipLevel3`, omitting the distinct 275 morning-star value.
- Ryu's source character sets sword damage to 400 or jump-slash damage to 800. These source identities must be carried through the port melee hit path; a generic 3-damage path is not equivalent.
- Samus Screw Attack uses an effectively unbounded source damage value. The port's active-hitbox path currently uses 3 and therefore does not preserve the source one-hit behavior.
- Link boomerang is a control effect, not a damage event in the inspected source contract: it stops an enemy for 3 seconds, reverses direction and should not subtract HP. The port's special-case path correctly avoids `damageEnemy`; retain this distinction.

These observations do not authorize replacing values immediately: the target enemy HP scale is still unconverted, and the five original attack-strength settings must be applied at the source-equivalent point.

## Verified Koopa health/state contract

In `KoopaGreen.overwriteInitialStats()`, flying Koopas start at `HealthValue.KOOPA_FLYING = 900`; walking Koopas start at `HealthValue.KOOPA_WALKING = 600`. `takeDamage()` calls the base damage method first, then, unless dead or frozen:

1. At health <= 200 while in flying or walking state, enter shell state.
2. Otherwise, at health <= 600 while flying, start walking and clear the red flag.

Therefore the candidate normalized thresholds are 2 and 6. A flying Koopa that receives damage crossing both thresholds must enter shell directly; the <=200 branch takes precedence. This is damage-driven state transition, not merely an initial-kind or stomp transition.

The source shell animation/recovery timers are sequential: 3,800 ms before legs begin appearing, then 900 ms before the kick bonus becomes available, then 250 ms before walking resumes (4,950 ms total). The existing port's 6-second shell timer is not source-equivalent and must be reconciled in a dedicated lifecycle change, including the distinction between shell entered by damage, stomp, and block bounce. `KoopaRed` extends `KoopaGreen`, so it inherits the health thresholds and damage transition behavior.

## Important source exceptions to preserve

- Bowser's HP depends on player character and `BowserType`; the inspected source assigns MarioBase a fixed five Mario fireballs (5,000 source HP) while other characters use 2,400 / 3,600 / 4,400 according to Bowser configuration. `makeEnemy` currently receives BowserType but not player identity; do not migrate Bowser HP until that dependency is represented.
- Crab has an attack-identity-sensitive Mario fireball transition (source health is forced to 400 in the relevant path), then its angry state uses the 400 threshold. Generic damage-only metadata is insufficient.
- FireEnemy's `HealthValue.FIRE_ENEMY` declaration does not mean the runtime assigns that HP; the source assignment is commented and pierce resistance is the relevant defense.
- Mario fireball damage is 1,000 source points, but MarioBase/Bowser interaction is a special rule and must not be generalized to every Bowser/player combination.
- Source damage truncates after applying `DamageValue.dmgMult`; never multiply an already normalized value and round it as a substitute.

## Current port damage values that require explicit mapping

The current runtime has many numeric damage literals in `combat.ts`: for example, Mario fireball 1, Link sword 2/3, Mario hammer 3, Link arrow 2, Metal Blade 2, several Mega Man charged weapons 3, Samus beam 1 / wave 2, Samus missile 3, Simon whip 2/3, Bill normal 1 / machine gun 1.25 / flare 2, Ryu shuriken 2 / windmill 3, and Sophia missile 3. Some happen to align with the candidate scale; others do not. A numeric coincidence is not proof of source parity.

Before runtime migration, each projectile kind still needs a complete mapping of:
- source class and selected `DamageValue` constant (including charge/upgrade state);
- attack strength setting and exact truncation behavior;
- hit cadence / repeat-hit suppression / multi-hit lifetime;
- pierce strength, armor and status-property behavior;
- whether the source attack damages, freezes, stops, explodes, or instantly defeats;
- enemy-specific exceptions (Bowser, Crab, FireEnemy, Koopa transitions).

## Next implementation slice

1. Build a typed source-attack identity map for the attacks already implemented in the port; do not infer identity from damage number.
2. Add attack identity to damage dispatch where special enemy behavior needs it (at minimum Mario fireball vs Crab).
3. Resolve Koopa source state/timer parity and tests without changing HP scale prematurely.
4. Plan a single coordinated migration of enemy HP, all attack values, AttackStrength settings and special thresholds.
5. Verify with unit tests, browser gameplay tests and original-asset comparisons.

## Verification and boundaries

Documentation-only audit. No gameplay code changed. Evidence is from checked-in AS3 source and current port code; no claim of complete combat parity is made. No original source files or proprietary assets were modified.


## Follow-up implementation — 2026-12-23

Samus Screw Attack's active-flip combat path now applies `536,870,911` damage, matching the AS3 `DamageValue.SAMUS_SCREW_ATTACK = int.MAX_VALUE / 4` value after integer conversion. Regression coverage verifies both Goomba and Koopa defeat while Bowser remains excluded. The other Link/Simon/Ryu damage mappings in this historical audit remain separate work.


## Follow-up implementation — Link sword damage (2026-12-23)

The existing `resolveSourceAttackDamage` catalog is now covered for the source Link, Simon, Ryu and Samus melee values:

- Link standard skins: 200 / 275 / 400 source damage (2 / 2.75 / 4 normalized).
- Link Zelda NES/SNES/GB skins: 150 / 225 / 350 (1.5 / 2.25 / 3.5 normalized).
- Simon whip tiers: 200 / 275 / 400.
- Ryu slash / jump slash: 400 / 800.
- Samus Screw Attack: `int.MAX_VALUE / 4`, represented by the instant-defeat policy.

The Link tests exercise the actual combat path; resolver tests cover the remaining typed damage variants. The melee dispatch no longer carries redundant fallback damage literals where the typed attack identity already supplies the source value.
