# Phase 3: level objects

**Status: closed (2026-12-04), with deferred items (see the `[~]` checkboxes).** The open questions were answered by the user (section 6). Checks were done with the user's test batches in the browser (L1-L10 in `PHASE3_LOG.md`) instead of a video per subphase; the automatic Playwright clips did not show the action well and were discarded.

**Final order:** 3A -> 3B -> 3C -> 3D -> 3E -> **3G (checkpoints in the same area)** -> 3F (pipes/area change) -> 3I (backgrounds and per-area theme) -> 3H (platforms/springs); the `HW_AREA` part of 3G between different areas is completed after 3F.
 Source of the findings: AS3 in `src/com/smbc` and the 3 level XMLs (counts measured over `assets/documents/*.xml`).

## 1. Starting point (what already exists)
- Levels parsed and drawn with real graphics and palettes per skin/theme (Phase 2). Mario complete in physics and animation (grow, damage, death).
- Approximate tile collision: `isSolid` = any `ground*`, `brick` or `itemBlock`. **There are no level entities**: blocks, coins and the flag are only images.
- Mario always respawns at `playerStart`; there are no checkpoints, functional flag, pipes, items or platforms.

## 2. Findings from the original that constrain the design
**Object inventory (SMB, 33 levels; `LostLevels` and `Special` similar).** Most used: `groundNormal` 15323, `coin` 8391, `brick` 2934, `itemBlock` 340, `itemBlockInvisible` 174, `movingPlatform` 177, `flagPole` 216, `halfwayPoint` 35, `levelExit` 32, `pipeTransporter*` ~100 (Global Vert/Horz/End, `pipeBonus` 12), `teleporter*` ~76, `springRed` 12, `pullyRope*` ~130, `bowserBridge` 104 and `bowserAxe` 8 (bosses: Phase 4).

**Block contents (`ContainedItem`, SMB):** Coin 573, Mushroom 190, MultiCoin 66, PoisonMushroom 56, Clock 45, OneUpMushroom 41, HudsonBee 32, Atom 14, Star 10, Vine 7, Wing 1 (`LostLevels` adds Hammer; `Special` ExplodingRabbit). That is, **there are many more pickups than "mushroom/flower/star"**: the special types belong to the Crossover mod.

**Cell properties** used in the XMLs (count in SMB): `HideOnDifficulties` 27655 (already filtered), `ContainedItem` 1035, `shiftRight` 866, `width`/`type` 177 (platforms), `Invisible` 174, `number` 144, `charHorz` 95, `pTransDest` 72, `shiftUp` 64, `BadSwimmer` 28, `charVert` 22, `BowserType` 12. **`shiftRight`/`shiftUp` shift objects by half a tile**: today they are not applied; it affects how things are drawn and collide.

**Blocks (`ground/Brick.as`, `ItemBlock.as`).**
- Hit from below: `Brick.hitCharacter(side == "bottom")` only counts if the character was not on the ground and their `brickState` allows it (`MarioBase`: **small = BRICK_BOUNCER, big = BRICK_BREAKER**). Hit blocks are queued (`level.gBounceArr`) and **the one closest to the character's center is chosen** (`yPenAmt` = horizontal distance), so that a jump under two blocks only hits one.
- Constants: `GRAVITY = 1000`, `BOUNCE_PWR = 150`. Brick with multiple coins: `COIN_BRICK_MAX_COINS = 15`, timer of 6000 ms.
- Brick/block items: `MultiCoin`, `Mushroom`, `PoisonMushroom`, `OneUpMushroom`, `Star`, `Coin`, `Vine` (with pipe destination), `ExplodingRabbit`, `Hammer`, `Wing`, `Clock`, `Atom`, `HudsonBee`. Invisible blocks (`itemBlockInvisible`, property `Invisible`).
- Objects on top of a bouncing brick receive the hit (`BOUNCE_HIT_DCT`, `standingOnGround`).

