# Survival upgrade pickup-effect coverage — 2026-12-20

## Purpose

This is a bounded source-to-port audit of the original characters' active Survival upgrade tiers against the TypeScript `applyPickupToHero` dispatcher. It does not implement progression or change runtime behavior. Its purpose is to prevent the progression layer from selecting an upgrade whose effect is absent or only partially represented.

## Evidence and method

- Original tier declarations were read from each playable character's `OBTAINABLE_UPGRADES_ARR` in `src/com/smbc/characters/*.as`.
- Port effects were checked in `src/engine/combat.ts`, especially `applyPickupToHero` (around line 2452).
- Mega Man/Bass name mappings were checked in `src/engine/megaManWeapons.ts`.
- A mapping in `megaManWeapons.ts` is not considered an implemented pickup effect unless `applyPickupToHero` (or an explicitly verified downstream path) applies the corresponding unlock/state transition.

## Coverage findings

| Character | Original active tiers | Port evidence | Assessment |
|---|---|---|---|
| Mario | `MARIO_FIRE_FLOWER` | Generic `fireFlower` path gives Mario fire weapon | Partial: source ID to pickup alias and progression state still need explicit mapping |
| Luigi | `MARIO_FIRE_FLOWER` | Generic `fireFlower` path gives Luigi fire weapon | Partial: source ID to pickup alias and progression state still need explicit mapping |
| Link | Tier 0: magic boomerang, bow, red ring, magic sword; Tier 1: bomb bag, quiver | `UPG_bow`, `UPG_bombBag`, `UPG_quiver` cases; Fire Flower adds magic sword and unlocks several weapons | Partial: no explicit red-ring or magic-boomerang pickup case in the inspected dispatcher; Fire Flower's bundled behavior is not equivalent to independent tier selection |
| Mega Man | Nine weapon upgrades: Super Arm, Metal Blade, Hard Knuckle, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Water Shield, Screw Crusher | Explicit `UPG_superArm` and `UPG_chargeKick` cases; several weapon names map in `megaManWeapons.ts` | Partial: remaining source upgrades do not have matching explicit pickup cases in the inspected dispatcher |
| Bass | Same nine weapon upgrades | Same two explicit cases; weapon-name mappings exist | Partial: remaining source upgrades do not have matching explicit pickup cases in the inspected dispatcher |
| Samus | Tier 0: Ice Beam, Wave Beam, Varia Suit, Screw Attack; Tier 1: missile capacity | Fire Flower adds Ice Beam, Wave Beam and Screw Attack; `UPG_missileExpansion` increases capacity | Partial: Varia Suit has no explicit case in the inspected dispatcher; tier effects are bundled/conditional |
| Simon | Tier 0: whip level 3; Tier 1: dagger, holy water, stopwatch, cross, axe, double | Mushroom/Fire Flower handle whip level 3 and unlock several subweapons | Partial: no individual tier pickup cases for dagger/double and the other subweapons in the inspected dispatcher |
| Bill | Laser, Flare, Machine, Spread | Mushroom selects machine gun; Fire Flower selects spread and unlocks laser | Partial: source tier choices are not independently represented; Flare has no explicit tier pickup case in the inspected dispatcher |
| Ryu | Tier 0: sword extension; Tier 1: shuriken, fire wheel, windmill shuriken, fire dragon ball, jump slash, scroll | Explicit fire-dragon-ball and scroll cases; Mushroom adds jump slash; Fire Flower unlocks fire wheel/windmill shuriken | Partial: sword extension and shuriken do not have matching explicit cases in the inspected dispatcher |
| Sophia | Hover, Crusher, Wall Climb; Wall Climb can replace with Ceiling Climb | Explicit hover, crusher, wall-climb and ceiling-climb cases | Partial: effect cases exist, but source replacement/progression and classic-mode distinctions still need to be modelled |

## Important interpretation

