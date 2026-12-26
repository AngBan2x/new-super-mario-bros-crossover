# Phase 4: problem log

Format: symptom, diagnosis, cause, fix, verification, files. Numbered L1, L2, ...

## L1. Goomba animation cycle and fireballs vanishing early (2026-12-10)
- **Symptom (Brave test):** the Goomba's walk cycle did not look like the original; fireballs disappeared before the screen edge.
- **Goomba, cause:** a global clock was used (all Goombas in phase). In the original (`Level.renderLsr`, `MCAnimator.animate`, `Goomba.checkFrame`) every object keeps **its own** frame counter: on each tick of the `ANIM_SLOW` timer (100 ms) it advances one frame (`walkStart` -> `walkEnd` -> `die`, which `checkFrame` sends back to `walkStart` in the same tick), and only while it is on screen (`AO_STG_DCT`) and the game is not frozen. So each Goomba starts at `walkStart` when it appears on screen, they are not in phase with each other, and they stop when they leave it.
- **Fireballs, cause:** they were removed after travelling 540 px from where they were shot (a Phase 3D approximation). The original (`Projectile.checkDosSides`, `destroyOffScreen`) destroys them when **all** of their clip (68x48) is outside the stage.
- **Fix:** `Enemy.tickAnim` with its own counter on `World.time` (new; only advances while the world is not frozen); `Fireball` uses the camera edge (`World.viewLeft`) and half the clip width; without a camera (tests) it keeps the 540 px limit.
- **Verification:** `tests/enemies.ts` (cases 10 and 11).
- **Files:** `core/enemies.ts`, `core/actors.ts`, `core/world.ts`, `graphics/actorsView.ts`.

## L2. Goomba position when it dies flipped (2026-12-10)
- **Symptom (video `goomba_dsede_abajo.mp4`):** the Goomba hit from below flipped in place; it did not behave like the original.
- **Check:** measuring the video, the walk cycle does match (frame change every ~6 frames at 60 fps = 100 ms).
- **Cause:** `Enemy.die` does `scaleY = -1; ny -= height; y = ny`. With `scaleY = -1` the sprite is mirrored about its origin (the feet) and then lifted by its height (`height` = 48 px bitmap), so the flipped body ends up ~16 px **higher** than where it stood. I had approximated it by mirroring about the hit box centre (in place).
- **Fix:** `Enemy.die` subtracts `BODY_HEIGHT` (48) from `y` and the view mirrors the sprite about the origin (`y - offY - h`). Score pop and `StarBurst` positions are computed before the shift, as in the original.
- **Verification:** `tests/enemies.ts` case 9 (the dead Goomba jumps up 48 px at once).
- **Files:** `core/enemies.ts`, `graphics/actorsView.ts`.

## L3. Real period of 100 ms timers: 133 ms, not 100 (2026-12-11)
- **Symptom (videos `goombas_en_1-1.mp4` vs `goombas_en_1-1_original.mp4`, same canvas 768 px = x1.5 scale):** "Goombas walk too fast, move too slow".
- **Measurement:** frame-by-frame tracking of the first Goomba. Horizontal speed: original ~67 px/s, port ~64 px/s (expected 65: `ENEMY_WALK_SPEED_NORMAL`; 90 only with the `EnemySpeed.Fast` setting, default Normal) -> **same**. Walk frame change: original every **8** frames @60 fps (133 ms), port every 6 (100 ms) -> **the port animated 33% faster**. (L1/L2 said it matched: it was compared with the expected value, not the original.)
- **Cause:** `DEL_SLOW = 100 ms` is exactly 3 frames at 30 fps. `CustomTimer` re-arms the Timer when it dispatches (always slightly after the frame boundary), so a delay that is an exact multiple of 2+ frames misses that boundary and waits one more: 4 frames. A 1-frame delay (`DEL_FAST`) still fires every frame (the original `StarBurst` lasts ~200 ms, which confirms it). `ceil(100/33.33) = 3` was the wrong formula for that case.
- **Fix:** `timerPeriod` adds one frame when the delay is an exact multiple of >= 2 frames (only affects `DEL.SLOW`: Goomba, 1UP/life mushroom). `timerPeriodIdeal` keeps the old formula and Mario's `walkFrameTime` still uses it (not re-measured; Mario's walk cycle has not been questioned).
- **Bump-from-below death:** the code (`Enemy.die`: vx +-100 away from the player, vy -200, `ny -= height`, gravity 1400, no collisions) already matches the original; nothing changed. Pending the user's visual confirmation.
- **Check:** `tests/timing.ts` (SLOW = 4 frames) and `tests/enemies.ts` case 10 (frame change every ~8 steps at 60 Hz).
- **Files:** `core/animTiming.ts`, `graphics/marioSprite.ts`.

