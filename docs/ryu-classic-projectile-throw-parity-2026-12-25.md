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

The browser runtime advances all four Ryu projectile clips over their source label ranges at the source 30fps cadence: Shuriken (`shurikenStart`–`shurikenEnd`), Windmill Shuriken (`windmillShurikenStart`–`windmillShurikenEnd`), Art of Fire Wheel (`fireWheelStart`–`fireWheelEnd`) and Fire Dragon Ball (`fireDragonBallStart`–`fireDragonBallEnd`). The original `RyuProjectile` uses `AnimationTimers.ANIM_FAST_TMR` for all four. On Windmill contact with Ryu after its 300ms grace timer, `RyuProjectile.hitCharacter()` destroys the projectile and calls `AnimatedObject.hitCharacter()`, whose source implementation is an intentional no-op. There is no self-damage, catch animation or additional character-hit side effect to port. The dedicated Fire Dragon Ball and Jump Slash sounds remain unavailable in the supplied archives and unimplemented.

Fire Dragon Ball retains the source `PR_PASSTHROUGH_DEFEAT` enemy lifecycle: it is consumed by a surviving target and continues only when that hit defeats the target, so a separate repeat-hit ledger is unnecessary. Its `RyuProjectile.hitGround()` override delegates to `hitAttackableObject()`, which only processes `PR_PASSTHROUGH_ALWAYS`; because Fire Dragon Ball carries `PR_PASSTHROUGH_DEFEAT` instead, it passes through Brick, ItemBlock and ordinary solid terrain without invoking ground damage.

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

The projectile collision resolves the current frame from the same inclusive `fireDragonBallStart`–`fireDragonBallEnd` labels and 30fps cadence used by the renderer. The supplied SMBC 2.1.11 SWF was inspected directly: `RyuProjectile` frames 9–12 (the Fire Dragon Ball loop) each carry the extracted `hRect` `[-12, -12, 24, 24]`. Enemy collision uses the active frame's rectangle transformed from the exact draw registration point (`x`, `y + height / 2`) and facing. The source `hitGround()` path does not use this rectangle to damage blocks: `hitAttackableObject()` only processes `PR_PASSTHROUGH_ALWAYS`, while Fire Dragon Ball carries `PR_PASSTHROUGH_DEFEAT`. The 24×24 source rectangle therefore confirms the enemy AABB dimensions, and the AABB remains a fallback when a runtime sprite manifest lacks the source frame rectangle.

The read-only source's `RyuProjectile.fireDragonBall()` confirms the downward 600×0.75 trajectory, `PR_PASSTHROUGH_DEFEAT`, armor-pierce strength 6 and the dedicated `SFX_RYU_FIRE_DRAGON_BALL` cue. The cue's source symbol is `RyuFireDrgonBallSnd` (original spelling), Neither that buffer nor the Jump Slash sound appears in the checked-in extracted audio inventory or in any of the supplied Trilogy / Offline SWFs inspected (SMBC 1.2.03, 2.1.11, 3.1.21 and the Offline build). SMBC 1.2.03 contains other Ryu cues, but not these two. No substitute sound is mapped.

## Remaining source-asset requirement

The source declares both `SFX_RYU_FIRE_DRAGON_BALL` and `SFX_RYU_JUMP_SLASH`; the current checked-in extracted audio inventory contains neither. Both original sound effects remain blocked on the corresponding extracted source buffers becoming available. The generic synthesized `ryuSlash` fallback is not represented as original audio parity.


## Ryu per-type projectile cap

The source `Ryu.canThrowCurWeapon()` calls `getProjectileCountForType()` and rejects a throw when one `RyuProjectile` of the selected type is already in `PLAYER_PROJ_DCT` (`MAX_PROJECTILES_ON_SCREEN = 1`). The web port now checks the active player projectile of the selected Ryu weapon before starting either Classic Select or Classic Special throw flow, and again at the shared spawn boundary. A rejected second throw does not start its animation, debit Ninjitsu, or emit another projectile. The cap is per projectile type, not a global one-projectile cap.

Regression coverage launches a Windmill Shuriken, finishes the throw animation while the projectile remains active, then verifies a second Select press is rejected without ammo loss.


## Ryu source asset and audio inventory — 2026-12-25

The Ryu projectile animation timer is `RyuProjectile.MAIN_ANIM_TMR = AnimationTimers.ANIM_FAST_TMR`; `ANIM_FAST_TMR` is the source 30fps / approximately 33.33ms cadence. `RyuProjectile.checkFrame()` loops each projectile to its start label after its matching end label. The browser renderer now applies that exact cadence and inclusive label range to Shuriken, Windmill Shuriken and Fire Wheel as well as the previously ported Fire Dragon Ball. Missing extracted labels still fall back to the start label rather than selecting invented frame numbers.

The two requested original effects are `SFX_RYU_FIRE_DRAGON_BALL` (embedded symbol spelling `RyuFireDrgonBallSnd`) and `SFX_RYU_JUMP_SLASH`. Both supplied ZIP archives were checked for standalone audio files; neither archive contains WAV, MP3, OGG, M4A, FLAC or AAC files. Their SWFs were previously inventoried across Trilogy 1.2.03, 2.1.11, 3.1.21 and Offline; no matching named sound payload was found. The 1.2.03 SWF does contain other Ryu sounds, but not these two cues. No extracted buffer can be honestly registered from the supplied files, so the two original cues remain pending source audio assets.


## Ryu projectile damage parity (2026-12-25)

`DamageValue.as` defines `RYU_SHURIKEN = 300`, `RYU_WINDMILL_SHURIKEN = 300`, `RYU_ART_OF_FIRE_WHEEL = 400` and `RYU_FIRE_DRAGON_BALL = 400`. The web runtime's normalized damage values are therefore 3, 3, 4 and 4 respectively. Shuriken was incorrectly emitting 2 and Fire Wheel 3; both are corrected, with focused launch assertions. Windmill and Fire Dragon Ball already used their source values.
