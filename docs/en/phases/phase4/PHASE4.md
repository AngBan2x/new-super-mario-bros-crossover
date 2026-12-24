# Phase 4: enemies, projectiles and remaining pickups

**Status: in progress (started 2026-12-09).** Goal: 1:1 port of the original's AI and interactions (`src/com/smbc/enemies`, `projectiles`, `pickups`, `HitTester`). Problems found while testing are logged in [`PHASE4_LOG.md`](PHASE4_LOG.md).

## 1. Starting point
- Complete Mario (physics, grow, shrink, die); blocks, pipes, platforms, flags and basic pickups (mushroom, 1UP, flower) work (Phase 3). Mario's fireballs exist but hurt nothing.
- The level's `enemy*` objects draw nothing: there are no enemy entities.
- The enemy sheet (`BmdInfo_Enemy000.png`, atlas sheet 93) and per-frame `hit` boxes are already extracted.

## 2. Findings from the original that shape the design (AS3 source)

**Inventory in the SMB levels (cell counts):** Goomba 143, PiranhaGreen 111, KoopaGreen 70, WingedKoopaGreen 46, FireBar 60 (left/right/long), CheepSlow 28, Blooper 28, Beetle 22, KoopaRed 21, Podoboo 21, HamBro 19, CheepFast 14, Bowser 8 (+ `bowserAxe` 8, `bowserFireBallStart` 7), WingedKoopaRed 6, `vineStart` 5, `flyingCheepStart/End` 4, `lakituStart/End` 3, `bulletBillStart/End` 2.