## L4. Flickering podoboo, too-fast fire bar balls, piranha on pipe exit (2026-12-19)
- **Symptoms (user videos):** podoboos flicker through the whole jump; fire bar balls animate wrongly and too fast; leaving a pipe that has a piranha, the plant rises and hurts Mario.
- **Causes:** (1) `LavaFireBall.checkFrame` returns to `start` after `end`, so the 4th frame is never shown; I cycled 4. (2) Same for `FireBarChild` (`end` repeats frame 3 and resets: 4-frame cycle) and I used the FAST timer; now SLOW (not verified against the original, tune if still off). (3) On an area change the new world had `playerX/Y = 0` until the next step, so the plant saw Mario far away and rose; the player position is now set after `stepTransfer`.
- **Files:** `graphics/actorsView.ts`, `core/game.ts`, `tests/hazards.ts` (case 9).

## L5. Faint artefacts around the fire bar balls (2026-12-19)
- **Symptom (`barra_port.mp4`, zoomed):** scattered red speckles around each ball while the bar turns.
- **Cause:** each ball was a raw sheet frame rotated; at some angles the frame edges sample the neighbouring sheet cells.
- **Discarded attempt:** not rotating the balls (removes the artefacts but is not 1:1: in SMBC the sprites rotate with the bar).
- **Fix:** each frame is copied into its own canvas with an 8 px transparent margin and rotated around the clip origin. Checked with screenshots at several angles. File: `graphics/actorsView.ts`.

## L6. Swimming Cheeps "in the sky" in 2-3 (2026-12-19)
- **Symptom:** at the start of 2-3 red or green cheeps (random) appeared in mid-air before reaching the flying-Cheep zone.
- **Cause:** `makeEnemy` detected Cheeps with `name.includes('Cheep')`, which also matches the `flyingCheepStart/End` markers; each marker created a swimming Cheep (with the red/green coin flip).
- **Fix:** only names starting with `enemyCheep` / `enemyBlooper`. Test in `tests/swimmers.ts` (case 7).

## L7. Lakitu: bounce while pinned to the right edge (2026-12-19) - known difference
- **Symptom (videos `4-1_port.mp4` vs `4-1_smbc.mp4`):** with Mario running right, the original Lakitu bounces slightly; the port's stays fixed.
- **Measurement (60 fps, centroid of the green face outline):** swing (60-390 px, half period ~2.4 s), height (y~98, 132 when throwing) and the pin at x~449 match. While pinned: original oscillates 449-457 px (2-7 px jumps lasting 1-3 frames, +-1 px vertical); port 448.7 +-0.5.
- **Analysis:** `Lakitu.as` logic (edge clamp, `vxMax = player.vx + 100`, acceleration) matches `lakitu.ts`; `fx` is only used by Sophia. A simulation with Mario alternating walk/run only gives a fixed offset. Hypothesis (unverified): the original runs at 30 fps with irregular Mario speeds; the port runs at 60 Hz with a camera perfectly tied to Mario.
- **Decision (user):** left as a known difference; 4D closed. No code changes.

