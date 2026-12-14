# Projectile Armor-Piercing Strength Audit ? 2026-12-13

## Original source reference

The ActionScript findings in this audit were checked against the public original source repository [JayPavlina/super-mario-bros-crossover](https://github.com/JayPavlina/super-mario-bros-crossover), pinned to commit `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`. Relevant classes include `Enemy.as`, `Character.as`, `MarioBase.as`, `KoopaGreen.as`, `Goomba.as`, `Bloopa.as`, `Lakitu.as`, `CheepFast.as`, `HammerBro.as`, `BulletBill.as`, `Barrel.as`, `FireEnemy.as`, `Spiney.as`, `PiranhaGreen.as`, `Bowser.as`, `Icicle.as`, `ScoreValue.as`, `ScorePop.as`, and `Level.as`. This is a read-only reference; no original ActionScript files are copied into or modified in this port.

## Core finding

The original game uses numeric `PR_PIERCE_AGG` and `PR_PIERCE_PAS` strengths, not a boolean armor-piercing flag. `Projectile.as:38-45` gives every player projectile a default `PR_PIERCE_AGG` strength of **0**. Individual projectile classes may override that value. A target's `PR_PIERCE_PAS` strength is its minimum resistance threshold.

Source constants in `src/com/smbc/main/LevObj.as:89-90`:

- `PIERCE_STR_ARMORED = 5`
- `PIERCE_STR_ARMOR_PIERCING = 6`

## Source-backed attack strengths

| Original attack | `PR_PIERCE_AGG` strength | Source |
|---|---:|---|
| Default player projectile | 0 | `src/com/smbc/projectiles/Projectile.as:38-45` |
| Link arrow | 0 | `src/com/smbc/projectiles/LinkProjectile.as` (`TYPE_ARROW`; no override) |
| Link bomb | 10 | `LinkProjectile.as:82-97` |
| Link shooting sword | 0 | `LinkProjectile.as:99-112` (no override) |
| Link boomerang | 10 | `src/com/smbc/projectiles/LinkBoomerang.as:47-52` |
| HammerWeapon | 11 | `src/com/smbc/projectiles/HammerWeapon.as:22-31` |
| Mega Man default projectile | 0 | `src/com/smbc/projectiles/MegaManProjectile.as:152-155` (base constructor) |
| Mega Man Hard Knuckle | 10 | `MegaManProjectile.as:276-285` |
| Ryu Fire Dragon Ball | 6 | `src/com/smbc/projectiles/RyuProjectile.as:121-130` |
| Ryu Windmill Shuriken | 6 | `RyuProjectile.as:139-155` |
| Ryu ordinary projectile variants | 0 unless overridden | `RyuProjectile.as` (base `Projectile` value) |
| Samus normal beam | 0 | `src/com/smbc/projectiles/SamusShot.as:126-140` (no override) |
| Samus missile | 10 | `SamusShot.as:116-124` |
| Simon dagger / axe / cross | 0 | `src/com/smbc/projectiles/SimonProjectile.as:57-110` (no override) |
| Simon Holy Water | 6 | `SimonProjectile.as:112-128` |
| Sophia ordinary bullet | 0 | `src/com/smbc/projectiles/SophiaBullet.as` (base value) |
| Sophia standard missile (`SH_MISSILE`) | 10 | `SophiaBullet.as:124-132` |
| Sophia homing missile (`SH_HOMING_MISSILE`) | 0 (the strength-10 addition is commented out) | `SophiaBullet.as:111-122` |
| Bill ordinary / machine gun / spread / laser | 0 | `src/com/smbc/projectiles/BillBullet.as` (base value) |
| Bill Flare | 6 | `BillBullet.as:227` |

Character attacks also have their own strength. `Samus.as:321` assigns Samus strength 10. Link, Simon, Ryu, Mega Man and Bill do not override the base character value in their respective character files; Link's attack path explicitly queries `getProperty(PR_PIERCE_AGG)` in `Link.as:1072`.

## Source-backed enemy resistance

| Enemy | `PR_PIERCE_PAS` resistance | Source |
|---|---:|---|
| Barrel | 5 | `src/com/smbc/enemies/Barrel.as:22` |
| Beetle | 5 | `Beetle.as:24` |
| Bullet Bill | 5 | `BulletBill.as:53` |
| SpikeTop | 5 | `SpikeTop.as:24` |
| FireEnemy | 11 | `FireEnemy.as:26` |

The original source therefore distinguishes ordinary attacks, armor-piercing strength 6, stronger strength 10 attacks, and HammerWeapon strength 11. A single boolean cannot represent those matchups.

## Implementation status

The port now carries numeric `pierceStrength` through player projectile hits and bomb-radius damage. An omitted value is interpreted as the original base projectile strength 0; source-specific overrides are explicit. `pierce_always` remains a separate pass-through behavior and does not grant armor penetration.

Source-backed values implemented in `src/engine/combat.ts` and `src/engine/enemies.ts`:

- Link: bomb 10, boomerang 10, arrow and shooting sword 0.
- Mega Man: Hard Knuckle 10; default/charge projectile and Metal Blade 0.
- Samus: missile 10, normal/ice/wave beam 0, Screw Attack character hit 10, morph-ball bomb 0 (`SamusBomb.as` has no piercing override).
- Simon: Holy Water 6; dagger, axe, cross and whip 0.
- Ryu: Windmill Shuriken 6 and melee slash 0. The source Fire Dragon Ball is strength 6, but the current port does not yet expose a distinct matching projectile; `fire_wheel` corresponds to Art of Fire Wheel and remains 0.
- Sophia: standard missile 10; homing missile 0 because the strength-10 source line is commented out. Ordinary cannon shots remain 0.
- Bill: Normal, Machine Gun, Spread and Laser 0; Flare 6.
- Attached `HammerWeapon`: 11. The separate Mario/Luigi `player_hammer` projectile is not the same source class and remains 0 pending a class-level mapping.

The generic projectile collision path and `triggerBombExplosion()` now pass numeric strength to `damageEnemy()`. The Sophia missile path compares its strength to the target threshold, so standard missiles penetrate resistance 5 but not 11; homing missiles retain strength 0. The Atom screen-clear effect explicitly uses strength 11 to cover the highest enemy threshold currently identified.

Incorrect boolean armor bypass tags were removed from the mapped base-strength attacks (Link arrow, Mega Man Metal Blade/charge, Simon dagger/axe/cross, Link shooting sword, Simon/Ryu melee, and Samus wave beam). Bill Flare retains its legacy tag for compatibility, but its numeric strength is authoritative on the Bill projectile path.

Regression coverage now includes the strength 0/6/10/11 ? resistance 5/11 matrix, Sophia standard missile vs resistance-5 armor, and Link/Samus bomb explosion propagation. Validation on the working tree: `bun run test` passed (547 tests), `bun run lint` passed (`tsc --noEmit`), `bun run build` passed (with the existing >500 kB bundle-size warning), and `bun run test:e2e` passed its single application-startup smoke test. The E2E test does not exercise weapon gameplay.

## Non-projectile damage callsites: source findings

A read-only comparison of the remaining legacy damageEnemy() callsites against the original ActionScript found that two are not numeric piercing attacks at all:

| Port callsite | Original behavior | Evidence | Audit conclusion |
|---|---|---|---|
| Sliding shell damages another enemy (src/engine/enemies.ts, shell-vs-enemy block) | A kicked Koopa directly calls enemy.die(); it does not submit a PR_PIERCE_AGG property or compare numeric strengths. | src/com/smbc/enemies/KoopaGreen.as, hitEnemy(): the ST_KICKED branch calls enemy.die() and returns. | Implemented with a direct-defeat path and shell-owned score sequence; exact StarBurst visual and full die() lifecycle remain open. |
| Star contact (src/engine/enemies.ts, player-vs-enemy block) | The base enemy handler directly calls die() when the character has star power. | src/com/smbc/enemies/Enemy.as, hitCharacter(): the char.starPwr branch awards score, creates a star burst, calls die(), and returns. | Implemented with direct defeat and per-enemy star score; exact StarBurst visual and full die() lifecycle remain open. |

The former generic stomp fallback called `damageEnemy(..., ['pierce_armor'], ...)` for enemy kinds without an explicit port branch. That fallback has now been removed. In the original, `Enemy.stompable` defaults to false; only source classes that explicitly opt in may be stomped. The port now uses a source-backed allowlist for Goomba, Koopas/Beetle, Bullet Bill, Hammer Bro, Lakitu, land Bloopa and flying Cheep, then routes those classes through their mapped outcomes. Unknown enemy kinds fail closed as non-stompable until their original class is audited. No stomp collision is represented as numeric piercing or generic HP damage.

The source-backed conclusion is that shell and star contact are direct-defeat behaviors, not numeric piercing. The port now models their direct defeat and score semantics, and uses a source-backed stompability allowlist plus explicit outcomes rather than a generic damage/pierce fallback. Any newly discovered stompable class must be added with its original override semantics; this is not grounds for raising numeric strength of ordinary attacks. No AS3 reference file was modified.

## Stomp behavior: source-class mapping

The generic port stomp fallback must not be interpreted as an armor-piercing attack. The original dispatches to each enemy's virtual `stomp()` implementation, and those implementations perform different state transitions. The base `Enemy.stomp()` scoring uses the exact chain [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000, 1UP], bounded below by each enemy's `scoreStomp`. A same-update double stomp raises Goomba/Beetle points to at least 400. Bullet Bill deliberately does not increment the consecutive-stomp counter. `Character.canStomp` defaults false; `MarioBase` enables it for Mario/Luigi, and `Cheats.everyoneCanStomp` overrides that character capability only after the underwater restriction is checked. The port now models that player-side capability separately from each enemy's `stompable` flag. It uses the source score ladder and known per-enemy minimums, tracks same-update stomps, and handles Bullet Bill, Hammer Bro, Bloopa, Lakitu and flying Cheep with direct defeat and zeroed velocity. Goomba's stomped state lasts 750ms. Fly, Crab, SpikeTop, Spiny, Barrel, FireEnemy, Piranha, Bowser, Icicle and non-flying Cheeps remain non-stompable even with `everyoneCanStomp`; Bloopa is non-stompable in water, including when `waterMode` is active.

The original dispatches to each enemy's virtual `stomp()` implementation, and those implementations perform different state transitions:

| Original class | Original stomp behavior | Port implication |
|---|---|---|
| Goomba | Calls Enemy.stomp(), then enters its die animation and delayed cleanup; it does not use takeDamage(). | Use the squished/death state path, not damageEnemy(). |
| KoopaGreen / KoopaRed | Calls Enemy.stomp(); transitions walking/flying Koopas into walking or shell states according to current state. | Preserve the Koopa state machine; do not apply generic HP damage. |
| Beetle | Inherits KoopaGreen.stomp(); it also sets stompKills=false. | Preserve Koopa shell behavior; armor resistance 5 is not a stomp immunity rule. |
| BulletBill | Calls Enemy.stomp(), then die(), and zeros velocity. | Direct defeat, not armor piercing; implemented. |
| HammerBro | Calls player.hit(this, 'bottom'), then Enemy.stomp(), then die() and zeros velocity when stomping is allowed. | Direct defeat and source stomp minimum score; implemented, with the player-hit side effect still approximated by the port's bounce. |
| Bloopa | On land, calls Enemy.stomp(), then die() and zeros velocity; in water it is not stompable. | Direct defeat on land; water rejection; implemented. |
| Lakitu | Calls Enemy.stomp(), then die() and zeros velocity. | Direct defeat and 800-point minimum; implemented. |
| CheepFast / CheepFlying | Non-flying Cheeps set stompable=false; flying Cheeps are stompable and die with zero velocity. | Non-flying Cheeps reject stomp; flying Cheep uses direct defeat; implemented. |
| Fly | Sets stompable=false and its stomp implementation is not an ordinary kill path. | Reject stomp; do not route to generic damage; implemented. |
| Crab | Sets stompable=false and overrides stomp() as a no-op. | Reject stomp; implemented. |
| SpikeTop | Sets stompable=false and overrides stomp() as a no-op. | Reject stomp; implemented. |
| Spiny, Barrel, FireEnemy, PiranhaGreen, Bowser and Icicle | Set or retain stompable=false; several also override stomp() as a no-op. | Reject stomp, including when everyoneCanStomp is active; implemented. |

Evidence is read-only original source: `Character.as` (`canStomp`), `MarioBase.as` (`_canStomp` and underwater restriction), `Goomba.as`, `KoopaGreen.as`, `Beetle.as`, `BulletBill.as`, `HammerBro.as`, `Bloopa.as`, `Lakitu.as`, `CheepFast.as`, `Fly.as`, `Crab.as`, `SpikeTop.as`, `Spiney.as`, `Barrel.as`, `FireEnemy.as`, `PiranhaGreen.as`, `Bowser.as`, and `Icicle.as`. The port now handles these mapped classes explicitly. The source allowlist is fail-closed: unknown kinds are not stompable until a source class explicitly opts in, and no generic `damageEnemy()` stomp fallback remains.

Star-contact scope also needs care: Enemy.hitCharacter() checks char.starPwr and calls die() directly, regardless of enemy armor resistance. The original invincibility cheat is separate: Cheats.as stores its own invincible flag, and Character.as initializes takeNoDamage/neverTakeDamage from Cheats.invincible and checks takeNoDamage before applying contact damage. It does not set starPwr or instruct Enemy.hitCharacter() to kill enemies. The port's combined p.starTimer/invincible branch was therefore incorrect; the implementation now reserves contact defeat for starTimer and suppresses player damage for the invincibility cheat while preserving stomp and shell interactions.

Likewise, `KoopaGreen.hitEnemy()` in `ST_KICKED` state calls `enemy.die()` directly, emits `StarBurst.TYPE_SHELL_ENEMY`, and awards a shell-owned combo. `kickShell()` resets that combo; subsequent enemy hits award 500, 800, 1000, 2000, 4000, 5000, 8000, then a 1UP. The values are `ScoreValue.SHELL_KICK_SEQ_1..7` and `SHELL_KICK_SEQ_MAX`; `ScorePop.as` renders the zero sentinel as the OneUp clip, and `Level.scorePop()` calls `StatManager.addLife()`.

The port now uses a dedicated direct-defeat path for star contact and kicked-shell collisions instead of `damageEnemy()`. Star contact uses per-enemy source `scoreStar` values (base 200; Goomba/Fly/Icicle 100; Hammer Bro 1000; Bowser 5000), spawns its score and star burst, then defeats the enemy without armor checks or normal attack score. Kicked shells maintain their own hit counter, directly defeat each overlapping enemy, and apply the source score sequence including the 1UP at hit eight. The port's current effect renderer still maps the two original StarBurst variants to its shared star-burst effect. The direct-death helper now clears the represented frozen/stopped/hit-flash state, uses the player's position for the horizontal death impulse, applies zero horizontal impulse in water, and uses the source -200 vertical impulse. It still does not reproduce every `Enemy.die()` cleanup/stat/drop side effect; visual and full lifecycle parity remain open.

### Original `Enemy.die()` lifecycle still outstanding

The pinned source's base `Enemy.die(dmgSrc)` does more than set a death state:

- It increments the armored-enemy statistic when `PR_PIERCE_PAS` exists, and increments the total enemy-defeated statistic outside the title level.
- It removes all status properties, status effects and hit-testable items, and unregisters the enemy's color object.
- If `dropsItems` is true, it calls `RandomDropGenerator.checkDropItem(player.charNameCaps, this)`; the generator uses the active character's drop rate and drop table.
- A non-null damage source selects character-specific death graphics (Sophia, Mega Man, Link, Simon, Samus, Bill, Ryu or Mario fireball). Star contact and kicked-shell contact call `die()` without a damage source, so they use the base death path rather than those projectile-specific explosions.
- The base death path stops timers and animation, enables gravity, sets the death state, flips the sprite vertically (`scaleY=-1)), shifts its y coordinate by its height, and applies `vy=-200`; horizontal impulse is zero in water, otherwise +/-100 based on the player's x position.

A shared base-death path now handles direct star/shell/stomp defeats and ordinary non-Sophia projectile kills: it clears the status timers represented in `EnemyEntity`, disables further collision through the `dead` state, matches the -200 vertical / water-aware horizontal impulse, and retains the entity until it leaves the viewport. The Sophia projectile path now also retains the dead enemy while its SophiaExplosion plays. The renderer matches the source vertical flip/pivot. Still outstanding are the source statistics, generic character drop tables, all generic status/color-object cleanup side effects, and most damage-source-specific death graphics (Mega Man, Link, Simon, Samus, Bill, Ryu and Mario fireball). The existing Sophia-specific ammo pickup is not a substitute for the full `RandomDropGenerator` behavior.

## Remaining audit work

1. Complete the shared `Enemy.die()` lifecycle with enemy/armor statistics, generic character drop tables, full source-side status/color-object cleanup, and the remaining damage-source-specific death graphics. Base motion, offscreen cleanup, and renderer flip/pivot are now mapped. Preserve the distinction between direct death (no damage-source explosion) and projectile-source-specific death graphics.
2. Continue auditing the source allowlist against every original enemy class and verify the mapped transitions; unknown kinds currently fail closed as non-stompable rather than falling through to generic damage.
3. Compare the distinct original `StarBurst.TYPE_STAR` and `StarBurst.TYPE_SHELL_ENEMY` visuals and complete the stomp/shell interaction matrix in browser gameplay.
4. Map remaining original attack classes not yet represented directly in the port, especially Ryu Fire Dragon Ball and the separate Mario/Luigi thrown hammer.
5. Remove the legacy explosive/pierce_armor fallback only after every remaining direct damage caller has a source-backed numeric strength or an explicit non-piercing/direct-defeat semantic.
6. Complete gameplay/browser comparison against the original for each affected weapon, stomp, star-power and resistance matchup; automated tests alone do not establish 1:1 parity.

The invincibility-cheat separation, direct star/shell defeats, source star/shell scoring, stomp score ladder, Bullet Bill/Hammer Bro stomp overrides, and non-stompable Fly/Crab/SpikeTop cases are implemented with regression coverage. GitHub Actions CI passed for commit `665e408dd32b547140dc009ffd0bc2137a05de18` (run `49125512459`): 557 unit tests passed, 4 were skipped, type-check and production build succeeded, and both Playwright browser smoke tests passed. The browser suite verifies boot and the new-game/pre-level start flow; it does not compare combat/physics against the original. Manual gameplay validation remains pending while the Windows host is offline.

The uploaded ZIP archives do not contain the original AS3 class files, but the public source repository and pinned revision above provide the reference used for this audit. The direct-defeat helper still does not reproduce every `Enemy.die()` cleanup/stat/drop side effect. Enemy kinds not yet mapped from source are deliberately non-stompable until explicitly audited; no generic stomp damage fallback remains. No AS3 source was modified. This document records verified source findings and pending implementation work; it does not claim full armor-system, death-lifecycle, stomp, or global 1:1 parity.

## Source audit: complete `Enemy.die()` statistics and random drops

The original v3.1.21 source is available in the public [JayPavlina/super-mario-bros-crossover repository](https://github.com/JayPavlina/super-mario-bros-crossover), whose README identifies it as the final Flash source release. The following source files were fetched from repository revision `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc` (read-only):

- `src/com/smbc/enemies/Enemy.as` (blob `a29a26c4c4b798b475e22fd9107baa920dc7e1f5`)
- `src/com/smbc/data/RandomDropGenerator.as` (blob `cf47c2d36400c0eeea28fb20b2c4a2cd8bf7ae18`)
- `src/com/smbc/data/ScoreValue.as` (blob `5ad812048e0e8656b85a4b24cb3cd3acc26801f0`)
- `src/com/smbc/managers/StatManager.as` (blob `3ad86ff1c750f41c958ae055fdae990739aa2913`)
- `src/com/smbc/graphics/StarBurst.as` (blob `f1206b5f51d60b805843b79ef4a0525ad2ce330a`)
- `src/com/smbc/enemies/KoopaGreen.as` (blob `df99f472e70473080ed7379c1a11f9d870190069`)

### Exact base death responsibilities

`Enemy.die(dmgSrc)` first returns if already in `ST_DIE`. Otherwise it:

1. Increments `StatManager.numArmoredEnemiesDefeated` when the enemy currently has `PR_PIERCE_PAS`.
2. Removes all status properties, status effects, and hit-testable items.
3. Increments `numEnemiesDefeated` except when the active level is `TitleLevel.instance`.
4. Unregisters the enemy from the level's color-object collection.
5. Calls `RandomDropGenerator.checkDropItem(player.charNameCaps, this)` when `dropsItems` is true. The base `Enemy` value is true; per-class overrides still need a complete scan.
6. Selects a damage-source-specific visual only when `forceDefaultDeath` is false and a recognized `dmgSrc` is supplied. Direct star/shell/stomp calls have no damage source and therefore use the base death path.
7. Stops timers and animation, clears stun/color state, enters `ST_DIE`, sets `stopHit`, enables gravity, sets the vertical flip, and applies the source death impulse. In water horizontal velocity is zero; otherwise it is +/-100 according to the player's position. Vertical velocity is -200 and the enemy's y position is shifted by its height.

### Exact random-drop algorithm

`RandomDropGenerator.checkDropItem(type, source)` is not a universal fixed 25% Sophia-ammo drop:

- Bass is mapped to Mega Man's drop table.
- The chance is `player.dropRate + GameSettings.itemDropRate.dropRateOffset`.
- Brick sources modify the chance: empty bricks multiply by 0.25; item/coin blocks multiply by 0.5.
- Debug `ALWAYS_DROP_ITEMS` forces the chance to 1.
- A first random roll decides whether anything drops. Character Select and Title Level are excluded.
- A second random roll selects an entry from the active character's `dropArr`.
- The selected pickup class is resolved from the current character number, then `Pickup.appearFromObject(source)` places it relative to the defeated enemy or source object.

The character's `dropArr` is dynamic and depends on the active character/upgrades and `classicMode`. For example, Link switches between bomb, arrow, or combined tables; Samus may have no missile drops in classic mode without the missile upgrade; Sophia uses standard missile, homing missile, or a weighted combined table. This is why a generic fixed pickup list would be incorrect.

### Port gap confirmed by current code

The current port's `EnemyEntity` has no source-backed `dropsItems` flag. `GameState` has no corresponding enemy-defeat / armored-enemy-defeat statistics. The only enemy-death drop helper is `src/engine/sophiaDrops.ts`, which handles Sophia ammunition with a fixed default chance of 0.25 and simplified type selection. There is no equivalent general character-specific `dropArr` / `PickupInfo.getPickupClass()` pipeline for Mario, Luigi, Link, Mega Man/Bass, Samus, Simon, Bill, or Ryu.

Therefore, the earlier phrase "full source-side status/color-object cleanup" must not be read as claiming that statistics and generic random drops are implemented. The direct-death helper currently clears only the status timers represented by `EnemyEntity`; it does not yet reproduce the original statistics, generic random-drop selection, or all source cleanup side effects.

### Next implementation boundary

Do not add speculative random drops or increment counters on every death without first mapping:
- each supported character's `dropRate`, static `dropArr` declarations, and runtime `updDrops()` transitions;
- the `ItemDropRate.dropRateOffset` values;
- all enemy subclasses that set `dropsItems = false` or otherwise alter the death path;
- pickup class/type mapping and `appearFromObject()` positioning;
- the exact statistic reset/persistence boundaries in `StatManager`.

Implement the source-backed statistics and the generic drop pipeline as separate, testable changes. Until then, generic enemy drops and defeat-stat parity remain explicitly incomplete. No original AS3 file was modified.


## Original enemy-drop tables: character audit

This section extends the read-only source audit at original revision `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`. No original AS3 file was modified.

### Shared drop algorithm

Verified in `Character.as`, `RandomDropGenerator.as`, `ItemDropRate.as` and `GameSettings.as`:

- `Character.dropRate` defaults to **0.25**. `RandomDropGenerator` also declares 0.25 base rates for Link, Mega Man, Ryu, Samus, Simon and Sophia.
- `Character` obtains `dropArr` from the active character class's static `DROP_ARR`; if that property is absent or null, it assigns an empty array.
- The selected rate is `player.dropRate + GameSettings.itemDropRate.dropRateOffset`. The offsets are Very Low `-0.05`, Low `-0.025`, Normal `0`, High `+0.075`, and Very High `+0.15`.
- For a Brick source only, an empty brick multiplies the rate by `0.25`; a brick containing an item/coin multiplies it by `0.5`. These multipliers do not apply to ordinary enemy deaths.
- The debug override sets the rate to 1 only when both `DEBUG_MODE` and `ALWAYS_DROP_ITEMS` are true. The pinned source has `ALWAYS_DROP_ITEMS = false`.
- The first random roll decides whether a drop occurs. Character Select and Title Level are excluded. A second independent roll selects a pickup from the active `dropArr`, whose thresholds are tested from highest to lowest. The resulting pickup is constructed using the active character's pickup class and positioned with `Pickup.appearFromObject(source)`.

### Character tables and dynamic selection

| Character | Source table / selection | Enemy-drop result |
|---|---|---|
| Mario / Luigi | No `DROP_ARR` on Mario, Luigi or `MarioBase`; `Character` falls back to `[]`. | No enemy drop table. |
| Link | Classic: bombs if `LINK_BOMB` is active; otherwise arrows if `LINK_BOW` is active; otherwise empty. Modern: arrows and bombs with a 50/50 threshold when bow is active; otherwise bombs only. | Dynamic; must follow upgrade changes and classic-mode rules. |
| Samus | Classic: missiles only while `SAMUS_MISSILE` is active; otherwise empty. Modern: missile ammo. | Dynamic; classic mode can disable drops until missile upgrade. |
| Simon | `[0, SIMON_HEART_SMALL]`, `[0.8, SIMON_HEART_BIG]`. | 80% small heart, 20% big heart. |
| Ryu | `[0, RYU_NINJITSU_AMMO_SMALL]`, `[0.8, RYU_NINJITSU_AMMO_BIG]`. | 80% small ammo, 20% big ammo. |
| Mega Man | `[0, MM_WEAPON_ENERGY_SMALL]`, `[0.825, MM_WEAPON_ENERGY_BIG]`. | 82.5% small energy, 17.5% big energy. |
| Bass | Same small/big weapon-energy table as Mega Man. `RandomDropGenerator` also explicitly maps Bass to Mega Man's drop table/pickup class. | Same table and pickup mapping as Mega Man. |
| Bill | No static `DROP_ARR`; falls back to `[]`. | No enemy drop table. |
| Sophia | Modern: missile ammo and homing-missile ammo with a 50/50 threshold. Classic: standard missile ammo if that upgrade is active; else homing ammo if its upgrade is active; else empty. | Dynamic; standard missile takes precedence when both are active in classic mode. |

The source lookup for `dropsItems` found only the base `Enemy.as` declaration, where it defaults to `true`; no subclass override was located at the pinned revision. The base `Enemy.die()` invokes `RandomDropGenerator.checkDropItem()` for every death while that flag remains true, including direct deaths that do not carry a projectile damage source.

### Port gap and implementation boundary

The current port has a Sophia-only enemy-ammo helper in `src/engine/sophiaDrops.ts`. The helper models Sophia's 25% base chance and character-specific table selection, but the port does not yet have the shared original drop pipeline for Link, Samus, Simon, Ryu, Mega Man or Bass. It also does not model the configurable item-drop-rate offsets. The current helper is not evidence that all original enemy death paths have drop parity.

Before implementing generic drops, map each original pickup string to the correct port pickup kind and collection effect; reproduce the original dynamic `updDrops()` transitions; route all source-equivalent `Enemy.die()` paths (projectile, stomp, star, shell and direct defeat) through one drop decision without double-spawning; and make randomness injectable for deterministic tests. Preserve the original no-table behavior for Mario/Luigi and Bill. Do not add guessed pickups or apply brick multipliers to enemy deaths.

### Pinned source files used in this audit

- `characters/Character.as` — blob `f1d4cf89ce4bfbc47b38bab46c287ddd2f86bf86`
- `data/RandomDropGenerator.as` — blob `cf47c2d36400c0eeea28fb20b2c4a2cd8bf7ae18`
- `enums/ItemDropRate.as` — blob `34cfed1d90bb91da3afae19df47d5cfc020050ed`
- `characters/Link.as` — blob `4d34976a423883328429d724aad4f018d70d4c51`
- `characters/Samus.as` — blob `008e45821415dd663c4c2a41efbd186005abb4f9`
- `characters/Simon.as` — blob `b85bec72d669ad9f3fe7447640800f4c3be80a46`
- `characters/Ryu.as` — blob `95109fe1719e891a49d2888880d69ca2397a4b50`
- `characters/Sophia.as` — blob `88ff5d34c3fd12dce724983cb0423dd603c8e5eb`
- `characters/MegaMan.as` — blob `cdbdbec93bc60f67b509f5be4ca30bd6bf7f22a5`
- `characters/Bass.as` — blob `96ada63e767de3e02c193321a3e1439e935f0be2`
- `characters/Bill.as` — blob `ac239dc67f770d8fd192c7240beaa25e34ec42dd`
- `characters/base/MarioBase.as` — blob `eeb8d6aedeb656b3882a4e868f4795295f6e11f7`


## Original regular-ammo pickup behavior and port data-model gap

The drop-table audit is not sufficient to implement enemy drops: the selected pickup is constructed through `PickupInfo.getPickupClass(charNum)`, and its collection behavior is dispatched through the character's `hitPickup()` implementation. The following mappings are source-backed at the same pinned original revision:

| Character | Regular pickup strings | Collection behavior |
|---|---|---|
| Link | `REG_bombAmmo`, `REG_arrowAmmo` | Adds 2 to the corresponding separate bomb or arrow reserve. Bomb ammo also unlocks the bomb upgrade if it is not already active. |
| Samus | `REG_missileAmmo` | Adds 2 missiles and activates the missile upgrade. |
| Simon | `REG_heartSmall`, `REG_heartBig` | Adds 1 or 5 to the shared hearts reserve. |
| Ryu | `REG_ninjitsuAmmoSmall`, `REG_ninjitsuAmmoBig` | Adds 5 or 10 to the shared ninjitsu reserve. |
| Mega Man / Bass | `REG_weaponEnergySmall`, `REG_weaponEnergyBig` | Recovers 8 or 40 weapon-energy units, directed to the primary energy weapon, then the secondary, or the least-filled weapon when Energy Balancer is active. A refill already in progress queues additional energy pickups. |
| Sophia | `REG_missileAmmo`, `REG_homingMissileAmmo` | Unlocks the corresponding missile family and adds 6 standard or 2 homing missiles. |

`PickupInfo.getPickupClass()` resolves the character-specific `<CharacterName>Pickup` class. `RandomDropGenerator` remaps Bass to Mega Man before table selection and pickup-class resolution, so Bass uses `MegaManPickup`. The original `Character.hitPickup()` increments the ammo-pickup statistic for types registered in `PickupInfo.AMMO_DCT`, then delegates the actual ammo effect to the character implementation.

`Pickup.appearFromObject()` initially positions a drop at the source's horizontal midpoint and at its vertical midpoint plus half the pickup height. It enables gravity defiance and starts a 4-second timer; the pickup then fades to alpha 0.65 and is destroyed after another 3 seconds. Character pickup subclasses can change motion/animation: Mega Man, Simon and Ryu pickups enable gravity when they are not inside a block. These details must be kept distinct from block-emergence behavior.

The current port's `HeroEntity` has one generic `ammo` / `maxAmmo` pair plus Sophia's two explicit missile reserves. It does not yet represent Link's separate bomb/arrow reserves or Mega Man/Bass per-weapon energy pools and active refill selection. The current `collectPickups()` regular-ammo cases only handle Sophia's two ammo strings. Therefore, adding the remaining enemy drops now would either discard the original per-character collection semantics or require an incomplete approximation. The next prerequisite is a source-faithful per-character ammo model and pickup-collection dispatch, with deterministic tests for capacity, unlocks, active weapon selection and simultaneous Mega Man refills.

### Additional pinned pickup source files

- `data/PickupInfo.as` — blob `86a8d0225e392b82acc87e40fd3b452055098ff2`
- `pickups/Pickup.as` — blob `9998f21c7e083663c3a66a1650402be823955514`
- `pickups/LinkPickup.as` — blob `5175b80d9037c503d85cd1640fbe7ccb909e9213`
- `pickups/MegaManPickup.as` — blob `fe3c314589fb808eb9b76c5f53d0106c9ec1fa8b`
- `pickups/SamusPickup.as` — blob `abfb366a4bded0b0453647c669b976889810754e`
- `pickups/SimonPickup.as` — blob `081f847fea4175e567c2d4a8225ddfdc8bae3796`
- `pickups/RyuPickup.as` — blob `83f258e14da1566d50679b432d29c52dda2a6528`
- `pickups/SophiaPickup.as` — blob `ecaa117ccde16f2848732839ed1f072c0eb4927c`
- `characters/base/MegaManBase.as` — blob `1e67366dcfcae8cba4183e300764be84176123a8`


## Enemy-defeat statistics: persistence boundary

The original `Enemy.die()` updates two separate `StatManager` counters:

- `numEnemiesDefeated` increments for every enemy death except deaths while the active level is `TitleLevel.instance`.
- `numArmoredEnemiesDefeated` increments when the enemy has the `PR_PIERCE_PAS` property. This checks property presence, not the numeric resistance value used for attack matching.

At the pinned source revision, `StatManager.prepareLoadSaveStats()` includes both counters in saved data. `resetAllStats()` resets campaign/player state but does not assign either counter; `resetLevelStats()` only clears the per-level statistics vector and area statistics. Their setters clamp values to the global stat bounds and unlock cheats after the game has been beaten: 1,000 total enemy defeats unlocks Invincibility, and 200 armored-enemy defeats unlocks All Weapons Pierce. This is profile progression, not a per-level counter.

The port's `GameState` currently has no equivalent profile-stat store. Do not add these counters as ordinary per-level state or reset them when rebuilding a level. Implement them only alongside the port's persistent profile/save model, with tests for title-screen exclusions, direct-death deduplication, persistence across level transitions and new campaigns, and the post-victory cheat-unlock thresholds.

Pinned source: `managers/StatManager.as` blob `3ad86ff1c750f41c958ae055fdae990739aa2913`; `enemies/Enemy.as` blob `a29a26c4c4b798b475e22fd9107baa920dc7e1f5`.


## Original per-character ammo reserves

`Character.getAmmoVec()` reads each character's `AMMO_ARR` entries as `[ammoType, defaultAmount, maxAmount]`; `StatManager` stores a separate remaining-ammo value for each entry. The original model is therefore not one shared `ammo` number:

| Character | Ammo reserves at initialization | Important capacity changes |
|---|---|---|
| Link | Bombs: 3/20. Arrows: 10/20. | Bomb Bag and Quiver upgrades increase their respective caps. |
| Samus | Missiles: 8/40. | Missile Expansion raises the cap to 99. |
| Simon | Hearts: 15/99. | One shared hearts reserve pays for all subweapons. |
| Ryu | Ninjitsu: 50/99. | Scroll raises the cap to 200. |
| Sophia | Standard missiles: 9/60; homing missiles: 3/20; hover: `HOVER_MAX/HOVER_MAX`. | Each missile family has its own reserve; hover is a separate resource. |
| Mega Man | Eleven weapon-energy reserves, each initialized at 112/112. | Each weapon has its own reserve; energy pickups select a weapon using primary/secondary priority or Energy Balancer. |
| Bass | Same eleven weapon-energy reserves as Mega Man. | Bass uses the Mega Man ammo/drop framework. |
| Bill | No active `AMMO_ARR`; the only declaration found is commented out. | Weapons are not represented by the original shared ammo-reserve array. |
| Mario / Luigi | No character ammo reserve table found in the audited classes. | No generic ammo pool should be added on the basis of the drop system. |

The three-element array schema is defined by `Character.IND_AMMO_ARR_DEFAULT = 1` and `IND_AMMO_ARR_MAX = 2`; `getAmmoVec()` converts the per-character declarations into independent StatManager indices. The current port's single `HeroEntity.ammo` field cannot preserve Link's two reserves or Mega Man/Bass's eleven independent reserves. A typed resource map keyed by each character's actual ammo type is the prerequisite; do not overload the current scalar or silently merge pools.

Pinned declarations: `characters/Character.as` blob `f1d4cf89ce4bfbc47b38bab46c287ddd2f86bf86`; `characters/Link.as` blob `4d34976a423883328429d724aad4f018d70d4c51`; `characters/Samus.as` blob `008e45821415dd663c4c2a41efbd186005abb4f9`; `characters/Simon.as` blob `b85bec72d669ad9f3fe7447640800f4c3be80a46`; `characters/Ryu.as` blob `95109fe1719e891a49d2888880d69ca2397a4b50`; `characters/Sophia.as` blob `88ff5d34c3fd12dce724983cb0423dd603c8e5eb`; `characters/base/MegaManBase.as` blob `1e67366dcfcae8cba4183e300764be84176123a8`; `characters/MegaMan.as` blob `cdbdbec93bc60f67b509f5be4ca30bd6bf7f22a5`; `characters/Bass.as` blob `96ada63e767de3e02c193321a3e1439e935f0be2`; `characters/Bill.as` blob `ac239dc67f770d8fd192c7240beaa25e34ec42dd`.


## Mega Man / Bass weapon-energy model: source audit

Pinned original source revision: `83974eb7b3d554b9c8c5da07f64bfd608f3f65fc`.

### Per-weapon reserves and costs

`MegaManBase.MAX_WPN_ENGY` is **112**. Every entry in the character's `AMMO_ARR` initializes that weapon's separate reserve at 112/112.

- Mega Man has 11 reserves: Super Arm, Metal Blade, Hard Knuckle, Rush Coil, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Rush Jet, Water Shield and Screw Crusher.
- Bass has 9 reserves: Super Arm, Metal Blade, Hard Knuckle, Pharaoh Shot, Charge Kick, Flame Blast, Magma Bazooka, Water Shield and Screw Crusher. Bass has no Rush Coil or Rush Jet entries.
- Mega Man's `START_WITH_UPGRADES` contains Rush Coil; Bass's start-upgrade list is empty.

Original depletion costs in `AMMO_DEPLETION_ARR`:

| Weapon / action | Energy |
|---|---:|
| Super Arm | 8 |
| Metal Blade | 2 |
| Hard Knuckle | 8 |
| Pharaoh Shot | 4 |
| Rush Coil | 4 |
| Pharaoh Balloon | 8 |
| Charge Kick | 4 |
| Flame Blast | 4 |
| Magma Bazooka | 2 |
| Charged Magma Bazooka | 12 |
| Water Shield | 16 |
| Screw Crusher | 2 |

### Energy pickup and refill behavior

- Small Weapon Energy restores 8; Big Weapon Energy restores 40.
- `MegaManEnergyBar.NUM_UNITS_PER_BAR` is 4, so the refill timer applies 2 ticks for a small pickup and 10 for a big pickup. Each tick adds 4 energy.
- The target is selected in this order: primary weapon if it uses energy and is not full; otherwise secondary weapon if it uses energy and is not full; otherwise, if Energy Balancer is owned, the owned energy weapon with the least current reserve.
- `getAmmoTypeWithLeastAmmo()` checks `upgradeIsActive(ammoType)`; it does not choose an unowned weapon.
- If another energy pickup is collected while a refill timer is active, the pickup is queued. Once the current refill completes, the source processes the queued pickup and selects a target again.
- Mega Man and Bass share the same small/big drop table: 82.5% small energy and 17.5% big energy.

### Current port gap

The port still uses one shared `HeroEntity.ammo` scalar for Mega Man and Bass. The current initial scalar is 28 with a nominal max of 99; it cannot represent the original 11 or 9 independent reserves. Weapon firing debits that scalar instead of a weapon-specific pool. Current port costs also differ from the source for Metal Blade (1 vs 2), Hard Knuckle (2 vs 8), Pharaoh Shot (2 vs 4), Flame Blast (2 vs 4), Water Shield (3 vs 16) and Rush Coil (3 vs 4); Screw Crusher's current cost of 2 matches the source.

The port currently exposes only a subset of the original energy weapons and has no primary/secondary energy selection, Energy Balancer least-energy selection, timed four-unit refill, or queue for pickups collected during an active refill. It also unlocks Rush Coil through the shared Fire Flower path for Bass, despite Bass having no Rush Coil reserve in its source `AMMO_ARR`.

### Safe implementation boundary

Do not replace the shared scalar with another guessed scalar or map every weapon to a generic pool. The next implementation must define character-specific weapon-energy keys, initialize only the source-backed weapons for each character, map each supported port weapon to its original energy key and cost, and add deterministic tests for primary/secondary selection, Energy Balancer selection, capacity clamping, timed refill increments and queued pickups. Unsupported original weapons should remain explicitly unimplemented until their behavior is mapped.

### Pinned source files

- `characters/base/MegaManBase.as` — blob `1e67366dcfcae8cba4183e300764be84176123a8`
- `characters/MegaMan.as` — blob `cdbdbec93bc60f67b509f5be4ca30bd6bf7f22a5`
- `characters/Bass.as` — blob `96ada63e767de3e02c193321a3e1439e935f0be2`
- `graphics/MegaManEnergyBar.as` — blob `7c362781a51fc3fd9c486112c3cec8a566c2b4f8`
