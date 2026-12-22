# Survival Modern damage runtime integration audit — 2026-12-22

## Verified source contract

- `DamageResponse.as` defines four values: `LoseSomeUpgrades`, `LoseAllUpgrades`, `KeepUpgrades`, and `InstantDeath`.
- `GameSettings.as` defaults `damageResponse` to `LoseSomeUpgrades`.
- `Character.takeDamage` applies the selected response after the shared damage prelude; the Modern upgrade-loss model is distinct from Classic's current-powerup loss setting.
- `StatManager` owns per-character available, obtained, viewed, stored-upgrade and stored-tier collections. `Character` exposes the character-specific upgrade policy collections used by that manager.

## Current web runtime

- `GameSettingsState` has no `damageResponse` property, and the options menu exposes only Modern/Classic `powerupMode`.
- `damagePlayer` currently reduces `powerTier` and HP, applies character-specific knockback, and contains a narrow Classic Sophia upgrade removal. It does not branch on the original Modern `DamageResponse` values.
- `HeroEntity` carries `upgrades` and Sophia's `sophiaViewedUpgrades`, but not the full per-character available/viewed/tier/stored progression required by `applySurvivalModernDamageLoss`.
- `createHeroEntity` and the reconstruction/death carry helpers preserve the existing upgrade strings, but they do not reconstruct the full StatManager progression state.
- Pickup effects currently mutate character runtime state directly. The pure Modern damage functions deliberately do not apply those effects.

## Safe integration boundary

Do not call `applySurvivalModernDamageLoss` directly from `damagePlayer` yet. Doing so would update a detached progression object while leaving the live character's weapon/ammo/effect state and future pickup selection inconsistent.

The next implementation slice must first establish one authoritative progression snapshot for each live hero, seeded from the character catalog and existing obtained/viewed state. The pickup path must update that snapshot whenever it grants, replaces or removes an upgrade; reconstruction and save/carry paths must preserve it. Only then can `damagePlayer` apply the selected Modern response and replay the source-equivalent recovery effects.

The new setting should preserve the source default (`loseSomeUpgrades`) and include all four source response values. `InstantDeath` must be treated as a real response, not silently folded into `LoseAllUpgrades`. No menu option should be exposed until all four behaviors are connected and tested.

## Verification

This is a source/runtime audit only; it makes no gameplay behavior change. The prior pure progression tests remain valid but do not prove live damage parity. Manual comparison against the original remains pending, and no release or deployment is authorized.
