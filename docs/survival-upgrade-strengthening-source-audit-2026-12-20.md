# Survival Upgrade Strengthening Source Audit — 2026-12-20

## Purpose

The Survival revival UI can spend one life to strengthen an already-living character. This is not equivalent to incrementing `powerTier` or appending an arbitrary upgrade: the original calls `Character.hitRandomUpgrade(charNum, false)` twice. This audit records the state and selection contract required to reproduce those calls.

## Original ActionScript flow

Source: `src/com/smbc/messageBoxes/CharacterSelectBox.as`, `reviveCharacter(ind)`.

1. `STAT_MNGR.loseLife()` is called once for every revival-mode selection.
2. If the selected character is fallen, its state is changed to `Character.PS_NORMAL`.
3. If the selected character is already alive, the original calls `Character.hitRandomUpgrade(charNum, false)` twice and updates the portrait.
4. If the strengthened character becomes fully upgraded, it is removed from the revival candidate list.
5. Revival mode changes back to ordinary Character Select when lives fall below `MIN_LIVES_FOR_ALLOW_REVIVAL` (the constant is **1**) or only one selectable candidate remains.

Source: `src/com/smbc/characters/Character.as`, `hitRandomUpgrade`, calls `StatManager.getRandomUpgrade(charNum)`, constructs the corresponding pickup and applies it through `player.hitPickup(pickup, showAnimation)`.

Source: `src/com/smbc/managers/StatManager.as`.

- `setUpDefaultVecs()` initializes each character's master upgrade tiers using `Character.getAvailableUpgrades(charNum)`; the default available list is tier 0.
- `getRandomUpgrade()` first handles the character's Mushroom/Fire Flower eligibility. Otherwise it chooses an unviewed entry from the current available-upgrade dictionary.
- If the current dictionary has no unviewed entries, it calls `getNextAvailableTier()`, loads that tier with `setTier()`, then selects from the new available dictionary.
- If no next tier exists, `maxTierUpgrades()` returns the character-specific fallback pickup: Mega Man/Bass weapon energy, Link arrow or bomb ammo, Samus missile ammo, or Sophia homing/standard missile ammo.
- `prepareNextUpgrade()` removes the selected pickup from the available dictionary and records non-Mushroom/non-Fire-Flower pickups in the viewed dictionary. When the current tier is exhausted it advances the tier.
- `charIsFullyUpgraded()` is based on the current available-upgrade dictionary being empty (Classic Mode separately requires Mushroom and Fire Flower).

## Source upgrade tiers

The following arrays are the active `OBTAINABLE_UPGRADES_ARR` declarations in each playable character class. Commented-out historical arrays are not included.

| Character | Tier 0 | Tier 1 |
|---|---|---|
| Mario | `MARIO_FIRE_FLOWER` | — |
| Luigi | `MARIO_FIRE_FLOWER` | — |
| Link | `LINK_MAGIC_BOOMERANG`, `LINK_BOW`, `LINK_RED_RING`, `LINK_MAGIC_SWORD` | `LINK_BOMB_BAG`, `LINK_QUIVER` |
| Mega Man | `MM_SUPER_ARM`, `MM_METAL_BLADE`, `MM_HARD_KNUCKLE`, `MM_PHARAOH_SHOT`, `MM_CHARGE_KICK`, `MM_FLAME_BLAST`, `MM_MAGMA_BAZOOKA`, `MM_WATER_SHIELD`, `MM_SCREW_CRUSHER` | — |
| Bass | Same nine weapon upgrades as Mega Man | — |
| Samus | `SAMUS_ICE_BEAM`, `SAMUS_WAVE_BEAM`, `SAMUS_VARIA_SUIT`, `SAMUS_SCREW_ATTACK` | `SAMUS_MISSILE_CAPACITY` |
| Simon | `SIMON_WHIP_LEVEL_3` | `SIMON_DAGGER`, `SIMON_HOLY_WATER`, `SIMON_STOP_WATCH`, `SIMON_CROSS`, `SIMON_AXE`, `SIMON_DOUBLE` |
| Bill | `BILL_LASER`, `BILL_FLARE`, `BILL_MACHINE`, `BILL_SPREAD` | — |
| Ryu | `RYU_SWORD_EXTENSION` | `RYU_SHURIKEN`, `RYU_ART_OF_FIRE_WHEEL`, `RYU_WINDMILL_SHURIKEN`, `RYU_FIRE_DRAGON_BALL`, `RYU_JUMP_SLASH`, `RYU_SCROLL` |
| Sophia | `SOPHIA_HOVER`, `SOPHIA_CRUSHER`, `SOPHIA_WALL_CLIMB` | — |

Sophia's `REPLACEABLE_UPGRADES_ARR` also maps `SOPHIA_WALL_CLIMB` to `SOPHIA_CEILING_CLIMB`. The Mega Man/Bass arrays and replaceable-upgrade rules require special handling; they cannot be represented as a flat generic list without losing source behavior.

## Port discrepancy and implementation prerequisites

The current TypeScript hero state stores obtained `upgrades`, power tier and character resources, but it does not preserve the complete AS3 per-character `availableUpgradesVec`, `viewedUpgradesVec`, `tierVec` and replacement semantics. `applyPickupToHero()` also handles only a subset of the full source pickup catalog.

Therefore, the current Survival state foundation deliberately returns a `strengthen` decision but does not apply fabricated upgrade effects. Before enabling revival-mode strengthening in the UI, the port must:

1. Add a source-backed per-character upgrade progression model (tier, available, viewed and obtained state) or prove an equivalent derivation from persisted hero state.
2. Map each source pickup to an implemented TypeScript pickup effect and preserve per-character replacement/single-upgrade rules.
3. Implement the source fallback pickups when no tier remains.
4. Add deterministic tests for tier advancement, viewed-item exclusion, replacement behavior, full-upgrade detection and the exact two-pickup strengthening sequence.
5. Persist this progression with each character snapshot and saved run.

## Acceptance boundary

No runtime strengthening behavior is changed by this audit. The next implementation must not use a generic `powerTier++` shortcut. Source files under `src/com/` remain read-only.
