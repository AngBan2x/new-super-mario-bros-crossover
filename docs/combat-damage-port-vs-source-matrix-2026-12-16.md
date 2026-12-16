# Combat Damage Port-vs-Source Matrix — 2026-12-16

## Purpose

This matrix joins the source constants in DamageValue.as with the numeric damage currently emitted by the web port. It is an implementation planning artifact, not a runtime change. The candidate normalized value is source damage / 100 at AttackStrength Normal; the original applies the selected multiplier and truncates in source integer units before that conversion.

## Implemented attack families

| Attack identity | Original source damage (AS3) | Normalized candidate | Current port damage / behavior | Status |
|---|---:|---:|---:|---|
| mario_fireball | 1000 | 10 | 1 | Mismatch |
| mario_hammer | int.MAX_VALUE / 4 | effectively instant defeat | thrown projectile 3; attached contact uses 999999 | Policy/behavior mismatch |
| bill_normal_shot | 100 | 1 | 1 | Numeric match |
| bill_machine_gun | 125 | 1.25 | 1.25 | Numeric match |
| bill_spread | 125 | 1.25 | 1.25 | Numeric match |
| bill_laser | 100 | 1 | 1 | Numeric match |
| bill_flare | 200 | 2 | 2 | Numeric match |
| link_sword | 200 / 275 / 400 by level; Zelda skins 150 / 225 / 350 | 2 / 2.75 / 4; Zelda 1.5 / 2.25 / 3.5 | 2 or 3 | Missing level distinction and skin mapping |
| link_arrow | 350 | 3.5 | 2 | Mismatch |
| link_bomb | 800 | 8 | 4 | Mismatch |
| link_sword_beam | 200 | 2 | 2 | Numeric match |
| link_boomerang | no HP damage; stop/reverse control effect | no damage | special stop/reverse path | Preserve as non-damaging |
| megaman_buster | 100 | 1 | 1 | Numeric match |
| bass_buster | 50 | 0.5 | 1 | Mismatch |
| megaman_charge_shot | full normal charge 300; weak normal charge 200 | 3 / 2 | 4; weak charge not implemented | Mismatch and missing variant |
| megaman_metal_blade | 150 | 1.5 | 2 | Mismatch |
| megaman_pharaoh_shot | small / medium / big 150 / 200 / 400 | 1.5 / 2 / 4 | 3; charge stages not implemented | Mismatch and missing variants |
| megaman_flame_blast | 350 (bullet and flame) | 3.5 | 3 | Mismatch |
| megaman_hard_knuckle | 800 | 8 | 3 | Mismatch |
| megaman_screw_crusher | 175 | 1.75 | 3 | Mismatch |
| megaman_water_shield | 275 | 2.75 | 2 | Mismatch |
| samus_beam | short / long 150 | 1.5 | 1 | Mismatch |
| samus_ice_beam | 125 | 1.25 | 1 | Mismatch |
| samus_wave_beam | 225 | 2.25 | 2 | Mismatch |
| samus_missile | 400 | 4 | 3 | Mismatch |
| samus_morph_bomb | 400 | 4 | 3 | Mismatch |
| samus_screw_attack | int.MAX_VALUE / 4 | effectively instant defeat | 3 | Policy/behavior mismatch |
| simon_whip | short / morning star / flame 200 / 275 / 400 | 2 / 2.75 / 4 | 2 or 3; port has no distinct level-2 state | Missing variant |
| simon_dagger | 300 | 3 | 2 | Mismatch |
| simon_axe | 350 | 3.5 | 3 | Mismatch |
| simon_cross | 300 | 3 | 2 | Mismatch |
| simon_holy_water | bottle 50 | 0.5 | 2 before ground conversion | Bottle mismatch |
| simon_holy_water_flame | flame 200 | 2 | 2 after ground conversion | Numeric match |
| ryu_slash | 400 | 4 | 3 | Mismatch |
| ryu_jump_slash | 800 | 8 | 3 | Mismatch |
| ryu_shuriken | 300 | 3 | 2 | Mismatch |
| ryu_windmill_shuriken | 300 | 3 | 3 | Numeric match |
| ryu_fire_wheel | 400 | 4 | 3 | Mismatch |
| sophia_normal_shot | 100 | 1 | 1 | Numeric match |
| sophia_hyper_shot | 200 | 2 | 2 | Numeric match |
| sophia_crusher_shot | 300 | 3 | 3 | Numeric match |
| sophia_triple_missile | 400 | 4 | 3 | Mismatch |
| sophia_homing_missile | 400 | 4 | 3 | Mismatch |

