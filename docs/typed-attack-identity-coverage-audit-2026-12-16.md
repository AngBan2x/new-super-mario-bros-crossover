# Typed Attack Identity Coverage Audit — 2026-12-16

## Result

The web port now carries a typed source-attack identity for each player attack family currently implemented by its ten selectable character IDs (Mario, Luigi, Link, Mega Man, Bass, Samus, Simon, Bill, Ryu, and Sophia). Luigi shares the port's Mario hammer/fireball attack families where the implementation is shared.

This audit covers identity propagation, not combat-value parity. Damage values remain on the legacy port scale until the coordinated source-damage / enemy-health migration.

## Current identity coverage

| Character | Attack identities currently represented |
|---|---|
| Mario / Luigi | mario_fireball, mario_hammer |
| Link | link_sword, link_boomerang, link_bomb, link_arrow, link_sword_beam |
| Mega Man | megaman_buster, megaman_charge_shot, megaman_metal_blade, megaman_pharaoh_shot, megaman_flame_blast, megaman_hard_knuckle, megaman_screw_crusher, megaman_water_shield |
| Bass | bass_buster; shared implemented Mega Man-family secondary producers are tagged only when their subweapon matches |
| Samus | samus_screw_attack, samus_missile, samus_morph_bomb, samus_beam, samus_ice_beam, samus_wave_beam |
| Simon | simon_whip, simon_dagger, simon_axe, simon_cross, simon_holy_water (bottle), simon_holy_water_flame |
| Bill | bill_normal_shot, bill_machine_gun, bill_spread, bill_laser, bill_flare |
| Ryu | ryu_slash, ryu_jump_slash, ryu_shuriken, ryu_windmill_shuriken, ryu_fire_wheel |
| Sophia | sophia_normal_shot, sophia_hyper_shot, sophia_crusher_shot, sophia_triple_missile, sophia_homing_missile |

## Propagation audit

- Melee dispatch passes identity directly to damageEnemy() for Samus Screw Attack, Link sword, Simon whip, and Ryu normal/jump slash.
- Generic projectile collision forwards ProjectileEntity.attackId.
- Bill and Sophia use dedicated collision branches; those branches now explicitly forward the identity too.
- Link bomb and Samus morph-bomb explosion dispatch preserve the originating projectile identity.
- Mario/Luigi's held/overhead hammer contact now uses mario_hammer, matching the thrown hammer's family.
- The Atom screen-clear pickup intentionally remains outside the attack catalog; it is a global instant-defeat effect rather than a character attack.

## Source attacks not yet implemented in the port

These source families must remain explicit parity gaps, not be mapped to unrelated port attacks:

- Pit is present in the original source (Pit.as, PitProjectile.as) but is not one of the port's selectable CharacterId values and has no player-combat producer.
- Ryu Fire Dragon Ball has source projectile types but no current port producer.
- Mega Man Super Arm / debris, Magma Bazooka, and Pharaoh Balloon projectile lifecycle have no equivalent current port producer.
- The original source distinguishes weak and strong Mega Man charge shots. The current port emits its existing full-charge projectile only; weak-charge behavior is not represented.
- Mega Man charge kick is a source attack-damage entry but has no current player-combat producer.
- Additional non-selectable source characters/projectiles (for example Fighter, Thief, and Black Mage) are outside the current port's playable character set.

The current shared Mega Man/Bass producer only assigns a Mega Man secondary identity when the actual selected subweapon is one of Pharaoh Shot, Flame Blast, Hard Knuckle, or Screw Crusher. It does not assign those identities to Samus or Sophia's shared missile producer. Samus missile identity is assigned only for p.type === 'samus'.

## Damage migration remains blocked

Identity coverage is a prerequisite, not permission to migrate damage independently. The following source differences still need to be represented in a single coordinated change. Link's curated menu skin values now map explicitly to original AS3 BMD indices through CharacterSkinDef.sourceSkinNum. The shared resolveSourceSkinNum helper is used by both asset loading (sprite and palette rows) and the source damage catalog, while persisted menu values remain unchanged:

- Dynamic source damage: Link sword levels and Zelda-skin variant; Simon whip tiers; Ryu jump slash; Mega Man Pharaoh Balloon medium/full charge variants; player/upgrade-specific Bowser HP.
- Source integer truncation after AttackStrength multiplication, before conversion from source units.
- Complete enemy HP profiles and max HP, including Bowser character/configuration, flying/walking Koopa health, Crab fireball transition, and FireEnemy zero-HP/pierce semantics.
- Direct-defeat and special policies: Screw Attack, HammerWeapon, shell/hammer interactions, Atom, and Link boomerang's stop/reverse behavior.
- Hit lifecycle: repeated hits, per-target suppression, Ryu windmill delay, Bill projectile cleanup, armor/pierce, status effects and melee hit windows.
- Brick damage is a separate source path and must not inherit enemy damage migration accidentally.

A typed attack-damage descriptor/catalog now resolves implemented identities using Link source-skin mapping, Link sword upgrades, Simon power tier, and attack phases. It returns finite source damage, instant-defeat, or control-only policies for all currently emitted identities; source-only attacks and unimplemented charge variants are excluded until their producers exist. It is covered by table-driven unit tests but intentionally remains disconnected from damageEnemy(). The source enemy-health descriptor now covers all current EnemyKind values, Bowser player/configuration context, Koopa thresholds, Crab fireball transitions, and FireEnemy's zero-health special case. It is unit-tested but remains disconnected from makeEnemy(). The next implementation unit is coordinated runtime integration of both catalogs into enemy creation and damageEnemy(), including all thresholds and exception policies.

## Evidence

- Current port: src/types.ts, src/engine/combat.ts, src/engine/enemies.ts.
- Original source classes inspected across src/com/smbc/projectiles/ and character classes; original source remains read-only.
- Related audits: combat-migration-dependency-audit-2026-12-15.md, combat-attack-damage-source-audit-2026-12-15.md, megaman-bass-secondary-attack-identity-2026-12-16.md, and remaining-player-projectile-attack-identities-2026-12-16.md.

## Verification

This audit documents the current identity coverage and outstanding source-only attacks. Runtime identity propagation was validated with lint, unit tests, build, and Playwright smoke/settings flows. It does not claim full combat parity or replace original-game manual acceptance.
