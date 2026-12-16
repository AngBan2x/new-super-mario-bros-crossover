# Combat migration dependency audit — 2026-12-15

## Status and decision

This is a second-stage audit of the proposed 1:100 source combat scale. It is documentation-only. The runtime migration remains blocked: the current engine does not yet preserve all the inputs and semantics needed to reproduce the original damage pipeline.

The branch was clean at `f5a9f08` before this audit. No runtime combat behavior is changed by this document.

## Confirmed runtime architecture

- `EnemyEntity.hp` and `maxHp` are generic numbers. Most enemies are currently created at 1/1, Hammer Bros at 2/1, and Bowser at 8/8 in `makeEnemy()`.
- `ProjectileEntity` stores a numeric `damage` and free-form string `kind`; it does not carry a typed source attack identity or the selected source attack-strength multiplier.
- Projectile collision dispatch calls `damageEnemy()` with a broad source classification (`sophia` / `other`), properties and pierce strength. Only Mario fireball has a narrow optional identity today, added for Crab.
- Melee paths call `damageEnemy()` directly with numeric literals or calculated values. Those calls also lack a general source attack identity.
- `makeEnemy()` accepts only `kind`, coordinates and BowserType. It does not receive the selected player character, even though level construction already has `charId`.
- `GameSettingsState` and the current runtime source search expose no AttackStrength setting or connection to the five AS3 multipliers. The tested helper's strength argument is therefore not yet backed by a runtime setting.

## Migration blockers that must be solved together

### 1. Source attack identity

A string projectile `kind` is useful for visuals and behavior but is not a complete damage contract. A typed attack identity must distinguish at least:
- Link sword level 1/2/3, including the alternate Zelda-skin damage values (150/225/350 instead of the normal 200/275/400) visible in `Link.as`;
- Simon whip short / morning star / flame whip and his subweapons;
- Ryu sword / jump slash / fire wheel / shuriken / windmill shuriken / fire dragon ball;
- Mario fireball and hammer;
- Mega Man and Bass buster charge states and weapon-specific damage;
- Samus beam variants, missile, bomb and effectively-unbounded Screw Attack;
- Bill normal, machine gun, spread, laser and flare;
- Pit attacks and Sophia normal/hyper/crusher/missile variants.

Do not infer identity from a damage number. Multiple attacks share numeric values while differing in hit cadence, piercing, status effects, special enemy reactions and/or source classes.

### 2. Attack strength setting

The original `AttackStrength.as` multipliers are 0.66, 0.75, 1, 1.75 and 3. The original integration is now confirmed:
- `GameSettings.attackStrength` defaults to `AttackStrength.Normal` and `resetDifficultySettings()` restores Normal.
- `DifficultySettingsMenu` exposes an Attack Strength row and cycles the selected enum value.
- `GameSettings.saveData()/loadData()` includes the `attackStrength` entry.
- `StatManager` copies `GameSettings.attackStrength.strength` into `DamageValue.dmgMult` both when initializing run stats and after loading saved settings.
- `Enemy.takeDamage()` and `Brick` apply `int(dmg * DamageValue.dmgMult)`; this audit's runtime migration concerns enemy damage, while Brick damage must be checked separately before any shared helper is applied to it.

The port currently has the five constants only in `combatdamage.ts`. `GameSettingsState` has no `attackStrength` field, `DEFAULT_SETTINGS` has no Normal default for it, and the port settings menu/persistence has no corresponding control. Thus this is a confirmed parity omission, not an unresolved source behavior.

Required port work:
- add a typed persisted `attackStrength` setting with default `normal`;
- expose all five source choices in the corresponding difficulty settings UI and reset behavior;
- ensure the active run uses the settings snapshot consistently, including after loading/resuming;
- apply the multiplier to original integer source damage before truncation and 1:100 conversion;
- verify every attack family receives the multiplier exactly once, with any source exceptions explicitly documented.

Do not silently hardcode Normal and claim settings parity.

