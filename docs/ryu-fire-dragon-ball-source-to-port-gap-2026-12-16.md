# Ryu Fire Dragon Ball Source-to-Port Gap — 2026-12-16

## Status

The original attack is confirmed in the read-only ActionScript source, but the web port has no corresponding producer, selectable upgrade, typed attack identity, or renderer mapping. This document records the source contract before implementation; it does not claim the attack is ported.

## Original source contract

### Upgrade and ammunition

From `src/com/smbc/characters/Ryu.as`:

- `RYU_FIRE_DRAGON_BALL` is part of `OBTAINABLE_UPGRADES_ARR`, `NEVER_LOSE_UPGRADES`, `SINGLE_UPGRADES_ARR`, and `ICON_ORDER_ARR`.
- It consumes 5 units from Ryu's Ninjitsu reserve per shot (`AMMO_DEPLETION_ARR`).
- Ryu starts with Shuriken, not Fire Dragon Ball.
- All thrown Ryu projectiles are created by `addProjectile()` after the source throw animation reaches one of its projectile frames. The common path checks ammo before creating the projectile and debits the selected weapon's cost after creation.
- The original weapon's pickup identifier is `PickupInfo.RYU_FIRE_DRAGON_BALL`.

### Projectile and collision

From `src/com/smbc/projectiles/RyuProjectile.as`:

- Type: `TYPE_FIRE_DRAGON_BALL`.
- Source damage: `DamageValue.RYU_FIRE_DRAGON_BALL = 400` (4 normalized port HP at AttackStrength Normal).
- Adds `PR_PASSTHROUGH_DEFEAT`: the projectile is allowed to continue only when the struck attackable object has been defeated; a surviving target consumes/blocks it.
- Adds `PR_PIERCE_AGG` with `PIERCE_STR_ARMOR_PIERCING` (numeric strength 6).
- Starts at `fireDragonBallStart` and loops at `fireDragonBallEnd`.
- Throw speed is 600. Direction follows Ryu's standing/crouching/falling/climbing throw registration; the projectile uses `vy = 600 * 0.75` and scales horizontal velocity by 0.75.
- Sound: `SFX_RYU_FIRE_DRAGON_BALL`.

The generic original projectile confirmation path in `Projectile.as` preserves the distinction between `PR_PASSTHROUGH_ALWAYS` and `PR_PASSTHROUGH_DEFEAT`. The latter must not be approximated as unconditional piercing.

## Current web-port gap

Repository search of `src/types.ts`, `src/engine/combat.ts`, and `src/engine/renderer.ts` found only Ryu's Shuriken, Windmill Shuriken, and Art of Fire Wheel projectile producers. There is no `fire_dragon_ball` subweapon or upgrade identifier. Current Ryu projectile identities cover `ryu_shuriken`, `ryu_windmill_shuriken`, and `ryu_fire_wheel`; no Fire Dragon Ball identity is emitted. Renderer dispatch has no Fire Dragon Ball frame-label mapping.

The port's ordinary projectile collision currently consumes a projectile unless it is marked `pierce_always` (or another explicit special case applies). That is not equivalent to source `PR_PASSTHROUGH_DEFEAT`.

## Required implementation slice

1. Add the Fire Dragon Ball upgrade/pickup and subweapon identity through the same Ryu loadout, weapon-selection, ammo-cost, and persistence pathways used by the existing Ryu weapons.
2. Emit a distinct `ryu_fire_dragon_ball` attack identity and map source damage 400.
3. Reproduce source throw registration for standing, crouching, falling, climbing-forward, and climbing-backward states; keep the original animation-frame firing trigger.
4. Implement conditional pass-through: after a hit, retain the projectile only if the target was defeated by that hit; otherwise consume it. Do not reuse `pierce_always`.
5. Pass numeric piercing strength 6 so Beetle/SpikeTop/Spiny resistance 5 is pierced, while FireEnemy resistance 11 still blocks the attack.
6. Add the source animation labels and source sound mapping only after confirming the corresponding SWF clip/audio assets and label names in the supplied original asset set.
7. Test ammo debit (5), damage (400 source units), resistance thresholds 5/11, pass-through-on-defeat vs stop-on-survival, throw direction/velocity, and projectile cleanup.

## Evidence

- Original read-only source: `src/com/smbc/characters/Ryu.as`, `src/com/smbc/projectiles/RyuProjectile.as`, `src/com/smbc/projectiles/Projectile.as`, and `src/com/smbc/data/DamageValue.as`.
- Current port search: `src/types.ts`, `src/engine/combat.ts`, `src/engine/renderer.ts`, and `src/engine/combatdamage.ts`.
- Related gap inventory: `remaining-player-projectile-attack-identities-2026-12-16.md`, `projectile-pierce-strength-audit-2026-12-13.md`, and `combat-damage-port-vs-source-matrix-2026-12-16.md`.

Original ActionScript remains read-only. This audit is a source contract, not implementation or manual gameplay acceptance.