## Source-only attack families

These have source damage constants but no current equivalent port producer, so they are not included as runtime mappings yet:

- Mega Man/Bass Super Arm: 800; debris: 250.
- Mega Man charge kick: 350.
- Mega Man Magma Bazooka: 100; charged Magma Bazooka: 300.
- Pit short/long/fire arrows, fireball, and shield: 300.
- Ryu Fire Dragon Ball: 400.

## Dynamic source selection that the catalog must preserve

- Link sword: source skin IDs for Zelda variants are 7, 15, and 17; those skins use 150/225/350 instead of 200/275/400. The port now uses resolveSourceSkinNum to map curated Link menu values to original BMD indices for both sprite sheets and palette rows. The same mapping feeds Zelda sword damage variants 7/15/17 without changing persisted menu values.
- Link sword level: original level 1/2/3 follows base, Mushroom, and Magic Sword state.
- Simon whip: source setWhipLevel selects short whip 200, morning star 275, or flame whip 400. The current port's pickup handling sets whipLevel3 for both Mushroom and Fire Flower, so its level-2 state is not represented faithfully.
- Ryu: original Ryu.as selects sword 400 or jump slash 800. The port now preserves the identity distinction, but both current numeric damage values are still 3.
- Mega Man/Bass charge: source normal weak/full charge are 200/300. The current port only emits its full-charge projectile; the existing legacy fire-charge constants are not treated as active normal charge behavior.
- Pharaoh Shot: the normal source producer creates the low/default shot (150); Pharaoh Balloon charge stages can create medium/big shots (200/400). The port currently emits only the low/default projectile and has no balloon charge/launch lifecycle; the catalog maps only the implemented low variant.
- Mario/Luigi HammerWeapon and Samus Screw Attack use effectively unbounded source damage (int.MAX_VALUE / 4). They require an explicit instant-defeat policy, not an arbitrary finite value in the catalog.

## Migration rules

1. Keep source damage in integer AS3 units in the catalog.
2. Apply AttackStrength to source units and truncate with Math.trunc before dividing by 100, exactly once.
3. Keep special policies explicit: finite damage, instant defeat, control-only/no HP damage, and source-only/not implemented.
4. Resolve dynamic variants from explicit character, upgrade, charge, and source-skin context. Do not infer source damage from projectile kind or current legacy damage.
5. Preserve projectile identity, hit suppression, pierce strength, properties, and per-attack hit lifecycle when dispatching the resolved damage.
6. Do not migrate enemy HP, Bowser context, Koopa/Crab thresholds, or Brick damage in separate partial steps.

## Evidence inspected

- Original: src/com/smbc/data/DamageValue.as; Link.as; Simon.as; Ryu.as; MegaManProjectile.as; HammerWeapon.as; SamusShot.as; SophiaBullet.as; BillBullet.as.
- Port: src/engine/combat.ts; src/engine/enemies.ts; src/engine/combatdamage.ts; src/data/catalog.ts; src/types.ts.
- Related audits: combat-attack-damage-source-audit-2026-12-15.md, combat-migration-dependency-audit-2026-12-15.md, and typed-attack-identity-coverage-audit-2026-12-16.md.

## Verification boundary

The typed descriptor catalog is implemented and unit-tested for all currently emitted attack identities, but is not wired into damageEnemy() yet. Source-only attacks and unimplemented charge variants remain outside the runtime catalog. No attack damage, enemy HP, hitbox, collision, or AttackStrength runtime behavior changed by the catalog. The Holy Water bottle-to-flame transition now changes attack identity only. Manual original-vs-port comparisons remain required.
