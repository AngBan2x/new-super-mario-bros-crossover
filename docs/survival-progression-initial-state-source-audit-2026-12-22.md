# Survival progression initial state source audit — 2026-12-22

## Verified original behavior

Source: `src/com/smbc/managers/StatManager.as`.

- `setUpDefaultVecs()` assigns each character's master upgrade tiers from `Character.getAvailableUpgrades(i)`.
- The default available pool is a clone of master tier zero: `DEF_AVAILABLE_UPGRADES_VEC[i] = MASTER_AVAILABLE_UPGRADES_VEC[i][0]`.
- `DEF_TIER_VEC[i]` is initialized to `0`; `resetAllStats()` copies it into `tierVec`.
- `resetAllStats()` initializes obtained upgrades from an empty default dictionary and viewed upgrades from a new empty dictionary. Optional debug/all-upgrades and start-with-Mushroom settings can subsequently seed obtained upgrades.
- `setTier()` clears viewed upgrades, adds the selected tier's unobtained IDs (resolving explicit replacements), and updates the current tier. It leaves existing available entries intact.
- `prepareNextUpgrade()` removes the spawned pickup from available, adds non-Mushroom/non-Fire-Flower IDs to viewed, and advances only when the available pool becomes empty.
- `getRandomUpgrade()` first filters viewed IDs from the available dictionary. If none remain, it finds the next tier and calls `setTier()`; if no tier remains, it selects the character's max-tier fallback.
- `addStoredUpgrades()` restores the viewed dictionary and replays stored pickups, but the original `setTier(charNum,tierNum)` call is commented out. Stored tier is therefore not restored by this path.

## Port implications

The tested `SurvivalUpgradeProgress` model already represents the four distinct source concepts: `available`, `obtained`, `viewed`, and `currentTier`. The verified normal baseline is current tier zero, first-tier candidates available, and no viewed/obtained IDs; game settings may add starting upgrades afterward.

Do not initialize progression from `HeroEntity.upgrades`: that collection contains runtime aliases and effects, not a complete canonical source-ID history. Do not derive `currentTier` from `powerTier`; they represent different source systems.

## Remaining integration gates

- The current live hero stores only the canonical direct-pickup `survivalObtainedUpgrades` subset and Sophia's existing viewed list. It does not yet own the complete progression snapshot.
- The port's per-character reveal/prepare flow must be traced and connected before recording `available` and `viewed`; a pickup-effect callback is not the same event as a pickup reveal.
- Catalog entries without implemented, individually verified pickup effects must remain excluded from direct obtained progression.
- Modern damage-response integration remains disabled until complete canonical progression and all required effect mappings are represented in runtime state.

No gameplay behavior was changed by this audit.
