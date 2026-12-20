# Survival revival upgrade parity audit — 2026-12-20

## Scope

This audit isolates the missing upgrade-progression behavior required before Survival revival can safely allow selection of living characters. The ActionScript under `src/com/` was inspected read-only; no original source was changed.

## Source-backed behavior

- `CharacterSelectBox` applies `Character.hitRandomUpgrade(charNum, false)` twice when strengthening a living character during a revival selection.
- `Character.hitRandomUpgrade` delegates to `StatManager.getRandomUpgrade(charNum)`, constructs the matching Mushroom, Fire Flower, or generic Pickup, then calls `player.hitPickup(pickup, showAnimation)`. Therefore a revival upgrade must execute the real character pickup effect path, not merely append a display string to a list.
- `StatManager.charIsFullyUpgraded` has a distinct Classic Mode rule: both Mushroom and Fire Flower must be in the character's obtained-upgrade dictionary. Outside Classic Mode it checks whether the character's available-upgrade dictionary is empty.
- `StatManager.getRandomUpgrade` prioritizes Mushroom/Fire Flower while `player.canGetMushroom` permits them. Otherwise it chooses an unviewed item from the current available tier, advances to the next available tier when necessary, and returns a character-specific maximum-tier fallback when no further tier exists.
- `getRandomValueFromDct` removes viewed candidates from the available dictionary before choosing uniformly among the remaining values.
- The original persists per-character obtained, available, viewed, stored-upgrade and tier vectors as part of its stats data. A faithful port must preserve the state that determines future random upgrade choices, not only the resulting active player pickup state.

## Current port evidence

- The prior `survival-upgrade-strengthening-source-audit-2026-12-20.md` already records the active tier declarations for all ten playable characters, including Sophia's wall-to-ceiling replacement and the special Mega Man/Bass cases. That catalogue must be reused and verified rather than reconstructed as a new flat list.
- The port's `applyPickupToHero` implements concrete pickup effects for supported character/upgrade cases, including Mushroom, Fire Flower and selected named `UPG_*` pickups. It is not, by itself, proof that every source tier entry is supported.
- Existing runtime player state has an `upgrades` collection, but the inspected port code does not expose a source-equivalent per-character available/viewed progression state, tier cursor, or deterministic `getRandomUpgrade` progression service.
- The existing Survival selection helper accepts a `fullyUpgraded` list and reports whether a selection strengthens a living character, but this is only eligibility/result metadata. It does not itself perform the two original pickup applications.
- The source mapping layer in `megaManWeapons.ts` maps several Mega Man/Bass upgrade IDs to weapon names; `applyPickupToHero` is the effect dispatcher. Each catalogue entry still needs an explicit, tested mapping to a real pickup effect and its actual resource/unlock state. Unknown mappings must remain unsupported rather than being silently treated as acquired.

## Required implementation sequence

1. Extract the original per-character tier definitions and replacement rules from the read-only ActionScript data into a typed, reviewed port catalogue. Include Classic Mode distinctions and maximum-tier fallback behavior.
2. Implement a per-character progression state with obtained, available, viewed and tier information. Persist and restore it with Survival saves; define a safe migration for legacy saves.
3. Implement an injectable random source so candidate selection can be tested deterministically. Match the original viewed-candidate filtering and tier advancement semantics.
4. Resolve every catalogue pickup through an explicit mapping to the existing pickup effect path. Add tests proving that each supported ID has a concrete effect and that unsupported IDs are rejected.
5. Implement fully-upgraded detection using the exact Classic/non-Classic rules above.
6. On revival selection of a living character, apply exactly two random upgrades through the same effect path as normal pickups, then update the roster/gate/life state atomically.
7. Only after those tests pass, enable living-character candidates in the revival UI and add E2E coverage for revival, fully-upgraded exclusion and persistence.

## Acceptance boundary

Do not enable living-character revival candidates until the progression catalogue, persistence, random selection, pickup effects and two-upgrade application are implemented and covered by tests. Do not claim 1:1 upgrade parity while any catalogue entry has no verified effect mapping.

## Source references inspected

- `src/com/smbc/characters/Character.as`: `hitRandomUpgrade` around line 2913; delegates to `StatManager.getRandomUpgrade` and `player.hitPickup`.
- `src/com/smbc/managers/StatManager.as`: `charIsFullyUpgraded` around line 1159; `maxTierUpgrades` around line 1250; `getRandomUpgrade` around line 1339; `getRandomValueFromDct` around line 1376.
- `src/com/smbc/messageBoxes/CharacterSelectBox.as`: revival strengthening calls `hitRandomUpgrade` twice around lines 412–413.
- `src/engine/combat.ts`: port pickup effects in `applyPickupToHero`.
- `src/engine/survival.ts`: Survival selection eligibility and result metadata.