- “Partial” does not mean the character cannot use the effect in any game mode. It means the audited source upgrade is not yet represented as an independently selectable, progression-safe pickup with verified original semantics.
- Existing Mushroom and Fire Flower cases intentionally bundle multiple character-specific effects. They cannot be treated as a direct one-to-one implementation of every named upgrade tier.
- Some original characters have replaceable/single-upgrade behavior (notably Mega Man/Bass, Bill and Sophia). A simple `upgrades.includes(id)` set is insufficient to reproduce those transitions.
- The original source includes fallback/max-tier behavior that awards ammunition/energy. That fallback must be modelled separately from ordinary upgrade effects.

## Implementation gate

Before enabling Survival revival strengthening:

1. Add a source-ID-to-port-pickup mapping table with an explicit status for every active tier entry.
2. Implement missing effects or explicitly exclude unsupported entries from candidate selection until implemented.
3. Model replaceable and single-upgrade rules, plus per-character tier and viewed state.
4. Verify that each selected upgrade changes the same gameplay state as the original pickup, not only the UI/unlock label.
5. Add tests covering all ten characters, all active tier entries, fallback rewards, and the exact two-upgrade revival sequence.

No unsupported entry may be silently mapped to a similarly named weapon. No revival-strengthening UI is enabled by this audit.

## Source locations inspected

- `src/com/smbc/characters/Mario.as`, `Luigi.as`, `Link.as`, `MegaMan.as`, `Bass.as`, `Samus.as`, `Simon.as`, `Bill.as`, `Ryu.as`, `Sophia.as`: active `OBTAINABLE_UPGRADES_ARR` declarations.
- `src/engine/combat.ts`: `applyPickupToHero`, around line 2452.
- `src/engine/megaManWeapons.ts`: source weapon ID/name mappings.

## Follow-up source declaration verification — 2026-12-20

The ten supported Survival character classes were re-opened and their active `OBTAINABLE_UPGRADES_ARR` declarations were checked directly (not the commented historical alternatives). The exact active tier shapes are:

- Mario and Luigi: one tier containing `MARIO_FIRE_FLOWER`.
- Link: tier 0 contains `LINK_MAGIC_BOOMERANG`, `LINK_BOW`, `LINK_RED_RING`, `LINK_MAGIC_SWORD`; tier 1 contains `LINK_BOMB_BAG`, `LINK_QUIVER`.
- Mega Man and Bass: one tier containing the nine `MM_*` weapon upgrades from Super Arm through Screw Crusher. Mega Man additionally declares Rush Coil in `START_WITH_UPGRADES`; it is not an obtainable tier entry. Both declare the nine weapon upgrades as replaceable by `MM_ENERGY_BALANCER`.
- Samus: tier 0 contains Ice Beam, Wave Beam, Varia Suit and Screw Attack; tier 1 contains Missile Capacity.
- Simon: tier 0 contains Whip Level 3; tier 1 contains Dagger, Holy Water, Stopwatch, Cross, Axe and Double.
- Bill: one tier contains Laser, Flare, Machine and Spread.
- Ryu: tier 0 contains Sword Extension; tier 1 contains Shuriken, Art of Fire Wheel, Windmill Shuriken, Fire Dragon Ball, Jump Slash and Scroll. Shuriken is separately declared in `START_WITH_UPGRADES`, so it must not be mistaken for a missing initial effect when evaluating a fresh hero.
- Sophia: one tier contains Hover, Crusher and Wall Climb. Wall Climb is explicitly replaceable by Ceiling Climb.

This confirms two important distinctions for the implementation: (1) the tier array is not the complete initial character state (`START_WITH_UPGRADES`, `MUSHROOM_UPGRADES`, `NEVER_LOSE_UPGRADES` and replaceable groups also affect the algorithm); (2) commented-out tier alternatives must not be used as active Survival candidates. Mega Man/Bass replacement is declared against Energy Balancer, while Sophia has the explicit Wall Climb → Ceiling Climb replacement pair.

The port dispatcher was rechecked at `applyPickupToHero`. It has individual cases for `UPG_superArm`, `UPG_chargeKick`, `UPG_fireDragonBall`, Link bow/bomb/bag/quiver, Samus missile expansion, Ryu scroll, and Sophia movement/weapon upgrades. Other source-tier entries currently flow only through broad Mushroom/Fire Flower bundles or lack a corresponding individual pickup case. This follow-up is an audit only; it deliberately does not enable revival strengthening or claim full effect parity.