**Checkpoints (`level/Level.as`, `data/LevelData.as`).**
- Level attributes: `HW_AREA` (area where the halfway point is) and `LOCKED_CP` (11 of 33 SMB levels = `True`).
- `halfwayPoint` object (35): on crossing its x, `STAT_MNGR.passHalfwayPoint()` is called (`passedHw = true`).
- `shouldStartAtCheckPoint = passedHw && (!lockedCheckpoint || Cheats.extraCheckpoints || difficulty HARD || difficulty EASY)`. On restart: `reloadLevel` loads the `HW_AREA` area; `startAtHalfwayPoint` places the player at the point, shifts the camera and **destroys nearby enemies** (`HW_ENEMY_REMOVAL_DIST`).
- This explains why **respawn today is always at the start** (see `PHASE2_LOG.md` P14): what is implemented is only `playerStart`.
- Separately there are the **teleporters** (`teleporterCheckPoint/Start/End/StartOne`, ~76): a mechanism for maze/loop levels (grouped by number and sorted in `setUpTeleporters`); they are not the mid-level checkpoints.

**Flag (`pickups/FlagPole.as`).** Score by contact height: 10 %/20 %/40 %/65 %/90 % of the pole; the flag descends at `FLAG_DROP_SPEED = 220`; the score marker rises with it. The flag is placed at `nx - TILE` (already ported).

**Pipes (`pickups/PipeTransporter.as`).** Types `global` (area destination in `pTransDest`, `0` = same area), `globalEnd`, `local` (pair by `number`), `pitTransferEnd`; vertical or horizontal axis. The destination is resolved by pairs (`globPipeExInt` <-> `pipeInt`). The area change needs to **load another `Area` of the same level with its own theme/background/camera**.

## 3. Subphase proposal
Suggested order (each one leaves the game playable and with tests; dependencies are indicated).

### 3A. Level entity model (base)
- [x] 3A.1 Cell -> entity (`web/src/core/levelEntities.ts`: `LevelEntity` with type, position in px, 32x32 box, `solid`, `invisible`). `World` (`core/world.ts`) keeps an index of solid tiles and Mario queries `world.solidAt`. `isSolid(cell)` remains only as a reference in tests.
- [x] 3A.2 `Level.hwArea`/`lockedCp` exposed; entities carry `contained` (ContainedItem), `number`, `pTransDest`, `invisible`; `shiftRight`/`shiftUp` (half tile, non-solid objects only, as in `Level.as`) are applied to the entity's position, to `playerStart` and to coin drawing. `[~]` `width`/`type` of platforms are read into `props` but interpreted in 3H.
- [~] 3A.3 Collision keeps the Phase 1 rule (`ground*`, `brick`, `itemBlock` solid; `itemBlockInvisible` not). `tests/entities.ts` checks that `World.solidAt` matches the old rule on the 123075 cells of all SMB levels. Type-specific rules (pipes, platforms, hit from below) arrive with 3B/3F/3H.
- [x] 3A.4 `World.add/remove/update/setEntitySolid`: dynamic list with an `update(dt)` hook per fixed step (called from `PlayScene`) and purge of removed ones. `[~]` the "on screen / off screen" criterion is added when there are entities that need it (enemies, Phase 4).
**Criterion:** 1-1 plays the same as today but on top of entities; `npm test` green. **Met (2026-12-01):** `npm test` and `tsc` green, screenshot with no console errors. Pending: verification video for the user.

### 3B. Blocks and bricks
- [x] 3B.1 (logic) Hit from below: `Mario.headHits` records the tiles hit with the head and `processHeadHits` (`core/blocks.ts`) chooses the block closest to Mario's center; bounce with `GRAVITY 1000`/`BOUNCE_PWR 150` (in 1/60 s steps the peak is ~12.5 px); spent block. Deviation: `!lastOnGround` is not required (the block is hit whenever Mario rises against it). `core/game.ts` (`Game`) groups world, Mario and state and freezes the world during grow/shrink.
- [x] 3B.2 (logic) Empty brick: big breaks it (4 `BrickPiece`, +50 points, stops being solid), small bounces it. `[~]` the pieces' graphic is not in the atlas (`BrickPiece` clip not extracted); a quarter of the brick sprite will be used.
- [x] 3B.3 (logic) `FlyingCoin` (+1 coin and +200 on hit; explosion and `ScorePop` 200), `MultiCoin` (15 coins or 6 s: the hit after the deadline is the last), `itemBlock` with no item or with `MultiCoin` = one coin, invisible blocks (only react from below; solid afterwards). The other items come out when the bounce finishes via `World.itemSpawner` (3D).
- [x] 3B.4 Animations and sprites of the hit block (`hitMoving`/`hitResting`/`hitRestingInvisible`; the brick does not have the latter frame).
**Criterion:** the blocks of 1-1 behave as in the original (verified with simulation tests and screenshot).

