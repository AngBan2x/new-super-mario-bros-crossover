# Mega Man / Bass Charge Kick — source-to-port slice (2026-12-16)

## Scope

Implement the first source-backed Charge Kick slice for Mega Man and Bass: upgrade acquisition, weapon selection identity, slide activation and energy cost, enemy contact damage/protection, and the attached visual effect. This is not a claim of complete 1:1 parity.

## Original AS3 contract

Inspected source files:

- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/characters/Character.as`
- `src/com/smbc/graphics/MegaManSimpleGraphics.as`
- `src/com/smbc/data/DamageValue.as`
- `src/com/smbc/data/PickupInfo.as`
- `src/com/smbc/data/SoundNames.as`

Confirmed behavior:

- Upgrade identity: `PickupInfo.MEGA_MAN_CHARGE_KICK = "UPG_chargeKick"`.
- Damage: `DamageValue.MEGA_MAN_CHARGE_KICK = 350`, i.e. 3.5 HP in the port's normalized HP units.
- Cost: `MegaManBase.slide()` checks sufficient Charge Kick ammo, creates the attached Charge Kick graphic, decrements the weapon's ammo, and requests the Charge Kick sound. The existing Mega Man energy model uses 4 energy per unit, and this slice charges 4.
- Eligibility: Charge Kick is applied to a slide when Charge Kick is the primary weapon, or when it is the secondary weapon and its secondary-toggle state is active. A slide already in progress does not create a second effect.
- Enemy contact: `MegaManBase.hitEnemy()` routes non-star active attack slides through `landAttack()`; ordinary player-contact damage is bypassed. `Character.landAttack()` uses the shared previous/current hit dictionaries and does not force piercing.
- Ground contact: `MegaManBase.hitGround()` also routes attackable ground objects through `landAttack()`.
- Effect: `MegaManSimpleGraphics.TYPE_CHARGE_KICK` uses `chargeKickStart` through `chargeKickEnd` (frames 10–12), advances every 80 ms, loops at the end, follows the player at x offset 16 times facing and y at player vertical center, and mirrors with facing.
- Source sound key: `SFX_MEGA_MAN_CHARGE_KICK`. The supplied current SFX manifest has no matching Charge Kick payload, so no substitute audio is fabricated.

## Port implementation

- Added `charge_kick` to the typed weapon and attack identities, weapon energy mapping, selector order, icon-frame map, and display label.
- Added `UPG_chargeKick` pickup handling for Mega Man and Bass; it records the upgrade and unlocks the weapon. If no weapon is currently selected, it selects Charge Kick.
- A grounded active slide with Charge Kick selected consumes 4 energy once per slide; insufficient energy leaves the slide non-attacking and does not debit energy.
- Enemy overlap applies typed `megaman_charge_kick` damage (3.5 HP) and suppresses ordinary player-contact damage for that active attack slide.
- The per-enemy previous-frame hit set mirrors the source's shared hit de-duplication behavior for continuous overlap.
- The extracted `MegaManSimpleGraphics` clip is rendered over the character at the source offset and cycles its three Charge Kick frames at 80 ms.

## Verification

- Added deterministic tests for Mega Man and Bass pickup acquisition, 4-energy activation, unaffordable activation, enemy damage, contact protection, one-hit continuous overlap, and attack-state cleanup.
- Focused physics/combat, Mega Man weapon and attack-damage suites: 376 tests passed across 3 files; lint/type-check passed.
- Full Vitest suite: 739/739 passed across 24 files.
- Production build: passed; Vite reports the existing bundle-size advisory (609.51 kB JS, 173.18 kB gzip).
- Playwright smoke: 4/4 passed (Attack Strength persistence, application boot, Mario run launch, Mega Man primary weapon input). This is not a Charge Kick-specific in-game acceptance test.

## Remaining gaps / acceptance boundaries

- The port currently represents the chosen Charge Kick weapon through its primary `subWeapon` selection. The original separately supports primary-vs-secondary weapon slots and a secondary Charge Kick enable/disable toggle; that complete dual-slot/toggle behavior is not yet represented.
- Original `hitGround()` can attack other `IAttackable` ground objects; the current port only handles enemy collision in this slice.
- The original effect's live attachment, facing changes during a slide, and exact draw ordering still need browser comparison against the Flash runtime.
- No matching Charge Kick sound payload was found in the supplied SFX manifest; activation remains silent rather than playing an unrelated cue.
- No dedicated Playwright in-game acquisition/slide scenario or manual Flash-vs-port acceptance has been completed.
- This slice does not implement other pending Mega Man/Bass weapons (Super Arm, Magma Bazooka, or their full weapon-specific mechanics).
