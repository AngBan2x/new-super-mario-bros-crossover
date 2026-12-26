# Ryu Fire Dragon Ball — source-to-port gap and implementation status (2026-12-16)

## Status

The runtime implementation is present in the web port:

- `fire_dragon_ball` is a selectable Ryu subweapon unlocked by the original `UPG_fireDragonBall` pickup identifier.
- Each shot spends 5 Ninjitsu and emits the typed attack `ryu_fire_dragon_ball` with 400 source damage (4 normalized HP) and numeric pierce strength 6.
- Enemy collision implements `PR_PASSTHROUGH_DEFEAT` semantics independently from `pierce_always`; its `hitGround()` override does not damage Brick/ItemBlock because its attackable-ground helper only processes `PR_PASSTHROUGH_ALWAYS`.
- Ryu's projectile is emitted on the source `throw-2` event after 45ms; Ninjitsu is debited on that event rather than on the input edge.
- The renderer reproduces the six-frame (45ms/frame) throw sequences for standing, crouching, falling, climbing-forward and climbing-backward poses.
- The projectile renderer loops source frames 9–12 at the source 30fps cadence; the extracted sprite manifest contains `fireDragonBallStart` and `fireDragonBallEnd` at frames 9 and 12.
- Launch registration distinguishes all five source poses. Backward climbing reverses horizontal direction and uses the source 40px horizontal muzzle offset.

This is still **partial source parity**, not a completed 1:1 port. The SWF sprite manifest exposes an explicit `HRect` on all four Fire Dragon Ball animation frames (9–12): local bounds `[-12, -12, 24, 24]`. `HRect.getHitPoints()` transforms that rectangle with the projectile MovieClip, and the web port now uses the matching centered 24×24 collision box. The sprite's 20×20 visual layer is separate from this hit rectangle.

The audio absence was cross-checked against the supplied archives rather than inferred only from the current manifest. The 3.1.21 extracted SFX manifest has no Ryu cues. The 1.2.03 SWF contains named Ryu attack/damage/jump/star cues, but neither `RyuFireDrgonBallSnd` nor `RyuGetPickupSnd`; the 2.1.11 SWF and the Offline SWF inventory expose no named Ryu `DefineSound` cues. `SoundNames.as` defines the Fire Dragon Ball and pickup identifiers, but no matching sound payload was found in the supplied builds. No substitute sound is fabricated.

## Original source contract

### Upgrade and ammunition

From `src/com/smbc/characters/Ryu.as`:

- `RYU_FIRE_DRAGON_BALL` is in `OBTAINABLE_UPGRADES_ARR`, `NEVER_LOSE_UPGRADES`, `SINGLE_UPGRADES_ARR`, and `ICON_ORDER_ARR`.
- It consumes 5 units of Ninjitsu per shot.
- Ryu starts with Shuriken, not Fire Dragon Ball.
- The player enters a throw animation, and `checkFrame()` calls `addProjectile()` only on one of these frames: `throw-2`, `crouchThrow-2`, `fallThrow-2`, `climbThrow-2`, or `climbThrowBackwards-2`.
- `ATTACK_ANIM_TMR` is 45ms; the projectile frame is the second frame after the throw start.
- Climbing backward is selected when the directional input is opposite Ryu's facing.

### Projectile, trajectory and muzzle registration

From `src/com/smbc/projectiles/RyuProjectile.as`:

- Type: `TYPE_FIRE_DRAGON_BALL`.
- Source damage: `DamageValue.RYU_FIRE_DRAGON_BALL = 400`.
- Properties: `PR_PASSTHROUGH_DEFEAT` and `PR_PIERCE_AGG` with `PIERCE_STR_ARMOR_PIERCING` (strength 6).
- Starts at `fireDragonBallStart` and loops after `fireDragonBallEnd`.
- The extracted `HRect` is `[-12, -12, 24, 24]` on frames 9–12; the port uses width 24 and height 24 centered on the projectile origin.
- Base throw speed is 600; `vy = 600 * 0.75` and horizontal velocity is scaled by 0.75, yielding 450 px/s on both axes for the normal facing direction.
- Source muzzle offsets (horizontal from Ryu's center, vertical above Ryu's `ny`):
  - Standing: 30px, 42px; horizontal velocity follows facing.
  - Crouching: 26px, 32px; horizontal velocity follows facing.
  - Falling: 26px, 42px; horizontal velocity follows facing.
  - Climbing forward: 20px, 45px; horizontal velocity follows facing.
  - Climbing backward: 40px, 45px; horizontal velocity is opposite facing.
- Source sound constant is `SFX_RYU_FIRE_DRAGON_BALL`; `SoundNames.as` spells the embedded suffix `FireDrgonBall` (source typo preserved).

The generic `Projectile.as` collision confirmation path distinguishes `PR_PASSTHROUGH_ALWAYS` from `PR_PASSTHROUGH_DEFEAT`. The latter is not unconditional piercing.

## Current implementation gaps

1. **Audio:** locate and extract the original embedded Fire Dragon Ball and Ryu pickup sounds, then register them in the extracted SFX manifest and sound manager. The supplied 1.2.03, 2.1.11, 3.1.21 and Offline SWFs contain no matching named payload.
2. **Browser acceptance:** add a dedicated Playwright run that acquires the upgrade in-game and verifies the visible throw/projectile sequence, all five poses and audio once the original sounds are recovered. Unit coverage already checks the 45ms event boundary, ammo debit, all five muzzle registrations and defeat-only enemy collision.

## 2026-12-25 continuation

The source-to-port review confirms the existing Fire Dragon Ball runtime values against `RyuProjectile.fireDragonBall()`: 600px/s base speed scaled to 450px/s horizontally, +450px/s vertically, 400 source damage (4 normalized HP), armor-piercing strength 6, defeat-only pass-through, 24×24 HRect and 5 Ninjitsu. A new regression locks the 45ms launch boundary, standing muzzle offset, trajectory, damage, pierce strength and ammo debit.

The original Fire Dragon Ball SFX remains intentionally unimplemented. The checked Trilogy archive contains the 1.2.03, 2.1.11 and 3.1.21 SWFs; the Offline archive contains its SWF and SMBC4 package. The existing source/audio inventory found no matching named embedded sound payload, and `public/assets/extracted/sfx-manifest.json` has no Ryu sound entries. Mapping another character's fire sound would not be source parity, so no substitute is wired.

## Verification evidence

- Focused Vitest after the timing/animation work: 352 tests passed across `physicsCollision.test.ts` and `attackdamagecatalog.test.ts`.
- Latest full validation: `bun run lint` passed; Vitest passed 719/719 across 24 files; `bun run build` passed (605.03 kB main JS chunk, existing >500 kB warning); `git diff --check` passed.
- Latest local Playwright smoke suite passed 4/4: Attack Strength persistence, application boot, Mario run launch and Mega Man primary-weapon input.
- GitHub Actions runs [#49816070537](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49816070537) (`8825322`), [#49817808107](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49817808107) (`93e7e7e`) and [#49819740969](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49819740969) (`1e880a4`) all passed, including tests, type-check, build and browser smoke tests.

## Source files inspected

- `src/com/smbc/characters/Ryu.as`
- `src/com/smbc/projectiles/RyuProjectile.as`
- `src/com/smbc/projectiles/Projectile.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/data/SoundNames.as`
- `src/com/smbc/data/AnimationTimers.as`
- `public/assets/extracted/sprites-manifest.json`
- `public/assets/extracted/sfx-manifest.json`

Original ActionScript remains read-only. This document records source facts and the remaining implementation work; it does not claim full gameplay or manual acceptance.
