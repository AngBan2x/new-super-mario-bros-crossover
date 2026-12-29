# Pharaoh Balloon source-to-port audit — 2026-12-16

## Scope

Audit and implement the original Mega Man/Bass Pharaoh Shot hold/release behavior in the web port. Original ActionScript under `src/com/` remains read-only.

## Source contract verified

Sources:
- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/projectiles/Projectile.as`
- `src/com/smbc/data/AnimationTimers.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/characters/MegaMan.as`
- `src/com/smbc/characters/Bass.as`

Behavior:
- `MegaManBase.attackIfPossible()` snapshots `megaManProjectileCount` and compares it with `NUM_PHARAOH_SHOTS_ALLOWED` (1) before creating the ordinary Pharaoh Shot. That count includes every active `MegaManProjectile` in `PLAYER_PROJ_DCT`, not only Pharaoh shots. The ordinary shot costs 4 energy only when it is created.
- If at least 8 weapon energy remains, a separate `TYPE_PHARAOH_BALLOON` is created and attached to the character. The balloon's 8-unit debit occurs only when it launches.
- The balloon is initially invisible and non-hittable for 250 ms, then starts `pharaohBalloonStart`; it follows the character's horizontal center within ±20 px and tracks `hTop - 30` vertically.
- Balloon animation timer is `AnimationTimers.DEL_SLOW = 100 ms`. The `pharaohChargeLevel2` transition changes damage to MEDIUM (200 source hundredths = 2 port HP). The end of `pharaohBalloonEnd` changes to the repeating big animation, FULL charge (400 = 4 port HP).
- Damage tiers from `DamageValue.as`: SMALL 150 (1.5 HP), MEDIUM 200 (2 HP), BIG 400 (4 HP). Balloon starts with BIG damage but is protected by `stopHit` until it appears; subsequent animation callbacks set the actual charge tier.
- Releasing the attack button while Pharaoh Shot is selected launches only when charge level is at least MEDIUM. LOW charge simply destroys the balloon without launching a projectile.
- Launch creates `TYPE_PHARAOH_SHOT` with the balloon's charge level, plays the throw animation, and debits 8 weapon energy using the balloon projectile type.
- Releasing while sliding defers launch until slide ends.
- If the balloon hits an enemy, `attackObjNonPiercing()` applies `vy = -350`, then sets horizontal speed to ±450 based on which side of the enemy the balloon occupies. It detaches from the character and stops hitting enemies.
- A FULL charged Pharaoh Shot has `PR_PASSTHROUGH_DEFEAT`: it continues only if the enemy hit is defeated. SMALL and MEDIUM shots do not have this behavior.
- Both Mega Man and Bass list the balloon's 8-unit ammo debit. Pharaoh Shot's ordinary shot debit is 4.
- Pharaoh projectile animation uses the source slow timer (100 ms). Sprite manifest labels/frames: `pharaohBalloonStart` frame 43, `pharaohChargeLevel2` frame 47, `pharaohBalloonEnd` frame 50, `pharaohSmall` frame 51, `pharaohMedium` frame 52, and `pharaohBigStart/End` frames 53–54.

## Implemented in the web port

- Added a distinct `pharaoh_balloon` projectile lifecycle for both Mega Man and Bass.
- Preserved the ordinary 4-energy shot, source muzzle offset (±38 px, 26 px grounded / 34 px airborne), 450 px/s speed, 32×32 hitbox, and 1.5 HP damage.
- Enforced the source one-active-`MegaManProjectile` initial-shot cap across the Mega Man projectile kinds currently represented in the port (Mega/Bass Buster, Metal Blade, Pharaoh Shot/Balloon, Flame Blast, Hard Knuckle, Screw Crusher, and Water Shield orb); unrelated character projectiles do not consume this cap. A suppressed initial shot is not charged, while a separately affordable balloon may still be created.
- Added the 250 ms invisible/non-colliding delay, 100 ms animation progression, MEDIUM/FULL charge thresholds (500/800 ms after appearance, from MovieClip labels 43→47→50→53), and attached position leash.
- Added release-to-launch, LOW cancellation, 8-energy debit, 2/4 HP damage tiers, directional 450 px/s launch with source diagonal 0.75 scaling, and source muzzle registration on launch.
- Added slide-release deferral and launch when the slide timer ends.
- Added balloon enemy-contact deflection using the source enemy-relative ±450 horizontal speed and -350 vertical impulse. Deflection occurs only when the target rejects the default pierce property; a defeated susceptible target is passed through as required by `PR_PASSTHROUGH_DEFEAT`. The source `stopHit` state is preserved after deflection so a detached balloon cannot damage a second enemy.
- Added conditional defeat pass-through only for FULL charged Pharaoh Shots.
- Added source-frame-backed rendering for balloon and launched shot states. The hidden initial delay is also excluded from tile and enemy collision.

## Remaining gaps / acceptance limits

- No dedicated Playwright scenario yet obtains Pharaoh Shot in a live level, holds it, and releases it; Playwright smoke tests cover the existing Mega Man run/input flow, while the lifecycle is covered by deterministic unit tests.
- No manual visual/gameplay comparison against the original Flash build has been performed.
- This slice intentionally does not claim complete character-animation parity for all throw/posture states, nor does it claim the original Pharaoh sound payload has been recovered. No generic sound was substituted.
- The source ActionScript includes skin-dependent projectile repositioning. The current web implementation uses the default source muzzle offsets and still needs verification across Mega Man/Bass skins.
- Release-while-sliding is modeled through the port's slide timer; exact frame-by-frame parity against the Flash build remains to be manually confirmed.

## Verification

- Focused physics/combat tests: 323 passed.
- Full Vitest suite: 731 passed across 24 files.
- TypeScript lint/typecheck: passed.
- Production build: passed (Vite reports the existing 500 kB chunk-size advisory; output JS is 608.25 kB). Playwright smoke: 4/4 passed, including the settings persistence test after making its title-screen interaction explicit. No Pharaoh-specific browser acceptance test or manual Flash comparison has been completed.


## Follow-up correction — Pharaoh Balloon label timing and stop-hit state

- Rechecked the extracted MovieClip labels against `PHARAOH_ANIM_TMR_DEL = DEL_SLOW = 100 ms`: `pharaohBalloonStart` is frame 43, `pharaohChargeLevel2` is frame 47, and `pharaohBalloonEnd` is frame 50. The corresponding charge transitions are 500 ms and 800 ms after the 250 ms appearance delay, not 400/700 ms.
- The balloon now follows those exact label intervals and changes its damage to MEDIUM at the second label.
- A full-charge released shot receives `pierce_on_defeat`; low/medium shots do not. This matches `pharaohShot()`, which adds `PR_PASSTHROUGH_DEFEAT` only for FULL.
- On its first enemy contact, the attached balloon now records the original `stopHit = true` state as well as detaching and deflecting. Subsequent enemy overlaps no longer trigger repeated damage.
- Regression tests cover the label-derived charge boundaries and both enemy-relative deflection directions.


## Follow-up correction — Pharaoh Balloon pierce eligibility

- The original `pharaohBalloon()` adds `PR_PASSTHROUGH_DEFEAT` before the balloon becomes visible. The port now carries `pierce_on_defeat` from creation.
- Susceptible enemies defeated by the balloon no longer detach it; the balloon can continue to the next enemy. Surviving susceptible targets consume it, while targets that reject the property cause the source deflection/detach/stop-hit transition.
- Collision regression coverage now distinguishes defeated susceptible enemies from armored/resistant enemies.


## Follow-up correction — released Pharaoh Shot lifetime

- The release path in `launchPharaohBalloon()` was still resetting the converted balloon's `maxAge` to 1.6 seconds, even though the original `Projectile` uses off-screen destruction for this weapon and has no age timeout.
- Removed that remaining artificial expiry by preserving an effectively unbounded age lifetime after release. The existing viewport cleanup remains responsible for removing the projectile once it exits the visible camera bounds.
- Added a regression test that creates and releases a fully charged balloon, verifies it survives beyond the old timeout while on-screen, and verifies that it is removed after leaving the viewport.
- This is a lifecycle correction only; it does not claim additional visual parity.


## Follow-up correction — FULL Pharaoh charge transition frame

- Rechecked `MegaManProjectile.checkFrame()`: MEDIUM is assigned when the timeline advances beyond `pharaohChargeLevel2` (frame 47), on the fifth 100 ms tick after frame 43, while FULL is not assigned at `pharaohBalloonEnd` (frame 50). FULL is assigned only on the next frame transition (`frame 51`), which immediately jumps to `pharaohBigStart` (frame 53).
- With the source 100 ms animation timer, this means MEDIUM at 500 ms and FULL at 800 ms after the balloon becomes visible. The previous 700 ms FULL threshold was one timer tick early.
- Updated the charge helper to 800 ms and added a boundary regression test: at 400 ms the balloon remains LOW/4 HP; at 500 ms it becomes MEDIUM/2 HP; at 700 ms it remains MEDIUM; at 800 ms it becomes FULL/4 HP.


## Follow-up correction — MEDIUM transition frame cadence

- The original MovieClip starts at frame 43. `MCAnimator.animate()` advances exactly one frame per `DEL_SLOW` tick (100 ms).
- `MegaManProjectile.checkFrame()` assigns MEDIUM only when the current frame is `pharaohChargeLevel2 + 1` (frame 48), not when it first reaches label frame 47. That is five frame advances from frame 43: 500 ms after visibility.
- FULL remains at frame 51, eight frame advances from frame 43: 800 ms.
- Corrected the MEDIUM threshold from 400 to 500 ms and expanded boundary tests at 499/500 ms and 790/800 ms.
