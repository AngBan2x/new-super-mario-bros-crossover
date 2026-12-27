# Samus, Simon and Ryu ammo reserves â€” 2026-12-14

## Original source contract

Pinned reference: Jay Pavlina's SMB Crossover source, revision `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`.

| Character | Original reserve | Classic starting amount | Subweapon depletion |
|---|---|---:|---|
| Samus | Missiles 8/40; Missile Expansion raises max to 99 | 8 initially; Mushroom can set 4 when classic mode has no missile upgrade | Missile: 1 |
| Simon | Hearts 15/99 | 10 | Dagger 1, Holy Water 1, Stopwatch 5, Cross 2, Axe 1 |
| Ryu | Ninjitsu 50/99; Scroll raises max to 200 | 25 | Shuriken 3, Art of Fire Wheel 5, Windmill Shuriken 5, Fire Dragon Ball 5, Jump Slash 5 |

Source declarations:

- `characters/Samus.as` blob `008e45821415dd663c4c2a41efbd186005abb4f9`: `AMMO_ARR`, `AMMO_DEPLETION_ARR`, Missile Expansion max 99, missile pickup value 2.
- `characters/Simon.as` blob `b85bec72d669ad9f3fe7447640800f4c3be80a46`: hearts array, classic default 10, per-weapon depletion, small/big heart values 1/5.
- `characters/Ryu.as` blob `95109fe1719e891a49d2888880d69ca2397a4b50`: ninjitsu array, classic default 25, Scroll max 200, per-weapon depletion, small/big pickup values 5/10.

## Port change

The previous port used one shared `HeroEntity.ammo` scalar for Samus missiles, Simon hearts and Ryu ninjitsu. The new typed fields are independent:

- `samusMissileAmmo` / `samusMissileAmmoMax`
- `simonHearts` / `simonHeartsMax`
- `ryuNinjitsuAmmo` / `ryuNinjitsuAmmoMax`

Initial values now follow the original arrays. Simon and Ryu use their original classic-mode starting amounts when the level is built in classic mode. The reserves and capacities carry over between levels for the same character. Weapon firing now debits the appropriate reserve using the original costs; the HUD displays each character's matching resource. The Exploding Rabbit full-powerup action refills these typed reserves to their current caps.

Files changed:

- `src/types.ts` â€” typed reserve fields.
- `src/engine/levels.ts` â€” source-backed initialization, classic defaults and carry-over.
- `src/engine/combat.ts` â€” reserve spending, source costs and full-powerup refill.
- `src/engine/renderer.ts` â€” character-specific HUD resource labels.
- `src/__tests__/physicsCollision.test.ts` â€” initial values, classic defaults, spending and level carry-over.

## Explicit remaining gaps

- Samus Missile Expansion and Ryu Scroll pickups now raise their respective typed capacities to 99/200; Link Bomb Bag and Quiver raise their capacities to 40.
- Regular Samus missile, Simon heart and Ryu ninjitsu ammo pickups now update the correct typed reserves with source-backed values. Samus missile ammo also unlocks the missile weapon.
- Their Mushroom/Fire Flower side effects are now mapped to the typed reserves: Samus Classic Mushroom sets 4 missiles only if she had no missile upgrade; Samus duplicate Fire Flower adds 4 missiles; Simon duplicate Fire Flower adds 5 hearts; Ryu duplicate Fire Flower adds 15 ninjitsu. First Fire Flower acquisitions update capacity/upgrades without an extra reserve refill. Mushroom does not refill Simon hearts or Ryu ninjitsu.
- Generic enemy drops and their dynamic character/mode-specific tables remain unimplemented.
- Mega Man/Bass per-weapon energy reserves and source refill selection are now implemented; simultaneous pickups use source LIFO order, Energy Balancer tie-breaks follow source ammo order, and gameplay freezes during the 50ms refill timer. See [Mega Man / Bass Weapon-Energy Refill Parity](./mega-man-energy-refill-parity-2026-12-27.md).

## Verification

Executed locally on Windows with Bun:

- `bun run test -- src/__tests__/physicsCollision.test.ts` â€” 291 passed.
- `bun run test` â€” 567 passed across 16 files.
- `bun run lint` â€” passed.
- `bun run build` â€” passed; existing 579.33 kB main-bundle warning remains.
- `bun run test:e2e` â€” 2 passed (application boot and title-to-Mario-run flow).
- `git diff --check` â€” passed.

The browser smoke suite is an application-start/navigation check, not a character combat parity test. Manual comparison against the Flash original remains pending.

No original AS3 files were modified.

## Follow-up: regular ammo pickups and capacity upgrades

The subsequent pickup-dispatch change wires Samus missile ammo (+2), Simon small/big hearts (+1/+5), and Ryu small/big ninjitsu ammo (+5/+10) to their independent capped reserves. Samus missile ammo also activates the missile weapon. Samus Missile Expansion sets its cap to 99, and Ryu Scroll sets its cap to 200; both caps persist across level rebuilds.

Local follow-up verification on Windows: 293 targeted physics/combat tests passed, TypeScript passed, and git diff --check passed. Full-suite, build and browser smoke validation are being rerun by CI for this follow-up commit.


## Follow-up: Mushroom and Fire Flower reserve parity — 2026-12-27

Source behavior was checked in `Samus.hitPickup()`, `Simon.hitPickup()`, and `Ryu.hitPickup()`:

- Samus: Classic Mushroom sets missile ammo to 4 only if she did not already own the missile upgrade. The first Fire Flower adds Missile Capacity (max 99) without refilling; duplicates add 4 missiles.
- Simon: Mushroom upgrades whip/double without changing hearts. The first Fire Flower upgrades whip/triple without changing hearts; duplicates add 5 hearts (`CLASSIC_DEFAULT_AMMO / 2`, where the source default is 10).
- Ryu: Mushroom adds Sword Extension without changing ninjitsu. The first Fire Flower adds Scroll and raises the cap to 200; duplicates add 15 ninjitsu (`NINJITSU_AMMO_SMALL_VALUE * 3`, where the source small value is 5).

The port now applies those deltas to `samusMissileAmmo`, `simonHearts`, and `ryuNinjitsuAmmo`, capped by each typed reserve. Regression coverage was added to `classicRyuSimonWeapons.test.ts` for first/duplicate pickups and the no-refill Mushroom cases.

Implementation commits:
- `822cbbff09c174f18b5c6480588914d77971ff2b` — implement source-specific typed reserve side effects.
- `c95409a555f7ed6f5f376f66bc0ccf096b1733fd` — test Classic character powerup ammo side effects.

Generic enemy drop tables and dynamic character/mode-specific drop selection remain open.
