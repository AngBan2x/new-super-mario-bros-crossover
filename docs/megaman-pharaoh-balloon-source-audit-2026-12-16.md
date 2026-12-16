# Pharaoh Balloon source-to-port audit — 2026-12-16

## Scope

Audit the original Mega Man/Bass Pharaoh Shot hold/release behavior before implementing it in the web port. Original ActionScript under `src/com/` is read-only.

## Source contract verified

Sources:
- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/data/AnimationTimers.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/characters/MegaMan.as`
- `src/com/smbc/characters/Bass.as`

Behavior:
- Pressing Pharaoh Shot creates the ordinary Pharaoh Shot only while the simultaneous projectile count is below `NUM_PHARAOH_SHOTS_ALLOWED`, and starts the throw-arm animation.
- If weapon energy remains, a separate `TYPE_PHARAOH_BALLOON` is created and attached to the character. It begins with charge level LOW.
- The balloon is initially invisible and non-hittable for 250 ms, then starts `pharaohBalloonStart`; it follows the character's horizontal center within ±20 px and tracks `hTop - 30` vertically.
- Balloon animation timer is `AnimationTimers.DEL_SLOW = 100 ms`. The animation's `pharaohChargeLevel2` transition changes damage to MEDIUM (200 source hundredths = 2 port HP). The end of `pharaohBalloonEnd` changes to the repeating big animation, FULL charge (400 = 4 port HP).
- Damage tiers from `DamageValue.as`: SMALL 150 (1.5 HP), MEDIUM 200 (2 HP), BIG 400 (4 HP). Balloon starts with BIG damage but is protected by `stopHit` until it appears; subsequent animation callbacks set the actual charge tier.
- Releasing the attack button while Pharaoh Shot is selected launches only when charge level is at least MEDIUM. LOW charge simply destroys the balloon without launching a projectile.
- Launch creates `TYPE_PHARAOH_SHOT` with the balloon's charge level, plays the throw animation, and debits 8 weapon energy using the balloon projectile type. The balloon is then destroyed and its owner reference cleared.
- Releasing while sliding defers launch until slide ends.
- If the balloon hits an enemy, it is deflected and detached from the character; its collision behavior is not equivalent to a stationary aura.
- Both Mega Man and Bass list the balloon's 8-unit ammo debit. Pharaoh Shot's ordinary shot debit is 4.
- Pharaoh projectile animation uses the source slow timer (100 ms); the source labels include `pharaohBalloonStart/End`, `pharaohBigStart/End`, `pharaohChargeLevel2`, `pharaohMedium`, and `pharaohSmall`.

## Port status before this slice

- The port currently treats `pharaoh_shot` as a single press-triggered projectile costing 4 energy.
- It has no held-button lifecycle, attached balloon entity, delayed visibility/collision activation, charge-tier transition, or release-to-launch path.
- The current renderer has no dedicated Pharaoh Balloon animation selection.
- Do not expose a false claim of 1:1 parity until the lifecycle and collision/deflection behavior are implemented and covered by tests.

## Implementation boundary / next work

Implement this as an explicit stateful projectile lifecycle shared by Mega Man and Bass, driven by the existing input snapshot's held and release edges. Keep the ordinary low-tier Pharaoh Shot distinct from the balloon; preserve 4-unit ordinary shot and 8-unit balloon-launch costs, and ensure the balloon is not double-charged. Add source-label-backed rendering only after confirming the corresponding labels and frame ranges in the sprite manifest. Add deterministic unit tests for initial delay, charge thresholds, low-charge cancellation, medium/full release, ammo debit, character-follow constraints, and deflection. Then add a browser scenario that holds and releases the actual attack input.

## Verification

This commit records source inspection only. No gameplay code, source ActionScript, original archives, or release artifacts are changed.