## L8. 4E: forgotten cannons, hammer arc and stomp hop (2026-12-20)
- **Cannons:** the map was thought to have none because the name `Canon` was searched; they are `groundBillBlasterTop/Middle/Bottom`. Ported (`Canon`, `CanonSmoke`).
- **Hammer arc:** it started 1.2 x 98 px above the feet; the Hammer Bro's real `height` is its art (48 px; the 98 px crop is mostly empty), so it starts ~58 px up. Lakitu also used 98 (now 48).
- **Stomping a Bullet Bill:** in the original the flipped body is lifted ~30 px, not 48 (measured frame by frame on the video; the black sprite is 28 px tall). Now `bodyHeight() = 30`.
- **Lesson:** a clip's `height` is not always the atlas crop height; check it against the original video.
- **Blaster top graphic:** the `groundBillBlasterTop` tile is not in `SimpleGroundMc` (only Middle and Bottom); it is a `Canon` object using the `CanonMc` clip. `levelView` now draws it with that clip (the top part was not drawn before).
- **Cannon bullet in front of the tiles:** the AS3 sets `behindGround` on cannon bullets, but the original draws them in front of ordinary tiles and only behind the blaster (user). `behindBlaster` depth (3.5) between blocks (3) and blaster tiles (3.6); depth is updated after 1 tile of travel.

## L9. 4F.1 Bowser: approximations (2026-12-20)
- Bowser's timers (fire, jump, hammer) always run while he lives, not only when he is near the camera: the off-screen fire (`bowserFireBallStart` zone) needs them to run with Bowser far away. Physics and movement only run while he is active.
- The AS3 `onScreen` is approximated by "his sprite (64 px) touches the 512 visible px".
- `BowserFakeMc` has no `die_N` frames but `die`; the AS3 asks for `die_4`. Frame 15 (the revealed body) is shown. **Not verified against the original.**
- Bowser's `sy = 400` was read as maximum fall speed.
- `poorBowserFighter` objects are hidden for Mario in `parseLevel` (before, extra mushroom blocks showed up in 4-4, 6-4, 7-4 and 8-4).
- Arena camera, boss music, bridge/axe: 4F.2.

## L10. Enemy palettes per theme (2026-12-20)
- **Symptom:** the Blooper was dark pink in every level; in the original it is white in water. Cause: the enemy sheet was never recolored (only theme and map).
- **Fix:** `tools/extract_themes.py` extracts `ENEMY_INFO_ARR` (+ ids from `EnemyInfo.as`) to `web/src/data/enemyItems.json`; `recolorEnemySheet` (graphics/recolor.ts) applies the `THEME_TYPE.ENEMY` palette row of the level's theme/set; `PlayScene.applyEnemyPalette` does it on every group change. This brings forward the main part of 4I (blue/gray Goomba/Koopa/Hammer Bro per theme); still to review enemy by enemy, plus the clean-up when leaving pipes.

## L11. 4F.1 test feedback: jump, camera, growing under a ceiling (2026-12-20)
- **Bowser jumps too low:** `Bowser.as` does not set `gravity`, so it uses the `AnimatedObject` default (500), not 1400 like the Goomba. With `jumpPwr` 280 the hop is ~78 px. Fixed; `vyMax = 400` is removed (the AS3 `sy = 400` is an unused field, correcting the reading in L9).
- **Arena camera (`core/camera.ts`, `BossCamera`):** `Level.scrollScreen` logic ported. With Bowser on screen the camera advances by itself at 150 px/s while Mario is right of x=51.2 (Mario can move between 51.2 and 504), up to `axe.x + 16 + 8 - 512`. After the axe (`keepPlayerOnRight`) Mario is kept near the right edge (`512 - width/2 - 8`). Without Bowser or axe the usual camera stays (centred, forward only). Pending: camera moving back when Bowser leaves and the 150 px/s exit scroll.
- **Mario stuck when growing under a ceiling:** the original shifts Mario 3 px/frame against his facing until free; in the port he ended up crushed against the camera's left wall. Own fix: if he grows in mid-air with his head inside the ceiling, he first drops (up to 32 px) when there is room below; otherwise the original shift applies.
- **Unresolved (waiting for more evidence):** hammer rate and fire ball animation (the videos do not allow reliable measurement), and the vertical offset of dying enemies: comparing atlas cells (48/98 px) with `bodyHeight` matches for Goomba/Koopa; a video showing a specific death is needed.

