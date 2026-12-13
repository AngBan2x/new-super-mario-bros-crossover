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

The direct-defeat helper currently clears the status timers represented in `EnemyEntity`, disables further collision through the `dead` state, matches the -200 vertical / water-aware horizontal impulse, and retains direct-death entities until they leave the viewport. The renderer already matches the vertical flip/pivot. However, the ordinary `damageEnemy()` kill path still uses the legacy -240 vertical / +/-85 horizontal impulse relative to the projectile's x coordinate and a fixed 750ms removal; its Sophia branch removes the enemy immediately after spawning its explosion. Those projectile-death paths have not yet been unified with source `Enemy.die()`. The port also does not yet model the source statistics, generic character drop tables, or every generic status/color-object cleanup side effect. The existing Sophia-specific ammo pickup is not a substitute for the full `RandomDropGenerator` behavior.

## Remaining audit work

1. Unify the ordinary `damageEnemy()` kill path with source `Enemy.die()` motion/offscreen cleanup while preserving Sophia and other damage-source-specific effects; then complete enemy/armor statistics, generic character drop tables, and full source-side status/color-object cleanup. The direct-death renderer flip/pivot and offscreen cleanup are mapped. Preserve the distinction between direct death (no damage-source explosion) and projectile-source-specific death graphics.
2. Continue auditing the source allowlist against every original enemy class and verify the mapped transitions; unknown kinds currently fail closed as non-stompable rather than falling through to generic damage.
3. Compare the distinct original `StarBurst.TYPE_STAR` and `StarBurst.TYPE_SHELL_ENEMY` visuals and complete the stomp/shell interaction matrix in browser gameplay.
4. Map remaining original attack classes not yet represented directly in the port, especially Ryu Fire Dragon Ball and the separate Mario/Luigi thrown hammer.
5. Remove the legacy explosive/pierce_armor fallback only after every remaining direct damage caller has a source-backed numeric strength or an explicit non-piercing/direct-defeat semantic.
6. Complete gameplay/browser comparison against the original for each affected weapon, stomp, star-power and resistance matchup; automated tests alone do not establish 1:1 parity.

The invincibility-cheat separation, direct star/shell defeats, source star/shell scoring, stomp score ladder, Bullet Bill/Hammer Bro stomp overrides, and non-stompable Fly/Crab/SpikeTop cases are implemented with regression coverage. GitHub Actions CI passed for commit `4b3b63854d019806d620f5ec29522b4f3f37fb44` (run `49124953116`): 555 unit tests passed, 4 were skipped, type-check and production build succeeded, and both Playwright browser smoke tests passed. The browser suite verifies boot and the new-game/pre-level start flow; it does not compare combat/physics against the original. Manual gameplay validation remains pending while the Windows host is offline.

The uploaded ZIP archives do not contain the original AS3 class files, but the public source repository and pinned revision above provide the reference used for this audit. The direct-defeat helper still does not reproduce every `Enemy.die()` cleanup/stat/drop side effect. Enemy kinds not yet mapped from source are deliberately non-stompable until explicitly audited; no generic stomp damage fallback remains. No AS3 source was modified. This document records verified source findings and pending implementation work; it does not claim full armor-system, death-lifecycle, stomp, or global 1:1 parity.
