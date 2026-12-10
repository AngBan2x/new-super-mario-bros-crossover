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
- [ ] **4B. Green and red Koopa** (shell, kick, point chain, winged versions, the red one does not walk off ledges).
- [ ] **4C. Piranha, Beetle, fire bars and podoboo.**
- [ ] **4D. Aquatic and flying:** Cheep (slow, fast, flying with its spawner), Blooper, Lakitu + Spiney.
- [ ] **4E. Hammer Bro, cannons and Bill Blaster/Bullet Bill** (3H.2).
- [ ] **4F. Bowser, his fireballs, bridge and axe** (3E.4).
- [ ] **4G. Remaining pickups** (3D.3): star (first), poison mushroom, clock, hammer, atom, Hudson bee, wing, Exploding Rabbit.
- [ ] **4H. Vines** (3F.3): `Vine`, Mario's `ST_VINE` state with its sprites and area change.
- [ ] **4I. Enemy palettes per theme/skin** (if not solved earlier with each enemy) and clearing nearby enemies when respawning at the halfway point (`HW_ENEMY_REMOVAL_DIST`).

## 4. Open questions / assumptions
- While Mario dies, enemies freeze (as in SMB); not verified in the AS3.
- Underwater stomp: depends on Mario's water physics (not ported yet); the `canStomp` hook stays `true`.
- Enemy palettes per theme (brown/blue/gray Goomba): 4I.

## 5. 4A implementation notes
- Code: `core/enemies.ts` (`Enemy`, `Goomba`, `stepContacts`), `StarBurst` and `Fireball.hitEnemy` in `core/actors.ts`, `Mario.bounce`, `World.viewLeft/playerX`, `Game.stepContacts` call, enemy view in `graphics/actorsView.ts`. Tests: `tests/enemies.ts`.
- Approximation: a dead enemy is flipped about the middle of its hit box so it stays in place (the original shifts by `height`, not verified visually).
- Walk animation: 2 frames, per-enemy counter on the ANIM_SLOW timer (100 ms), on screen only (see L1).
- Enemies near the halfway spawn (6 tiles) are removed on respawn there; the same removal after leaving a pipe (`leavePiranhas`) is pending for 4C.