## L12. Bridge, chain, axe with Bowser and fixed camera on his death (2026-12-21)
- **Camera fixed when Bowser dies:** `Level.screenMaxRightScroll` limits the camera to `axe.x + 16 + 8 - 512` while the axe exists, also with no Bowser on screen. The port only applied the limit inside the arena; now it applies whenever there is an axe (`PlayScene`).
- **Axe sequence with a live Bowser** (`Game`, stage `bridge`): Mario freezes (`freezePlayer`), the chain (`bridgeChain`) disappears, bridge pieces break from the axe side to the left, one per timer tick (75 ms; the port rounds it to 30 fps frames = 100 ms) with the `BowserBridgeMc` 1..9 animation at 50 ms per frame; the axe shows its `hitStart` frame. Bowser (`breakBridgeStart/Inc/End`) hovers alternating frames 11/12 (no AI, untouchable) and falls once the last piece is gone; then Mario takes the axe (the usual `axe` stage).
- **Camera after the axe:** Mario is kept near the right edge; at the exit `rightScrollPos` drops at 150 px/s to 256 and only then does the thank-you text appear (`exitCameraDone`).
- **Boss music:** moved to the sounds phase (user decision, 2026-12-21); not part of 4F.
- **Enemy death (1-2 video):** the flipped Goomba matches the original formula (`ny -= height`, 48 px cell); no measurable error found, left open until another concrete case.
- Tests: `tests/bridge.ts`, `tests/camera.ts`.

## L13. Camera fixes after the L12 test (2026-12-21)
- **Axe cut off when Bowser enters:** `screenMaxRightScroll` uses `bowserAxe.x + width/2 + 8 - 512` where `x` is the axe's centre; the port used the cell's left edge (16 px short). Fixed: `axe.x + 16 + 16 + 8 - 512`.
- **General camera (`core/camera.ts`):** `BossCamera` now ports all of `Level.scrollScreen`. With the invisible wall ON (`screenScrollsLeft` false) the camera only advances and Mario pushes it at x=240 (`DEFAULT_RIGHT_SCROLL_POS_NO_LEFT_SCROLL`, was 256) and the arena has no automatic scroll; with the wall OFF the camera centres Mario at 256 in both directions (clamped to [0, end]) and the arena advances by itself at 150 px/s. When Bowser leaves, the camera re-centres Mario smoothly (`playerUncentered`). The axe limit always applies. While falling, Bowser still counts as present.
- **Bridge:** one piece every 75 ms exactly (no 30 fps rounding), as the user asked.
- **Pending:** camera speed at the end (the user asks it to match Mario's; the original uses 150 px/s for the exit slide and Mario walks at 175 px/s): not measured yet.

## L14. Camera jolt when Mario brakes at the exit (2026-12-21)
- Cause: the port enabled the exit slide (`rightScrollPos -= 150*dt`) as soon as the `exit` stage began, even while Mario was still decelerating; the camera added its speed to Mario's and jolted for a moment. The original only slides with `player.touchedExit && player.vx == 0` and, while Mario still moves, the camera just follows him at his speed. Fixed in `PlayScene` (`atExit` requires `vx === 0`): the motion is continuous (Mario's speed, then 150 px/s).

## L15. Continuous exit camera and smooth return after Bowser (2026-12-21)
- **Exit:** user decision (takes precedence over the original, which slides at 150 px/s only after Mario stops): the camera keeps the speed it had while following Mario (his walking speed) until he is centred, whether or not Mario brakes. `BossCamera` remembers `walkSpeed` and, in the exit stage, advances at that constant speed; `exitDone` when he is centred (or at the map limit). Test in `tests/camera.ts`.
- **Abrupt return without Bowser:** `PlayScene` called `bossCam.reset()` every frame outside the axe sequence, wiping the `playerUncentered`/`leftScrollPos` state that gives the smooth return (150 px/s). The reset now only happens on create/restart/teleport.

## L16. Abrupt camera after the axe with the wall on (2026-12-21)
- With the wall (`screenScrollsLeft` false) `scrollScreen` forces `rightScrollPos = 240` also after the axe, so the camera jumped at once (Mario was around x=450 on screen). User decision: after the axe the same right-edge following as without the wall is used; 240 only applies outside that sequence. The final target of the exit camera with the wall is still Mario at x=240. Test in `tests/camera.ts`.