### 3. Enemy health profile and creation context

The source-backed candidate values are recorded in `enemy-health-source-matrix-2026-12-15.md`. The factory must resolve health by original class/state, not just broad kind:
- flying Koopas start at 9 and walking Koopas at 6;
- Bowser's source HP depends on the selected character and BowserType. MarioBase always gets 50; other characters get 24/36/44 for Fireball/Hammer/FireballHammer;
- BowserFake inherits Bowser's conditional assignment in the inspected source; the unused `BOWSER_FAKE` constant is not enough to override it;
- FireEnemy's source HP remains default integer zero with pierce resistance, because its explicit max-health assignment is commented out;
- Podoboo is already separated into the LavaFireBall hazard lifecycle and must not be brought back into enemy HP profiles.

The level builder has `charId` available, but `makeEnemy()` currently does not accept it. Thread the needed creation context explicitly rather than adding global player coupling.

### 4. Stateful thresholds and special damage behavior

The same atomic migration must include:
- Koopa: at <=2 HP enter shell first; otherwise at <=6 while flying transition to walking, retaining remaining HP. The <=2 branch wins if a hit crosses both thresholds. Frozen/dead guards and shell-entry source behavior must be preserved.
- Crab: first MarioFireBall hit while not angry forces HP to 4; other damage subtracts normally; at <=4 transition to angry and set HP to 4 unless frozen/dead. The already implemented attack identity is a partial prerequisite, but the current 1-HP compatibility adaptation must be replaced only as part of this complete migration.
- Bowser's character/type-dependent HP and attack/defeat behavior.
- FireEnemy pierce resistance and zero-HP semantics.
- Shell, stomp, block-bounce, instant-kill and direct-defeat paths that bypass ordinary damage.

### 5. Hit lifecycle is not just a damage number

Before converting all calls, inventory and preserve:
- projectile multi-hit lifetime and per-target hit suppression (`hitIds`, `pierceCount`, Bill hit timer, Ryu windmill hit delay);
- melee attack windows, per-frame or timed de-duplication and hitbox frame gating;
- pierce strength / armor resistance, including source default values;
- freeze, fire, explosive, knockback, stop and star properties;
- damage calls that intentionally defeat directly (HammerWeapon, Screw Attack-like attacks, shell/hammer effects) rather than subtracting finite HP;
- special cases such as Link boomerang stopping without dealing damage.

The damage pipeline should receive a single typed attack descriptor (or an equally explicit typed contract) so identity, source damage, status properties, pierce strength and hit policy cannot drift apart between projectile and melee callers.

## Attack call-site inventory (port)

The following are the currently located direct damage and projectile creation families in `combat.ts`:
- Sophia missile and projectile variants;
- Link bomb, arrow, sword beam and melee sword;
- Mega Man/Bass projectile families, charge shot, Super Arm / debris and direct melee;
- Mario fireball and hammer;
- Samus beam variants, morph bomb and missile;
- Simon dagger, axe, cross, holy water, flame wheel and whip melee;
- Bill normal/machine-gun, laser and flare;
- Ryu shuriken/windmill and melee;
- direct-damage calls for HammerWeapon and special explosive defeat.

The existing source catalog and numeric comparisons are in `combat-attack-damage-source-audit-2026-12-15.md`. That audit records candidate source constants, not proof that every current projectile callsite is already correctly mapped.

## Required implementation sequence

1. Define a typed attack catalog for every implemented attack, with original source class/constant, dynamic charge/upgrade/skin selection and explicit special-damage policy.
2. Resolve and implement the original AttackStrength setting end-to-end, including persisted default and UI/config path, then test source multiplication/truncation.
3. Add the selected character and any necessary source enemy construction context to level creation; implement complete health profiles and Bowser selection.
4. Define one damage dispatch contract shared by melee and projectile paths, retaining attack identity and collision lifecycle metadata.
5. Migrate all enemy HP and finite attack damage together. Migrate Koopa/Crab thresholds in the same change; preserve FireEnemy and direct-defeat exceptions.
6. Add table-driven tests for every health profile, attack-strength multiplier, source truncation boundary, attack mapping, armor/pierce rule, special enemy transition and direct-defeat policy.
7. Run full unit suite, lint, build, Playwright combat flows, and original-asset-backed checks. Manually compare the same attack/character/enemy combinations in the original Flash game before claiming parity.