### 3C. Coins, score and game state
- [x] 3C.1 `core/gameState.ts` (equivalent of `StatManager`): coins (+200 points, 100 coins = life), points (cap 9999999), lives (3 at the start, cap 99). The level's coins (`coin` on the map) are collected in 3C.4 (below).
- [x] 3C.4 Loose map coins: contact with Mario (`World.collectCoins`), +1 coin and +200; the coin disappears from the drawing.
- [x] 3C.2 Floating points (`ScorePop`, digits of `FontCharScoreMc`) and **simple HUD** (coins, points, time, lives) with a **switch to toggle between the simple HUD and the debug HUD** (the final HUD is Phase 6). Player texts via `web/src/i18n/`. Done: HUD in monospaced text (the bitmap font `FontCharHudMc` has its 45 frames unlabeled; it will be mapped in Phase 6) and the **U** key toggles the debug block (`?debug`); the simple HUD is always visible.
- [x] 3C.3 Level clock (`TIME` from the XML; 1 unit = 397 ms, `StatManager.TIME_LEFT_INT`; easy +100) and death by time (message `TIME UP`). Death costs a life and **rebuilds the level** (blocks and coins return, points and coins are kept; no lives = `GAME OVER` and a new state). `core/game.ts`: `Game.step/onMarioDied/restart`.

### 3D. Mario pickups
- [x] 3D.1 `core/pickups.ts`: mushroom (grows, +1000), 1UP (+1 life, "1UP" pop-up with `OneUpMc`) and fire flower (+1000; activates `Mario.fire`, which is lost on taking a hit; if Mario is small he grows and gets fire). `ContainedItem=Mushroom` gives a mushroom to small Mario and a flower to big Mario (`generateNextUpgrade`). Fire projectiles belong to Phase 4.
- [x] 3D.2 They come out of the block at 40 px/s behind the ground; the mushroom walks at 120 px/s, reverses on walls, falls (gravity 5000, max vy 340) and jumps (vy -350) if the block where it is gets hit (`World.hitObjectsAbove`). The flower does not move. Assumed 26x28 collision box (not extracted from the original).
- [ ] 3D.3 **Decided:** star, poison mushroom, clock, hammer, atom, Hudson bee, wing and Exploding Rabbit move to **Phase 4** (along with enemies and projectiles). In Phase 3 only mushroom, 1UP and fire flower.
- [x] 3D.4 Fire Mario palette: Mario's sheet is recolored with column 3 of `BmdInfo_mario_palette.png` (*character* palette sheet: 1 type per column, row = skin; input = column 0, output = the state's column; item `IND_CI_Mario`=1 over 3 rectangles of the sheet). `recolorMario` in `graphics/recolor.ts`, `PaletteSheet.inOutCharacter`, `PlayScene.applyMarioPalette`.
- [x] 3D.5 Fireballs (`MarioFireBall.as`): with the flower, the run/attack button throws one (max 2, not crouching); speed 475 px/s, gravity 1350, bounce 270, explodes against walls/ceilings (blowUp frames). Still no damage to enemies (Phase 4).

### 3E. Flag, exit and end of level
- [x] 3E.1 `core/flag.ts` (`FlagPole`): contact with the pole box (12 px wide, 9.3 tiles tall above the base block), points by height (100/400/800/2000/5000), the flag descends at 220 px/s to 1.25 tiles above the base, the points text rises mirrored and Mario slides (`Mario.phase = 'flagSlide'`, frame `climbStart`). Clock stopped. After 300 ms Mario lets go and walks to the right on his own.
- [x] 3E.2 State machine `Game.stage` (`play -> flag -> walk -> timeScore -> castle -> complete`): Mario enters through `levelExit` and disappears; the remaining time is converted to points (50 per unit, 1 unit per 33 ms frame); the castle flag rises (90 px/s) and after 2 s the level ends. The scene shows `COURSE CLEAR` and moves to the next level in the list keeping points, coins, lives and power. `?debug&level=2-1` selects the level. If Mario does not reach the door in 20 s, it completes anyway.
- [~] 3E.3 Fireworks: **deferred** (decorative; they require their sprites and `FireworkLocations`).
- [x] 3E.4 Preliminary castle level end (no Bowser): axe -> Mario walks by himself -> Toad/Peach -> message -> next level (`Game.stage` `axe/exit/thanks`, L13). Bowser and the bridge collapse are Phase 4.