## L17. 4G.1 Star and star power (2026-12-21)
- **`star` pickup** (`core/pickups.ts`, `Star.as`): leaves the block like the others, walks at 120 px/s, bounces with vy -500 every time it lands, gravity 1400 with no fall cap, turns at walls and stops at ceilings; 28x31 box (`StarMc`). 4-frame animation at FAST pace (the fifth loops back to the first). It does not hop when the block below is hit. Gives 1000 points.
- **Star power on Mario** (`Character.activateStarPwr`): 9.5 s of fast palette flashing, 1.2 s of slow flashing and 1.3 s more until it ends (12 s in total); while it lasts `hit()` does no damage (enemies, projectiles, fire bars), touching an enemy kills it with `scoreStar` and a `StarBurst` from any side, and dying ends it. The flash uses palette row 3 of the character sheet (`MARIO_STAR_ITEM`); checked in a screenshot.
- **Pending in 4G:** star sound/music (sounds phase), the upgrade icon in the HUD (`updateUpgIcons`), infinite fire balls under star power (`starPwr` in `Character`, not checked with the fire player), and the remaining pickups.

## L18. 4G.2 Poison mushroom, clock, atom and Hudson bee (2026-12-21)
- **Poison mushroom** (`Mushroom.ST_POISON`): same as the mushroom (walks, bounces, same timings) using frames 5-9 of `MushroomMc`; touching it gives no points and damages Mario (`Character.hitPickup` -> `takeDamage`), except under star power.
- **Clock** (`Clock.as`): +100 time (`TIME_TO_ADD`) and 1000 points. **Atom** (`Atom.as`): 1000 points and `Level.killAllEnemiesOnScreen`: every living enemy on screen gives its `scoreStar` and dies (no StarBurst); `Game.viewLeft` is set by the scene. **Hudson bee**: 8000 points. All three are static (they do not walk), 31x31 box, 4-frame animation at MODERATE pace.
- **Still pending in 4G:** wing (forces water level + timer; needs Mario's swim physics), hammer (`HammerWeapon`), Exploding Rabbit (1 use in the levels), sounds (sounds phase), HUD upgrade icon. Those items still do not spawn (the block is spent anyway).

## L19. Pickups deferred from 4G (2026-12-22)
- **Wing:** `forceWaterLevel` + wing timer; depends on Mario's swim physics (separate phase). **Hammer:** `HammerWeapon` sets no `mainAnimTmr`, so the pace at which it alternates the `above`/`side` frames is unclear from the code; it also depends on property-based damage rules (`PR_PIERCE_AGG` 11). It must be checked against the original game before porting. **Exploding Rabbit:** used once in the levels (`fullyPowerup`). Deferred to avoid inventing behaviour; the blocks are still spent without releasing anything.

## L20. Piranha plants restart when re-entering an area (2026-12-22)
- When leaving through a pipe and coming back to an already visited area, the piranha plant kept its cycle (it could be out of the pipe and hurt Mario as he exited). In the original `Level.rebuildLevel` calls `rearm()` on every object, and `PiranhaGreen.rearm` puts it back in state `below`, inside the pipe (`y = inY`), `readyToRise = true`, `vy = 0` with the wait timer reset. `Piranha.rearm()` reproduces it and `Game.changeArea` applies it to the piranhas of an area being re-entered.

## L21. 4H Vines (2026-12-22)
- **Block vine** (`Vine.as`, `core/vine.ts`): comes out behind the brick at 60 px/s and adds one 32 px segment each time the head has risen by the vine's height, until it is 2 tiles above the top edge of the screen; always drawn behind the ground, 4 frames at SLOWEST pace. It can only be grabbed with the feet at the block's height or above (`yStart`). Data: 7 bricks in 2-1, 3-1 (two, depending on difficulty), 4-2, 5-2 and 6-2 (two), with `pTransDest`.
- **Mario on the vine** (`Character.getOnVine/checkVineBtns/checkVinePosition`): `vine` phase, centred on the vine, climbs/descends at 130 px/s with up/down (new `up` key; jump stays on Space/up arrow), still without input. Left/right only lets go after they were released (`exitVine`). Under 2 tiles from the top edge watch mode starts (no control, climbs by himself; the clock stops) and once fully off-screen he moves to the `pTransDest` area. Lower limit: 2 tiles above the bottom edge while in control. `climbStart`/`climbEnd` frames alternate at SLOW pace while moving.
- **Arrival** (`vineStart` in the destination area, row 14, col 4): the vine grows from the bottom edge up to 5 tiles with Mario hidden below; when done he appears and climbs by himself to the end, steps off to the right (+5 px) and regains control.
- **Pending:** vine sound (sounds phase), blue colour (the atlas only has green), levels without destination data and going back from the destination area.

## L22. 4I Enemy clean-up when leaving a pipe and palettes (2026-12-22)
- `Level.changePlayerLoc` ends with `destroyNearbyEnemies(true)`: appearing at a pipe end or a transfer-pit end removes enemies within 6 tiles (`HW_ENEMY_REMOVAL_DIST`) except piranha plants. `Game.changeArea` applies it (the halfway point already did). Test in `tests/pipes.ts`.
- **Per-theme palettes:** already handled by `recolorEnemySheet` for every enemy (checked: teal Goomba underground, grey in castles, brown overworld); nothing left to do.
- **Blue vine:** the colour is only chosen through `fLab` (`...Blue`) and there is not a single case in `levelDataSmb.xml` (7 vines, none coloured); `VineSegment` has `gotoAndStop(color)` commented out and the atlas only has the `green` frame. If blue exists it comes from the map theme palette (`Vine` is marked `recolor`). There is no blue art to recover.

## L23. 4G.3 Exploding Rabbit, hammer and wing (2026-12-22)
- **Exploding Rabbit** (`fullyPowerup`, classic mode): mushroom + fire flower at once (small -> big with fire, big -> fire), 1000 points.
- **Hammer** (`HammerPickup` + `HammerWeapon`, `core/hammer.ts`): 1000 points; the weapon follows Mario for 10 s alternating the `above` frame (over his head, x = nx, y = hTop) and `side` (in front, y = hBot - 16, mirrored with his facing) and kills every enemy it touches (damage `int.MAX/4`, attack score + StarBurst). It follows Mario between areas, ends with his death and a second hammer restarts it. **Assumption:** the original defines no animation timer for the weapon; the swap runs at FAST pace (to be checked against the game).
- **Wing** (`Wing`): 1000 points and a 10 s timer (`Character.WING_TIMER_DURATION`, `Game.wingTime`). **Basic effect:** there is no swim physics yet, so `forceWaterLevel` does not change Mario's movement; when swimming is ported only `wingTime > 0` needs to be read.
- Now every `ContainedItem` in `levelDataSmb.xml` produces its pickup. `tests/pickups3.ts`; `tests/pickups.ts` now uses a non-existent item to check that an unsupported item spends the block.

## L24. Skin switching that could lock up (2026-12-22)
- **Symptom (user):** skins could not be changed and the game stayed on the SMB NES one.
- **Diagnosis:** the N key (next skin) is debug only (`npm run dev` or `?debug`); with all sheets present it switches fine from 0 to 15 and back to 0, and the skin is kept after dying and after changing difficulty (checked with Playwright). If a skin's sheet file was missing, `useSkin` failed silently leaving `loadingSkin = true` forever (selector locked) and N kept retrying the same skin.
- **Fix:** `useSkin` catches the error, unlocks and warns in the console (`[smbc] skin N ...`); N moves its own cursor, so a skin that fails to load is skipped. `window.__smbc` exposes `skin` and `loadingSkin`. There is still no player-facing skin selector (Phase 6).
- **Verification:** tested by removing `BmdInfo_Mario002.png`: 0 -> 1 -> (2 fails, stays on 1) -> 3 -> 4.

## L25. Star, shell and Para-Koopa (2026-12-22)
- **Fireball under star power:** fireballs use the `mario` sheet, which the star flash recolors. They now have their own copy (`sheet2x:mariofx`, `Atlas.fxSprite`) with the fire column of the character palette, unaffected by flashes.
- **Kicked shell:** `KoopaGreen.kickShell` adds `HT_CHARACTER` to its types, and `Level` pairs two objects only if each tests against the other; so a kicked shell also reaches the enemies that ignore other enemies (piranha, Blooper, Cheep, Bullet Bill, Lakitu, Hammer Bro, Bowser) and `enemy.die()` kills them with no resistance. A resting shell does not touch them. `tests/shell.ts`.
- **Para-Koopa pushing a shell (unchanged):** by the code the original does the same: a resting shell is still `HT_ENEMY` and `Enemy.shiftHit` moves both by half the penetration. Flyers on a fixed path keep advancing and drag it. To be compared with the original game.
- **Wing:** no visible effect on purpose: only the timer exists (L23); the effect needs swim physics.

## L26. Hammer animation pace (2026-12-23)
- **Problem:** in the port the weapon swapped `above`/`side` every 33 ms (30 swaps per second), which looked like flicker.
- **Cause:** `HammerWeapon` was assumed to have no timer. It does: it inherits `CustomMovieClip`'s `mainAnimTmr = ANIM_SLOW_TMR` (100 ms), and its `animate` flags a swap on each tick.
- **Fix:** `DEL.SLOW` (effective period 133 ms). Test in `tests/pickups3.ts`.
- **Levels with the hammer:** LostLevels 2-1 (area c), 2-2, 4-2, 6-1, 11-1 and 13-1 (hard only); Special 3-4 and 5-1 (all), 4-2 (area c) and 7-4 (area c) (hard only). Smb has none.

## L27. 4J Swimming (2026-12-23)
Sources: `Character.as`, `MarioBase.as`, `PitVacuum.as`, `Level.setUpPitVacs`, `Bubble.as`, `Scenery.as`.
- **Physics:** under water gravity is 350 and top fall speed 250; each jump press is one stroke (vy -200), with no variable height; walking on the floor tops at 90; swimming tops at walk speed (175) and Mario can turn in mid-water.
- **Surface:** with his head less than 2 tiles from the top edge Mario is out of the water: gravity 700, top fall speed 400, no strokes.
- **Pits:** every empty tile of the bottom row of a water area sucks at any height (600 px/s2 down and 400 towards the middle of the pit).
- **No stomping:** touching an enemy under water hurts.
- **Wing:** 10 s of forced water. **Original quirk kept:** afterwards gravity stays at 1400 (not 1500) until the area changes or a life is lost (`MarioBase.forceNonwaterStats`).
- **Graphics:** `swimStill` and `paddleSlow`/`paddleFast` (75 ms), bubbles (`BubbleMc`) and surface waves (`wavesDay` alternates even/odd art; they were not drawn before). The atlas does not need regenerating.
- **Pending:** paddle sound (sounds phase).

## L28. 4I: each skin's own enemy sheet (2026-12-23)
- **Symptom:** in SMB SNES the Goombas and Cheeps were the NES ones and no stars appeared when an enemy was hit.
- **Cause:** the port loaded only `BmdInfo_Enemy000.png` and recolored it with the skin 0 palette. `StarBurst` is implemented, but its art on the NES sheet is empty.
- **Fix:** `graphics/skinSheets.ts` adds `BmdInfo_EnemyNNN.png` to each skin's sheets (11 shares its bitmap with 0), recolored with that skin's palette and theme, like `GraphicsManager.recolorItems`. Test `tests/skinSheets.ts`; screenshots with skins 0, 1, 3, 10 and 11.
- **Note:** the pink Blooper in SMB SNES is the original color (the water palette leaves it unchanged). Skin 7 (`Invisible`) ships empty enemies on purpose.

## L29. 4J: water haze over the characters (2026-12-23)
- **Symptom:** in the original Mario and the enemies look blue-tinted under water (SMB SNES, SMB2 SNES); not in the port.
- **Cause:** the `fg` layers (`LevelForeground`) were drawn at depth 5, below enemies (6) and Mario (10).
- **Fix:** `FG_DEPTH = 13` (`graphics/backgrounds.ts`): over enemies, Mario and effects, under the HUD.

## L30. 4K: the missing enemies (2026-12-24)
Sources: `Barrel.as`, `Crab.as`, `Fly.as`, `FireEnemy.as`, `Icicle.as`, `SpikeTop.as`, `HealthValue`, `ScoreValue`, `BarrelSpawner.as`.
- **Barrel:** walks like a Goomba (4 frames); no stomping, immune to fire; a block hit from below bounces it.
- **SpikeTop:** heads for Mario after landing; no stomping, immune to fire, bounces off a block hit.
- **Crab:** the first fireball or a block hit angers it (1.66 times faster, towards Mario); the second fireball kills it.
- **Fly:** waits 150 ms on the ground and hops towards Mario (vy -240, gravity 560); no stomping.
- **FireEnemy:** every 250 ms it picks left, right or still; no fireball kills it (the star does).
- **Icicle:** hangs until Mario is within 3 tiles (or its brick is bumped), then falls through everything; ignores enemies and shells.
- **Where:** in SMB and Lost Levels only on hard difficulty; in Special also on easy and normal.
- `barrelSpawner` exists in the original code but no level uses it: not ported.

## L31. Observations after 4K (2026-12-24)
- **Hammer at the end of a level:** it stayed visible by the door. It now disappears when Mario enters the castle. In the AS3, `touchLevelExit` hides Mario and does not destroy the `HammerWeapon`, so this is a deliberate change in the port.
- **Flies falling when killed:** they fall with their jump gravity (560). Same as the original (`Enemy.die` does not restore gravity): unchanged.
- **`?debug&col=N`:** could leave Mario inside the ground, on an enemy or over a pit. `core/debugStart.ts` picks the lowest floor with two free cells in the nearest usable column (no enemies or fire bars within 6 columns). Tests `tests/debug_start.ts`.

## L32. Touching the pole clears the screen (2026-12-25)
- `EventManager.touchedFlagPole` calls `destroyAllEnemiesAndProjectilesOnScreen`: on touching the pole, the enemies and projectiles on screen vanish without points. `HammerWeapon` is a projectile, so it goes at that moment. **Corrects L31**, which said the original did not remove it and dropped it at the castle door.

## L33. Hurt Mario does not flicker (2026-12-25)
- The port made him flicker every 80 ms. In the AS3, Mario is only translucent (`TD_ALPHA` = .65) from the hit until invulnerability ends; only Samus and Mega Man call `flickerStart` (keep in mind when porting them). He no longer flickers and the transparency includes the shrink animation. Test `tests/damage_alpha.ts`.

## L34. Hard edge between the waves and the veiled water (2026-12-25)
- **Symptom (SMB2 SNES, also SMB SNES):** the haze did not tint the surface: a hard edge between the waves and the water below.
- **Original:** `Scenery.WATER_LAYERED_SKIN_NUM = [1, 13]` puts day waves and lava `inFrontOfEverything` in the level. By the code, the haze (`WaterHaze.MASK_RECT`, from y=80) does not tint them there either (not checked by running it).
- **Fix:** the waves are drawn in front of the characters (as in the original) and, as the user asked, the haze's top colour is screen-blended over them (`graphics/levelView.ts`, `HAZE_TOP_COLOR`). A deliberate change. Verified with a screenshot.

## L35. Hard edges at the water surface in other skins (2026-12-26)
- **Symptom:** in Super Mario World a hard edge under the waves; in SMB3 SNES no surface at all; in SMB SNES the L34 change created a new edge (the tinted waves were lighter than the water). That tint should not have been applied to SMB SNES.
- **Cause:** the water background layers (parallax and animated) were missing, deferred to phase 10. Also, `extract_atlas.py` skipped 15 animated clips (SymbolClass exports the same sprite as `BackgroundInfo_*` too) and misread PlaceObject3 tags with `HasImage` and no class name.
- **Fix:** water areas now draw the parallax and animated layers (`backgroundLayers(..., atlas)`, `BackgroundView.update`); the atlas records the image of each background clip (`bitmap`). `waveVeil`: only SMB2 SNES tints its waves, with a colour computed to match the haze over the rocks below. `WaterShiftingBg` is drawn still (the distortion stays in phase 10).
- **Requires** running `extract_atlas.py` again. Checked with screenshots of all 16 skins in 2-2.

## L36. The flag went behind the pole on its way down (2026-12-26)
- **Cause:** flag and pole cells shared a depth; the lower rows are created later and covered it.
- **Fix:** the flag sits at `DEPTH.scenery + 0.2` (`graphics/levelView.ts`).
