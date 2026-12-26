# Ryu Classic projectile launch and Windmill lifecycle (2026-12-25)

## Source contract

The read-only ActionScript source defines `ATTACK_ANIM_TMR = 45ms`. Ryu's `THROW_PROJECTILE_FRAMES_DCT` contains the second-frame labels for standing, crouching, falling and both wall-climb throw directions. `Ryu.checkFrame()` creates the projectile only when the current label matches; `addProjectile()` checks the selected weapon's reserve and decrements Ninjitsu after adding the projectile. The web port represents this boundary with the same 45ms frame interval and keeps the throw animation locked for its 270ms sequence.

RyuProjectile source launch registrations:
- Standing: horizontal offset 30px, vertical offset 42px.
- Crouching: horizontal offset 26px, vertical offset 32px.
- Falling: horizontal offset 26px, vertical offset 42px.
- Climbing forward: horizontal offset 20px, vertical offset 45px.
- Climbing backward: horizontal offset 40px, vertical offset 45px, projectile direction opposite Ryu's facing.

## Weapon trajectories

| Weapon | Source launch velocity | Ninjitsu |
| --- | --- | ---: |
| Shuriken | 600px/s horizontally | 3 |
| Windmill Shuriken | 800px/s horizontally; 800px/s cap | 5 |
| Art of Fire Wheel | 600px/s initial; horizontal component ×0.75; vertical −450px/s | 5 |
| Fire Dragon Ball | 600px/s initial; horizontal component ×0.75; vertical +450px/s | 5 |

The port creates one Art of Fire Wheel projectile (the source MovieClip contains the weapon's visual effect) and applies `PR_PASSTHROUGH_DEFEAT`: it continues only when the enemy was defeated by that hit.

## Windmill Shuriken lifecycle and contacts

The original Windmill Shuriken is not a one-way projectile that turns around after a fixed delay. It remains updated off-screen and applies a spring acceleration around Ryu:
- Horizontal acceleration magnitude: 2300px/s².
- Reversal threshold: 50px from Ryu.
- Horizontal speed cap: 800px/s.
- Vertical tracking speed: 85px/s toward Ryu's vertical midpoint.
- Character collision is enabled after the source 300ms grace timer.
- Enemy contact uses its own SWF hit rectangle, passthrough/armor-piercing properties, source hit de-duplication dictionaries and the enemy 250ms Ryu hit-delay timer.

The web port keeps the Windmill alive off-screen, ports the spring/reversal/vertical tracking, removes it on eligible contact with Ryu using the extracted projectile `hRect` when available (AABB fallback otherwise), and uses the source hit rectangles and per-enemy delay for enemy damage. Enemy delay is 250ms, confirmed by `Enemy.MIN_HIT_DELAY_TMR_DUR_RYU`.

## Remaining fidelity boundary

The browser runtime now advances Fire Dragon Ball across the actual `fireDragonBallStart` through `fireDragonBallEnd` SWF label range at the source 30fps cadence. Other Ryu projectile timelines are not yet fully reproduced. The source Fire Dragon Ball SFX (`SFX_RYU_FIRE_DRAGON_BALL`) also has no corresponding `SoundCue` in the web audio catalog and remains unported. On Ryu contact, the port removes the Windmill after the source grace period; it does not emulate any additional character-hit side effects from the inherited ActionScript `Projectile.hitCharacter()` path. That distinction remains explicit rather than assuming self-damage or a catch animation.

Fire Dragon Ball retains the source `PR_PASSTHROUGH_DEFEAT` enemy lifecycle: it is consumed by a surviving target and continues only when that hit defeats the target, so a separate repeat-hit ledger is unnecessary. Its tile path is limited to attackable Brick/ItemBlock contacts; ordinary solid terrain is not treated as a projectile collision by the Ryu-specific override.

## Regression coverage

- Launch does not create a projectile or spend Ninjitsu before the 45ms frame boundary.
- Shuriken launch speed and cost.
- Windmill launch speed, persistent lifetime and spring state.
- Fire Wheel single-projectile count and source velocity.
- Fire Dragon Ball timing, cost and posture-specific muzzle positions.
- Existing Windmill enemy hitbox and hit-delay tests remain in place.

## Additional Windmill block interaction audit

A follow-up review found that the web port's generic `pierce_always` tile shortcut skipped all tile contacts. The source `RyuProjectile.hitGround()` explicitly calls `hitAttackableObject()` for attackable ground objects, while `Projectile.hitGround()` forwards `PR_PASSTHROUGH_ALWAYS` contacts to `confirmedHitProj()`. Windmill therefore damages bricks/item blocks and continues through them.

The port now checks overlapping brick/item-block tiles without treating ordinary solid terrain as a collision. It tracks the tile IDs overlapped in the previous update, mirroring source `C_HIT_DCT/L_HIT_DCT`, so continuous overlap damages a tile once rather than once per frame. Regression coverage asserts the source 300-point damage, continued projectile lifetime, and no repeated damage while overlap persists.

Source damage constants: `DamageValue.RYU_WINDMILL_SHURIKEN = 300`; source projectile damage is passed to the block using the same 100-point damage scale as other projectiles.


## Fire Dragon Ball source-frame collision

The projectile collision resolves the current frame from the same inclusive `fireDragonBallStart`–`fireDragonBallEnd` labels and 30fps cadence used by the renderer. The supplied SMBC 2.1.11 SWF was inspected directly: `RyuProjectile` frames 9–12 (the Fire Dragon Ball loop) each carry the extracted `hRect` `[-12, -12, 24, 24]`. Collision uses the active frame's rectangle transformed from the exact draw registration point (`x`, `y + height / 2`) and facing, for both Brick/ItemBlock overlap and enemy overlap. That source rectangle is 24×24, so it confirms the existing AABB dimensions rather than changing them. The AABB remains a fallback when a runtime sprite manifest lacks the source frame rectangle.

The read-only source's `RyuProjectile.fireDragonBall()` confirms the downward 600×0.75 trajectory, `PR_PASSTHROUGH_DEFEAT`, armor-pierce strength 6 and the dedicated `SFX_RYU_FIRE_DRAGON_BALL` cue. The cue's source symbol is `RyuFireDrgonBallSnd` (original spelling), Neither that buffer nor the Jump Slash sound appears in the checked-in extracted audio inventory or in any of the supplied Trilogy / Offline SWFs inspected (SMBC 1.2.03, 2.1.11, 3.1.21 and the Offline build). SMBC 1.2.03 contains other Ryu cues, but not these two. No substitute sound is mapped.

## Remaining source-asset requirement

The source declares both `SFX_RYU_FIRE_DRAGON_BALL` and `SFX_RYU_JUMP_SLASH`; the current checked-in extracted audio inventory contains neither. Both original sound effects remain blocked on the corresponding extracted source buffers becoming available. The generic synthesized `ryuSlash` fallback is not represented as original audio parity.


## Ryu per-type projectile cap

The source `Ryu.canThrowCurWeapon()` calls `getProjectileCountForType()` and rejects a throw when one `RyuProjectile` of the selected type is already in `PLAYER_PROJ_DCT` (`MAX_PROJECTILES_ON_SCREEN = 1`). The web port now checks the active player projectile of the selected Ryu weapon before starting either Classic Select or Classic Special throw flow, and again at the shared spawn boundary. A rejected second throw does not start its animation, debit Ninjitsu, or emit another projectile. The cap is per projectile type, not a global one-projectile cap.

Regression coverage launches a Windmill Shuriken, finishes the throw animation while the projectile remains active, then verifies a second Select press is rejected without ammo loss.