**Placement (`Level.as`, cell loop).** Every `AnimatedObject` is placed at `x = col*32 + 16`, `y = (row+1)*32` (feet on the tile's bottom edge); `shiftRight` adds 16 px and `shiftUp` subtracts 16 px.

**Activation.** An object only updates while on screen: `AnimatedObject.checkStgPos` adds it to the level if `locStgLft - 2*TILE < nx < locStgRht + 2*TILE` and removes it when it leaves that range (it freezes, not destroyed). It is only destroyed when it leaves through the bottom (`dosBot`) or, once dead, when it leaves the screen (`destroyOffScreen`). The camera only moves right, so an enemy left behind freezes.

**Physics (`AnimatedObject`).** `updateObj`: `updateStats` -> `gravityPull` (`if(!onGround) vy += gravity*dt`) -> `updateLoc` (`vyMaxPsv` cap if set) -> collisions. This is the same as what `core/pickups.ts` already replicates (walls: reverse `vx` unless `touchedWall`, and place against the wall; ground: `ny = g.hTop`, `onGround`).

**Mario-enemy collision (`HitTester.checkLastHitPoints`).** Both objects' previous-frame boxes (`lh*`) are used. If Mario was above (`lhBot <= enemy.lhTop`) -> "bottom" hit = stomp, wherever he is horizontally. If he was only beside it, there is a stomp only if `!onGround` and `0 <= Mario.hBot - enemy.hTop <= STOMP_PADDING (15)`. Any other overlap hurts (`hitEnemy` with a side other than "bottom"). A `stunned` enemy uses its current box.

**Stomp (`Character.hitEnemy` / `bounce`, `Enemy.stomp`).** Mario: `vy = -300` (`bouncePwr`), `ny = min(ny, enemy.hTop)`. Enemy: stomp streak counter `numContStomps` (reset to 0 on touching the ground, except springs); streak points 100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000 and from the 11th on a life (`STOMP_SEQ_MAX = 0` = 1UP); the value is the larger of the streak and the enemy's `scoreStomp`; Goomba/Beetle stomped in the same cycle give at least 400 (`DOUBLE_STOMP`). The score appears at `(nx, hTop - 50)`. Underwater Mario cannot stomp (`canStompUnderWater = false`): he gets hurt.

**Damage to Mario (`Character.takeDamage`).** Big -> small (with invulnerability), small -> dies. Already implemented in `Mario.hit()`.

**Enemy death (`Enemy.die`).** By fireball (damage 1000 >= health, e.g. Goomba 250), by a block hit from below (`gBounceHit`: 100 points + `StarBurst`), star or shell: it flips (`scaleY = -1`, `ny -= height`), `vy = -200`, `vx = +-100` (away from Mario), no collisions, and is destroyed when it leaves the screen. Points `scoreAttack` / `scoreBelow` / `scoreStar` at `(nx, hTop - 50)`.

**Enemy-enemy contact (`Enemy.hitEnemy` / `shiftHit`).** On overlap, the one that was heading into the other reverses `vx`; if they were already overlapping, each is pushed apart by `pen/2 + 0.2` px.

**Goomba.** 28x30 box (atlas), `xSpeed` 65 (`ENEMY_WALK_SPEED_NORMAL`; 90 with fast speed), `gravity` 1400 with no fall cap, starts heading left, frames `walkStart`/`walkEnd` (animated at the original's timer pace) and `die`. Stomped: `die` frame, stays 750 ms without moving or hitting, then destroyed. Points: stomp 100 (streak), attack 100, below 100, star 100.

## 3. Sub-phases
Order agreed on 2026-12-09 (each leaves the game playable, with tests and a log entry):

- [x] **4A. `Enemy` base and Goomba (done 2026-12-10, pending test in Brave).** `core/enemies.ts` (physics, camera activation, enemy-enemy contact, flipped death), stomp/damage/streak scoring in `Game`, fireballs that kill, hit from below, view (`ActorsView`) and `StarBurst`. Tests `tests/enemies.ts`.
- [x] **4B. Green and red Koopa (done 2026-12-13, pending Brave test)** (shell, kick, point chain, winged versions, red does not walk off ledges). See section 6.
- [x] **4C. Piranha, Beetle, fire bars and podoboo (done and confirmed 2026-12-19).** See section 7. Requires regenerating `atlas.json` (extractor updated).
- [x] **4D (done and confirmed 2026-12-19; see section 8).** **4D. Aquatic and flying:** Cheep (slow, fast, flying with its spawner), Blooper, Lakitu + Spiney.
- [x] **4E. Hammer Bro, Bullet Bill and cannons (done and tested 2026-12-20, see section 9)** (3H.2).
- [x] **4F. Bowser, his fireballs, bridge and axe (done and confirmed 2026-12-21)** (3E.4). 4F.1 Bowser, fake Bowser, fire and hammers (section 10); 4F.2 bridge, chain, axe with Bowser and full camera (L12-L15). Deferred: boss music (sounds phase); hammer rate, fire ball animation and enemy death fall not measured (L11).
- [ ] **4G. Remaining pickups** (3D.3). **4G.1 star and star power: done 2026-12-21, pending test (L17).** **4G.2 poison mushroom, clock, atom and Hudson bee: done and confirmed 2026-12-22 (L18).** Hammer, wing (timer only) and Exploding Rabbit done afterwards (L23, pending test).
- [ ] **4H. Vines** (3F.3): `Vine`, Mario's `ST_VINE` state with its sprites and area change. **Done and confirmed 2026-12-22 (L21).**
- [x] **4I. (done 2026-12-22, L22; pending test) Enemy palettes per theme/skin** (if not solved earlier with each enemy) and clearing nearby enemies when respawning at the halfway point (`HW_ENEMY_REMOVAL_DIST`). **Reopened 2026-12-23: each skin's own enemy sheet was missing. Done (L28), pending test.**
- [ ] **4J. Swimming** (`core/water.ts`): water areas and the Wing. Paddle strokes, underwater gravity, surface, pit suction, no stomping, bubbles and waves. **Done 2026-12-23 (L27), pending test.** Paddle sound: sounds phase. Water haze drawn over the characters (L29), pending test.
- [x] **4K. Missing enemies** (done 2026-12-24, L30; pending test): `enemyBarrel`, `enemyCrab`, `enemyFly`, `enemyFireEnemy`, `enemyIcicle`, `enemySpikeTop` (`core/specialEnemies.ts`). No level uses `barrelSpawner`, so it was not ported; `enemySpiney` placed in a level stays in 9B.

## 4. Open questions / assumptions
- While Mario dies, enemies freeze (as in SMB); not verified in the AS3.
- Underwater stomp: depends on Mario's water physics (not ported yet); the `canStomp` hook stays `true`.
- Enemy palettes per theme (brown/blue/gray Goomba): 4I.

## 5. 4A implementation notes
- Code: `core/enemies.ts` (`Enemy`, `Goomba`, `stepContacts`), `StarBurst` and `Fireball.hitEnemy` in `core/actors.ts`, `Mario.bounce`, `World.viewLeft/playerX`, `Game.stepContacts` call, enemy view in `graphics/actorsView.ts`. Tests: `tests/enemies.ts`.
- Flipped death: `scaleY = -1; ny -= height` (see log L2).
- Walk animation: 2 frames, per-enemy counter on the ANIM_SLOW timer (real period 133 ms, see L3), on screen only (see L1).
- Enemies near the halfway spawn (6 tiles) are removed on respawn there; the same removal after leaving a pipe (`leavePiranhas`) is pending for 4C.

## 7. Implementation notes for 4C
- **Atlas:** the Beetle (and Crab, Fly, Cheeps, Icicle, Barrel, Fire Enemy) use an unnamed sprite (a 40x82 shape) as crop mask instead of `SkinMask`; `tools/extract_atlas.py` now recognises it (size = shape bounds x scale) and clamps the crop to 4 px below the origin so the neighbouring sheet cell is not included. **`atlas.json` must be regenerated** with the command in `docs/guide/RUNNING.md`.
- **Piranha (`core/piranha.ts`):** below/rise/above/lower states, 75 px/s, 46 px travel, 1 s wait; it only rises when Mario is not within 2 tiles (red 1.4) nor on top of the pipe; open/close mouth on the SLOW timer; drawn behind the ground; cannot be stomped; untouchable while hidden after lowering (`stopHit`); a fireball kills it (+200). `UpsideDown` versions hang from the ceiling.
- **Beetle (`Beetle` in `core/koopas.ts`):** a Koopa that does not turn at ledges, fireball-proof, shell without the legs phase, points 100/100/200.
- **Fire bars and podoboo (`core/hazards.ts`):** bar of 6 (12 "Long") fire balls 16 px apart rotating 106 deg/s (Left counter-clockwise), hit box = the rotated `HRect` (SAT). Podoboo: waits 750 ms the first time then 750..2000 ms at random below the stage, jumps at 700 px/s (gravity 800, fall cap 400) and is flipped while falling. Both only update near the screen. The FAST timer is assumed for the fire balls' animation (not verified against the original).
- Pending: `leavePiranhas`/`destroyNearbyEnemies` when leaving a pipe (4I).

## 8. Implementation notes for 4D (in progress)
- **4D.1 (done): swimming Cheeps and Blooper (`core/swimmers.ts`).** Level.as ignores the Fast/Slow name of the map object and flips a coin: red `CheepFast` (100 px/s) or green `CheepSlow` (50 px/s), always heading left, "wave" (±1 tile, 20 px/s) or straight at random, with a random offset of -2..+2 tiles inside the water band. The Blooper sinks at 80 px/s, after 200 ms (233 with the timer rule) becomes "ready" and starts swimming towards Mario when he is higher (accelerates 700 px/s^2 for up to 50 px of rise, then friction). Stompable only outside `water` levels (+1000). Neither collides with terrain or enemies. Injectable dice: `rng` in `core/enemies.ts`.
- **Atlas:** `Bloopa`, `Lakitu`, `HammerBro` and `BulletBill` are exported under the class name (not `MovieClipInfo_*`): added to `EXTRA_CLIPS` in `tools/extract_atlas.py` (**regenerate `atlas.json`**).
- **4D.2 (done): flying Cheeps and their spawner (`core/spawners.ts`).** `EnemySpawner` (one invisible actor per area) with a `flyingCheepStart..End` zone; at most 2/3/4 live cheeps (easy/normal/hard); random wait of 600..1050 ms (the original adds `MAX_SPWN_DEL` instead of `MIN`) and it only spawns if Mario is still in the zone. Each cheep leaves from below the screen with vy -555 and gravity 375 (650 when dying), at a screen column outside the middle 240 px, speed 50..250 towards where Mario is heading (250 if he runs); it may only fly leftwards if Mario has not gone right for 2 s. Stompable (+200); removed once off screen after 250 ms.
- **4D.3 (done): Lakitu and Spiny (`core/lakitu.ts`, `LakituSpawner` in `core/spawners.ts`).** The spawner creates the first Lakitu as soon as Mario enters `lakituStart..End` and a new one after 40x397 ms (48 easy, 16 hard) when none is left. The Lakitu enters from the right (y = 3 tiles, or mid-screen with `lakituEndMiddle`), stays 2 tiles from the screen edges, accelerates 200 px/s^2 towards Mario (vxMax 200) and, if Mario holds a direction for 800 ms, gets ahead in it (vxMax grows with Mario's speed); 1.5 s normal + 250 ms hidden cycle, then it throws a Spiny if fewer than 2/4/6 exist; it leaves to the left (100 px/s, timers frozen) when Mario passes the zone end. Stompable (+800). The Spiny (a Goomba) leaves as a ball (vy -300), walks towards Mario once landed, cannot be stomped, and hops (350) instead of dying when the block under it is hit. `fx` (friction) is only applied by Sophia in the AS3: the Lakitu has no friction; acceleration/limits are ported as is.
- Checked with the user (2026-12-19). Known difference: see L7 in `PHASE4_LOG.md` (2-7 px bounce while pinned to the right edge).

## 6. Implementation notes for 4B (Koopa)
- **Files:** `core/koopas.ts` (`Koopa` class), `core/enemyFactory.ts` (`makeEnemy`; avoids an `enemies` <-> `koopas` import cycle), changes in `core/enemies.ts` (hooks `preMove`, `onWallHit`, `hitEnemy`, `onMarioContact`, `harmless`, `bodyHeight`, `live`). Tests `tests/koopas.ts`.
- **States:** `walk`, `fly` (winged), `shell` (still), `kicked` (spinning). 28x28 box (the head box `hit2` neither hurts nor can be stomped by Mario). Health 600 (900 winged); fire (1000) always kills and shows the flipped shell.
- **Stomp:** walking -> shell (+100 with streak); winged -> loses its wings, walks towards Mario if airborne, **`red = false`** (the sprite stays red but it no longer avoids ledges) and is worth 400 even once walking (values are not reset); stomping a moving shell stops it.
- **Resting shell:** `SHELL_TMR_1` 3800 ms -> legs appear (flicker on the VERY_SLOW timer) -> `SHELL_TMR_2` 900 ms (bonus window) -> `SHELL_TMR_3` 250 ms -> walks. Timers pause off screen (`LevObj.removedLsr` -> `stopTimers`); here they only run while active. Delays go through `timerPeriod` (see L3).
- **Kick:** on touch (any side, Mario is not hurt); 360 px/s on the ground, 190 in the air, away from Mario; 250 ms of no damage / no stomp afterwards; points 400 (no streak), 500 (stomp streak > 0 or legs out) or 1000 (last 250 ms). Bounces off walls with a `StarBurst`, breaks bricks (item blocks bounce) and kills every enemy it touches: 500, 800, 1000, 2000, 4000, 5000, 8000, then a life.
- **Red:** probes the ground 2 px ahead of its centre (`HitTester.checkNextTile`) and turns at ledges; green falls and, on landing, turns towards Mario.
- **Winged:** green jumps (vy -400 on every landing, ~61 px); "horizontal" swings +-85 px in x (1.5 rad/s) and sweeps +-16 px in y; red swings +-85 px in y. The two scripted ones ignore terrain (they hover in open air).
- **Bump from below:** it does not die: it is thrown up as a shell (vy -350, gravity 1500, vx +-65 away from the block).
- **Animation:** all of it (walk, wings, spin) uses the shared slow timer (real period 133 ms, see L3), with a per-object counter like the Goomba.
- **Pending:** palettes per theme and blue (4I), sounds, and terrain collisions for the scripted flyers.

## 9. Implementation notes for 4E (done and tested)
- **Hammer Bro (`core/hammerBro.ts`, AS3 `enemies/HammerBro.as`):** waves +-16 px at 30 px/s; jumps on a random 600-2000 ms timer (high 625 or low 200; high on the `rows*32-64` row, in castle/underground areas or when standing on anything but a brick; low on row 5) and passes through the ground while jumping (high: upwards; low: while falling, up to 2 tiles); throws a hammer every 300-1200 ms (arm up 250 ms before); faces Mario; after 27 s (or if named `...Chase`) walks towards him at 65 px/s. Health 800 (one fireball kills it), 1000 points. Body height 48 (the art; the clip's 98 px cell is mostly empty) to place the hammer (1.2 heights above the feet) and to flip it on death. New hook `Enemy.solidCell` to drop the ground from its collisions.
- **Hammer:** arc (vx 120, vy -200, gravity 500, falls at most 500), spins over 4 frames, hit box alternating flat (30x12) and upright (12x30), passes through everything, hurts Mario (it is a `Hazard`), removed off screen or below the stage.
- **Bullet Bill (`BulletBill`, `BulletBillSpawner`, `makeBillSpawner`):** flies left at 170 px/s ignoring terrain and enemies; armored (fireballs do not hurt it); stompable (200). The spawner (`bulletBillStart..End` zone, one per area) makes one at a time, 250 ms after none is alive, at the right edge, on Mario's row +-2 tiles (clamped to 3..rows-1).
- **Cannons (Bill Blaster, `Canon` in `core/hammerBro.ts`):** in the map they are `groundBillBlasterTop/Middle/Bottom` (the first pass searched for `Canon` and wrongly concluded there were none). One per `Top` tile; timer 1000-3500 ms; fires a Bullet Bill towards Mario (at most 2 alive from cannons) when Mario is more than 2 tiles away horizontally; the bullet comes out behind the blaster but in front of ordinary tiles (own `behindBlaster` depth) for 1 tile, and leaves a `CanonSmoke` (CanonSmokeMc, 4 frames).
- **Height when dying:** the Bullet Bill is lifted ~30 px (measured on the original video), not 48.
- **Blue Hammer Bro palette (underground/castle):** 4I. Tests: `tests/hammerbro.ts`.

## 10. Implementation notes for 4F.1 (Bowser, done, pending test in Brave)

Code in `core/bowser.ts` (AS3 sources: `Bowser.as`, `BowserFake.as`, `BowserFireBall.as`, `BowserFireBallSpark.as`, `Hammer.as`, `Level.as`).
- **Bowser:** walks left at 30 px/s inside [bridge start + 3 tiles, bridge end + 1 tile] (`setBridge`, computed from the `bowserBridge` tiles); if Mario gets to his right and he is on the ground he runs after him at 62 px/s facing right. Jumps (280) every 0.4 to 3 s. Body box 29x48; the head (`hit2`, 14..44 px in front, 34..61 px above the feet) hurts too (`Enemy.extraBoxes`). Not stompable. 5 Mario fire balls kill him (5000 points); he then shows the `die_N` frame (N = world).
- **Fire (types `Fireball` and `FireballHammer`):** every 1.5 to 3.5 s he stops 450 ms with his mouth open (`prepareFire` frame), breathes a fire ball (max 2 alive) that flies left at 160 px/s drifting 3 px per frame to one of three heights (0.5 / 1.5 / 2.5 tiles above the ground), and 300 ms later walks again (40% left, 60% right). The ball drops a spark every 2 frames of its cycle (`BowserSpark`, falls at 60 px/s). If Bowser is not on the screen the ball comes in from the right edge: the `bowserFireBallStart` zone triggers that when Mario passes it.
- **Hammers (types `Hammer` and `FireballHammer`):** one every 40 to 200 ms (max 6 alive); the 4E `Hammer` was generalized (`Hammer(thrower, hWidth, height, first)`) and uses the `bowser*` frames of `HammerMc`.
- **BowserFake (4-2):** same, but walks +-5 tiles around its spot and uses `BowserFakeMc`, `BowserFakeFireBallMc` and the `bowserFake*` hammers.
- **`poorBowserFighter`:** objects with that property (mushroom blocks near Bowser) are only for Simon and Ryu; `parseLevel` hides them for Mario (Level.as).
- **Approximations (see PHASE4_LOG L9):** Bowser's timers always run (not only while active); "on screen" = his sprite touches the 512 visible px; fake Bowser death frame; fall speed `sy=400`.
- Tests: `tests/bowser.ts`.


See L11 in PHASE4_LOG.md: arena camera (`core/camera.ts`), Bowser gravity and the grow-under-ceiling fix.