### 3F. Pipes and area change (after 3G)
- [x] 3F.1 Global pipes (`pipeTransporterGlobalVert/Horz`): an 18 px zone (vertical, Mario centered) or 32 px (horizontal) over the cell; down on the pipe / right at the mouth starts them; Mario sinks at 50 px/s behind the ground (depth 1.9), the clock stops and 0.5 s later the area changes. `pTransDest` = area letter (`0` = the same) or a level (`2-1`, warp: the scene loads it with the state). `number` > 0 links with the `...GlobalVertEnd` of the same number (Mario comes out going up); without `number` he appears at the destination's `playerStart`. Transfer pits (`pitTransferStart/End`): falling below the area leads to the `pitTransferEnd`. *Local* pipes are not used in SMB (not implemented). Tested in `tests/pipes.ts` and in the browser (1-1: pipe -> coin room).
- [x] 3F.2 `Area` change within the level: `Game` keeps a `World` per visited area (broken bricks, coins, etc. are kept when returning, like `areaStatsArr`), `Game.changeArea`, `onAreaChange` (the scene rebuilds view and camera). After dying everything is rebuilt from `MAIN_AREA` (or `HW_AREA` if the halfway point counts). The per-area theme/background is still pending (3I: today the bonus room keeps the main area's sky).
- [~] 3F.3 Vines (`Vine`) to bonus areas: **deferred to Phase 4** (they need Mario's climbing state `ST_VINE` with its sprites, the `Vine` growth and the area change on reaching the top; only 7 SMB blocks use them).

### 3G. Checkpoints and respawn (before 3F; first in the same area)
- [x] 3G.1 `halfwayPoint` (object's x, y = base of its cell), `Game.passedHw` (activated on crossing x; survives deaths; game over clears it), rule `shouldStartAtCheckpoint = passedHw && (!LOCKED_CP || cheat || easy || hard)`, respawn at the halfway point with the camera centered there (`Game.spawnPoint`). Pending for Phase 4: `destroyNearbyEnemies` (6 cells) once enemies exist; and `HW_AREA` different from the main one arrives with 3F (area change). Tested in `tests/checkpoint.ts`.
- [x] 3G.2 **Minimal difficulty selector**: key `D` cycles easy/normal/hard, saved in `smbc.settings` and reloads the level (difficulty decides the `HideOnDifficulties` objects, +100 time on easy and the locked checkpoint). The `Difficulty` type was unified in `levelParser.ts`. The real menu arrives in Phase 6.
- [x] 3G.3 `teleporter*` (`core/teleporters.ts`, `Teleporter.as`/`Level.setUpTeleporters`): `start`/`checkPoint`/`end` columns merged by type+number+column; `start` teleports Mario `end.x - start.x` horizontally if he has already touched all its `checkPoint`s (any in `startOne`; with no checkpoints always active) and resets the checkpoints; the camera jumps to Mario (`Game.onTeleport`). Tested in `tests/teleporters.ts` (4-4).
- [x] 3G.4 Review of P14: respawn uses halfway point / `playerStart` / area (`Game.spawnPoint`), with tests in `tests/checkpoint.ts` and the manual tests of batches L1-L10 without the symptom repeating; the debug HUD is kept in case it returns.

### 3I. `bg_*`/`fg_*` backgrounds and per-area theme (own subphase, after 3F)
- [x] 3I.1 Per-area theme when changing `Area`: `PlayScene.syncArea` recomputes the group with `themeFor(skin, level+area, type)` and recolors (1-1 area b = underground, black sky). Verified in the browser.
- [~] 3I.2 `bg_*`/`fg_*` backgrounds: the NES skin (0) only uses flat color fills (already covered by the theme's sky, `applySky`); the parallax backgrounds (`BackgroundInfo.addBg`, speeds 0 / .25 / .525 / .8 / 1) belong to the other skins and are **deferred to Phase 7** (skins/characters) together with 2C.4.
- [x] 3I.3 Backgrounds without parallax (L19): screen-fixed (`NO_SCROLL`) and level-scrolling (`REG_SCROLL`) layers, `bg_*` and `fg_*`, for every skin (`tools/extract_backgrounds.py`, `graphics/backgrounds.ts`, `BackgroundView`). Only parallax and animated layers remain in 3I.2.
- [ ] 3I.4 Game Boy recolor of backgrounds and sprites (the original uses its own palette in GB mode, `GraphicsManager`): deferred to **Phase 7** (3I.2 moves to Phase 10) (skins). Not implemented.

### 3H. Platforms and springs
- [x] 3H.1 `movingPlatform` (`type`, `width`), pulleys (`pullyRope*`), springs (`springRed`/`springGreen`). See L10 (pulley rope approximated; spring sides do not block).
- [~] 3H.2 Cannons/Bill Blaster: the ground is already drawn; projectiles/spawners are left for Phase 4.

## 4. Out of scope for Phase 3
Enemies, bosses (`bowserBridge`, `bowserAxe`), projectiles and fireballs (Phase 4); audio (Phase 5); menus, character select and final HUD (Phase 6); other characters (Phase 7).

## 5. Dependencies and risks
- 3A is a prerequisite for everything. 3B -> 3D (items come out of blocks). 3F depends on 3A and unblocks 2C.3/2C.4. 3G (in the same area) depends only on 3C (game state); `HW_AREA` in another area needs 3F. 3I depends on 3F.
- Risk: a lot of the logic in `Level.as` (3879 lines) is intertwined; it will be ported by systems with tests for each one and the AS3 source will be documented.
- Risk: without enemies, some levels cannot be checked end to end; `?debug&col=N` and test levels will be used.
- Risk: the mix of skins and palettes (star/fire effects) requires the deferred character palette part.

## 6. Questions and answers (user, 2026-12-01)
Answers: 1 Yes (mushroom/1UP/flower in 3, the rest in 4). 2 Yes (3G before 3F). 3 Switch simple HUD <-> debug. 4 Own subphase (3I). 5 Minimal selector. 6 Yes (short video per subphase). 7 See `I18N.md` (decided).

Original text of the questions:
1. **Pickup scope:** mushroom, 1UP and fire flower in Phase 3 and everything else (star, poison, clock, hammer, atom, bee, wing, rabbit) in Phase 4? Or do you prefer others?
2. **Order:** checkpoints (3G) before pipes/areas (3F)? The odd respawns you saw suggest prioritizing game state and checkpoints; but `HW_AREA` needs the area change.
3. **HUD and game state:** only debug in Phase 3 and the real HUD in Phase 6, or a simple HUD (coins, points, time, lives) already in 3?
4. **`bg_*` backgrounds and per-area theme:** in 3F (proposed) or as its own subphase beforehand?
5. **Difficulty:** minimal selector (debug) in 3 or wait for the menus?
6. **Testing:** is a short video per subphase useful to you, or do you prefer to test first yourself?
7. **Language / translations:** see [`I18N.md`](../../architecture/I18N.md) (proposal of which phase to do it in).


## User tests (2026-12-03) and corrections
Result of the first batch of tests in Brave. Detail of causes in `PHASE3_LOG.md`.
- Scene restart broken (D, end of level): fixed (L1).
- Brick pieces: now use the real `BrickPiece` clip (L2).
- Pipes: walking animation in the horizontal ones (L3); the speed (50 px/s) matches the AS3, pending confirmation with the user.
- Level exit and time conversion (L4); game over with screen and restart (L5); fire flower (L6).
- Second batch (09:39): poses, mushroom platforms, castle flag, transition to fire, throw pose (L7).
- Third batch (22:16): tiles of 1-4, fire transitions, castle flag in revisited areas, stop at the exit (L8).
- Fourth batch (22:55): palette blinking in big->fire, flag behind the castle, skid in the air and crouch jump (L9).