## Acceptance gates

- No runtime attack is left using an unexplained numeric damage literal.
- Every implemented finite attack maps to a source constant or a documented source-specific exception.
- Every damage path preserves attack identity from creation through collision/dispatch.
- Enemy initial HP and max HP match the source class and selected player/configuration.
- Koopa and Crab thresholds operate on the migrated scale and pass regression tests.
- The five AttackStrength options work end-to-end with source truncation order.
- Piercing, armor, freeze, direct defeat and repeat-hit behavior remain covered.
- No files under `src/com/` are modified. No proprietary source/assets are committed.
- No release or production deployment: personal user playtest and explicit approval remain mandatory.

## Evidence inspected

- Port: `src/engine/combatdamage.ts`, `src/engine/combat.ts`, `src/engine/enemies.ts`, `src/engine/levels.ts`, `src/types.ts`, `src/__tests__/combatdamage.test.ts`.
- Original: `src/com/smbc/enums/AttackStrength.as`, `src/com/smbc/data/GameSettings.as`, `src/com/smbc/data/DamageValue.as`, `src/com/smbc/data/HealthValue.as`, `src/com/smbc/managers/StatManager.as`, `src/com/smbc/messageBoxes/DifficultySettingsMenu.as`, `src/com/smbc/enemies/Enemy.as`, `src/com/smbc/enemies/KoopaGreen.as`, `src/com/smbc/enemies/Crab.as`, `src/com/smbc/enemies/Bowser.as`, `src/com/smbc/characters/Link.as`, and source projectile/character classes referenced by the existing attack audit.

## Verification

Documentation-only audit. No runtime files or gameplay behavior changed. Repository checks are run before committing this audit.


## Follow-up status — 2026-12-16

The typed-identity prerequisite has advanced since this audit was first written. The port now tags the implemented attack families for all ten selectable character IDs, distinguishes Ryu jump slash from ordinary slash, and forwards projectile identity through the generic, Bill, Sophia, and bomb-explosion collision paths. See typed-attack-identity-coverage-audit-2026-12-16.md for the coverage matrix and remaining source-only attack families.

The coordinated damage migration remains blocked for the reasons above: dynamic source damage variants, enemy health profiles and creation context, source truncation order, special transitions, and hit lifecycle still need one shared typed contract. No enemy HP or attack damage values have been migrated by this follow-up.


## Enemy health catalog follow-up — 2026-12-16

A pure source-health resolver now covers every current EnemyKind, including character/BowserType-dependent Bowser and BowserFake health, Koopa flying/walking and shell thresholds, Crab's Mario FireBall 600-to-400 transition and freeze exception, and FireEnemy's default-zero-health / pierce-resistance-11 special case. It is documented in enemy-health-port-vs-source-matrix-2026-12-16.md and covered by table-driven unit tests.

The resolver is not connected to makeEnemy() or damageEnemy(). makeEnemy() currently receives BowserType but not player CharacterId; that context must be threaded through all enemy creation paths. Enemy HP, attack damage, AttackStrength truncation, and all special transitions remain a single coordinated runtime migration.


## Brick damage follow-up — 2026-12-16

Brick.as applies DamageValue.dmgMult and source integer truncation to projectile damage against its 125 source-health units. The port's hitBlockWithProjectile() currently adds the legacy projectile damage directly and does not apply AttackStrength; direct-break, BRICK_BREAKER head-hit, passthrough and item-block behavior are separate paths. See brick-damage-source-parity-audit-2026-12-16.md. Brick damage must be migrated alongside enemy damage, but must not be routed indiscriminately through damageEnemy().
