# Mega Man / Bass Magma Bazooka — implementation slice (2026-12-17)

## Scope and status

This change ports the first functional Magma Bazooka slice for Mega Man and Bass. It restores the weapon to the original primary-selection order and Classic Mode preference order. It is an implementation milestone, not a claim of complete 1:1 parity: original-versus-port browser/manual acceptance is still pending.

## Original-source contract

The implementation was checked against the Trilogy AS3 source and extracted sprite/SFX manifests:

- `MegaManBase.WEAPON_VEC_DEF` places Magma Bazooka immediately after Flame Blast and before Water Shield.
- `NUM_MAGMA_BAZOOKAS_ALLOWED = 1` limits the normal fire path to one non-default `MegaManProjectile` at a time. The normal volley creates three separate projectiles (up, mid, down); the charged release creates another three and does not use that same count gate.
- `MegaManBase.canChargeWeapon()` checks that the weapon has enough energy for `TYPE_MAGMA_BAZOOKA_CHARGE`. Its Magma Bazooka case precedes the Bass/default-skin exclusions, so both Mega Man and Bass can charge it when funded.
- The source charge timer stages are 550 ms + 250 ms + 300 ms + 350 ms = 1,450 ms. Only `CS_FULL_CHARGE` releases the charged Magma volley.
- `MegaMan.as` and `Bass.as` define Magma Bazooka depletion as 2 energy for the normal weapon and 12 for `TYPE_MAGMA_BAZOOKA_CHARGE`.
- `MegaManProjectile.magmaBazookaSetDir()` uses speed 450. Up/down projectiles use ±450 vertical speed and scale both axes by 0.75, yielding ±337.5 horizontally and vertically; the middle projectile remains horizontal at 450.
- Source damage constants are 100 normal and 300 charged.
- The normal hit rectangle is 16×12 (manifest `MegaManProjectile` frame 10); the charged hit rectangle is 30×25 (frame 13).
- The charged projectile has `PR_PASSTHROUGH_DEFEAT`: it continues only if the hit defeats the enemy. It is not unlimited piercing.
- Projectile origin X offset is 38. Standard Y offsets are 26 grounded / 34 airborne; Proto Man and Mega Man GB use 19 / 31; Rokko-chan uses 22 / 32. Bass uses the standard offsets.
- The extracted `MegaManProjectile` manifest labels the normal animation on frames 10–12 and charged animation on frames 13–15. Source `checkFrame()` loops each range; `ANIM_FAST_TMR` is 30 fps.
- The source names `SFX_MEGA_MAN_MAGMA_BAZOOKA`, but the supplied extracted `sfx-manifest.json` has no Magma Bazooka payload. No substitute sound was invented.

## Port implementation

- Added the weapon to `SubWeaponId`, independent energy-key lookup, source-ordered primary selection, Classic Mode preference cycling, HUD icon frame mapping, and the menu/catalog label.
- Implemented the three-projectile normal and charged volleys with source speeds, direction scaling, hitbox sizes, source attack identities and source damage values.
- Enforced the original single non-default MegaManProjectile gate for normal volleys while keeping charged volleys outside that gate.
- Added a dedicated ephemeral Magma Bazooka charge timer so the shared Mega Buster charge timer cannot reset or incorrectly emit a Mega Buster shot while this weapon is being charged.
- Charge entry requires the 12-energy charged-volley reserve (or infinite-ammo cheat); normal firing still costs 2. Full release uses a small floating-point tolerance at the 1,450 ms boundary.
- Implemented defeat-only pass-through for charged projectiles in the common enemy-hit path; normal projectiles are consumed on their first enemy hit.
- Applied source muzzle offsets using the port's curated Mega Man skin metadata; Bass does not inherit Mega Man-only skin offsets.
- Loops the exact extracted normal/charged sprite frame ranges at 30 fps.
- Restored Magma Bazooka as an available Classic Mode preference and removed the old “not ported” label. The configured unlocked Classic secondary fires and charges from Special, including swapped Attack/Special mapping.
- Left the missing SFX silent and documented the missing payload.

## Regression coverage

`src/__tests__/magmaBazooka.test.ts` covers:

- Normal three-shot trajectory, muzzle origin, hitbox, energy cost and both Mega Man/Bass.
- Charged three-shot trajectory, hitbox, defeat-only property shape, 12-energy cost and both Mega Man/Bass.
- Exact 1,450 ms charge threshold and rejection one frame below it.
- Refusal to enter charged mode without the charged-volley reserve.
- Proto Man, Rokko-chan, Mega Man GB and Bass muzzle-offset behavior.
- The single non-default MegaManProjectile limit.

Weapon-order, energy and attack-damage regression suites also cover the integrated selector, catalog and damage contracts.

## Verification on the working tree

- `bun run test`: **793/793 passed** (32 files).
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed. Vite reports the existing large-chunk advisory; the main JS chunk is approximately 619 kB minified.
- `bun run test:e2e -- --grep-invert audio`: **5/5 passed**, including Classic Mode weapon preference persistence and Mega Man primary weapon input.
- Source manifests were inspected locally; no proprietary original assets or extracted media were added to Git.

## Remaining acceptance gaps

- Compare normal/charged muzzle placement, hit registration, pass-through, animation cadence and charge timing directly against the original Flash runtime.
- Verify the visual hitbox/registration behavior in representative gameplay contexts and all supported Mega Man/Bass skins.
- Recover the original Magma Bazooka SFX payload if it is present in another supplied build; until then, do not synthesize or substitute it.
- Continue broader Mega Man/Bass weapon parity work. This slice does not complete Charge Kick slide parity or the remaining unported weapons.
- No release, final tag or production deployment is authorized by this implementation or its automated results. The user's personal test and explicit approval remain the final acceptance gate.
