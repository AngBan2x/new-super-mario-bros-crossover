# Ryu Fire Dragon Ball — source-to-port gap and implementation status (2026-12-16)

## Status

The runtime implementation is present in the web port:

- `fire_dragon_ball` is a selectable Ryu subweapon unlocked by the original `UPG_fireDragonBall` pickup identifier.
- Each shot spends 5 Ninjitsu and emits the typed attack `ryu_fire_dragon_ball` with 400 source damage (4 normalized HP) and numeric pierce strength 6.
- Collision implements `PR_PASSTHROUGH_DEFEAT` semantics independently from `pierce_always`.
- Renderer dispatch references the source `RyuProjectile/fireDragonBallStart` label.
- Launch registration now distinguishes standing, crouching, falling, climbing-forward, and climbing-backward. The backward-climb shot reverses horizontal direction and uses the source 40px horizontal muzzle offset.

This is still **partial source parity**, not a completed 1:1 port. The web port currently emits the projectile immediately on the subweapon input rather than at Ryu's source `throw-2` animation frame (45ms after the throw begins). The player throw animation sequence is not yet rendered. The projectile renderer selects `fireDragonBallStart` but does not yet reproduce the source start-to-end animation loop. The extracted sprite manifest does contain both `fireDragonBallStart` and `fireDragonBallEnd` labels (frames 9 and 12 respectively); previous notes claiming those labels were absent were incorrect and are superseded here.

The extracted frame records expose the sprite layer placement (`skin` at -20,-20) but do not expose an authoritative collision rectangle for this projectile. The port's 28×28 collision box remains provisional pending a source hitbox extraction/inspection. The extracted `sfx-manifest.json` does not contain `SFX_RYU_FIRE_DRAGON_BALL` or `SFX_RYU_GET_PICKUP`; no substitute sound is fabricated.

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

1. **Animation event timing:** emit at the source second throw frame after 45ms, not immediately on input.
2. **Player throw animation:** render the correct stand/crouch/fall/climb-forward/climb-backward throw frame sequence and its 45ms frame cadence.
3. **Projectile animation:** loop source labels `fireDragonBallStart` through `fireDragonBallEnd` using the source projectile animation cadence.
4. **Hitbox:** inspect source SWF clip/hit-test geometry; current 28×28 box is provisional.
5. **Audio:** locate and extract the original embedded Fire Dragon Ball and Ryu pickup sounds, then register them in the extracted SFX manifest and sound manager.
6. **Acceptance:** add browser-level checks for throw-frame timing, all five muzzle registrations, visual animation, ammo debit, collision pass-through and audio playback.

## Verification evidence

- Focused Vitest after the backward-climb registration change: 352 tests passed across `physicsCollision.test.ts` and `attackdamagecatalog.test.ts`.
- Latest full validation after the change: `bun run lint` passed; Vitest passed 719/719 across 24 files; `bun run build` passed (603.39 kB main JS chunk, existing >500 kB warning); `git diff --check` passed.
- Latest local Playwright smoke suite passed 4/4, including Attack Strength persistence, application boot, Mario run launch and Mega Man primary-weapon input. The settings test that previously timed out passed on this rerun (21s).
- GitHub Actions run [#49813988854](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49813988854) for `5f36d97` completed successfully, including tests, type-check, build and browser smoke tests. The new follow-up commit still requires its own CI run.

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
