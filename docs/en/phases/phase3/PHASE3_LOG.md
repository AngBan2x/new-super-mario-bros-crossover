# Phase 3: log of problems, causes and solutions

Same format as `PHASE2_LOG.md`. User observations (Brave, Windows) from 2026-12-03.

## L1. D and end of level "do nothing" until the page is reloaded
- **Symptom:** after changing the difficulty with D or finishing a level, the game stayed frozen; reloading worked.
- **Cause:** `scene.restart()` reuses the `PlayScene` instance; the lazy Phaser objects (`inputGfx`, `inputLabels`, `outline`, `bannerTxt`) kept pointing to destroyed objects and `drawInputs` threw `Cannot read properties of null (reading 'drawImage')` every frame. Reproduced with Playwright.
- **Solution:** `init()` resets those fields. Verified: D changes the difficulty (time 493 on easy) and the restart works.

## L2. "Generic" brick pieces
- **Cause:** the `BrickPiece` clip was not in the atlas (the extractor only read `MovieClipInfo_*`) and I was drawing a quarter of the brick alternating mirroring, something the original does not do (`stopAnim = true`, no rotation).
- **Solution:** `tools/extract_atlas.py` includes `BrickPiece` (`EXTRA_CLIPS`); `actorsView` draws its `brown` frame centered on the actor; no spin. `atlas.json` must be regenerated (see `docs/guide/RUNNING.md`).

## L3. Pipes: slowness and lack of horizontal animation
- `vertPipeSpeed`/`horzPipeSpeed` = 50 px/s in `Character.as` and not overridden in any subclass, so the speed matches the original; **pending confirmation with the user** whether he wants another one.
- The animation was missing: Mario enters walking in the horizontal ones (walk frames at 50 px/s).

## L4. End of level
- **Exit:** `LevelExit` has a 32 px box (HRect 4x centered on the cell), height = the whole screen, and activates on overlapping with Mario; I required his center to pass the cell's center (~1 tile later). Now it is enough that his leading edge touches the cell.
- **Time to points:** `timeScoreConverterTmr` is a 10 ms `CustomTimer`; I used a 30 fps frame period (33 ms). Now one unit per simulation step (16.7 ms). Approximation: without the original running it cannot be measured more finely.

## L5. Game over
- It now shows GAME OVER for 4 s and restarts from the first level with a new state (before, it kept playing automatically).

## L6. The fire flower "does nothing"
- The fire palette and the fireballs were missing (see 3D.4 and 3D.5). Mario stays big when losing the power (the hit shrinks him; without enemies it cannot be tested until Phase 4).

## L7. Second batch of tests (2026-12-03 09:39)
- **Pose when falling after changing area / starting a level:** the initial "held" frame was 0 (small, no label). In the original (`MarioBase.checkState`) leaving the ground from the `stand` pose changes to `jumpStart`; now `jumpStart_x` is used (correct size, big or small). In vertical pipes the `pipe` frame is used if the skin draws it.
- **Small sprite in 1-2:** it was the same frame 0 (the power was in fact kept); fixed with the above.
- **Nonexistent tiles in 1-3:** `groundMushroom*` (mushroom platforms, horizontal neighbors only) and `standardPlatformStem*` (clip `SceneryThemeMc`) were not drawn; Mario stepped on invisible ground. The `movingPlatform`s remain pending (3H).
- **Castle flag:** `Level.raiseFlag` does not raise it if there is a big castle (`castleBig`) in the level; now neither does it here.
- **Big -> fire:** on picking up the flower while big, the grow animation is played with the fire palette (`Character.getMushroom`). While small, the flower acts only as a mushroom (`MarioBase.hitPickup`).
- **Throwing a ball:** pose `shoot_2` / `walkShoot-n_2` for 75 ms (`SHOOT_TMR`).
- **Ball angle/origin:** the constants match `MarioFireBall.as` (x +-10, 42 px above the feet, initial vy 300 downward); the perceived difference was the missing throw pose. Pending the user's confirmation.

## L8. Third batch of tests (2026-12-03 22:16)
- **Invisible tiles in 1-4:** `groundWideNormal` (castle ceiling; `SimpleGround.getWideGround`: Lft/Rht checkerboard, end without a neighbor = Sin) and `boxGray` were not drawn, but they were solid. They are now drawn.
- **Big -> fire:** the original (`Character.getMushroom`, without `MarioBase.getMushroom`) does NOT use the grow frames: it freezes for 1 s on the current frame with the palette blinking. New `powering` phase (1 s). See L9 for the palette blinking.
- **Fire -> small:** `takeDamageStart` removes the power and `startAndDamageFcts` changes the appearance at the start, so the fire palette is lost when the hit begins (before, when the shrink ended).
- **Flag on small castle:** `Level.rebuildLevel` (already visited area, e.g. 1-1 after the bonus zone) places the flag with another formula: y = GLOB_STG_BOT - 7 tiles, destination 0.85 tiles higher, instead of depending on the exit's row. It is now applied when returning to a visited area.
- **Braking on entering the castle:** `touchLevelExit` (levels with a pole) hides Mario and sets vx = vy = 0 (`stopUpdate`); I only hid him and he kept sliding with friction. Fixed.

## L9. Fourth batch of tests (2026-12-03 22:55)
- **Big -> fire blinking:** it must cycle the palette, not the whole Mario. `Character.flash`: every tick of `ANIM_FAST_TMR` (~33 ms) it recolors the default colors (column 0 of item 1 of the character palette sheet) with row `1 + flashCtr` of the power-up palette (item 2, columns 1..n of the skin's set). Implemented in `recolor.ts` (`marioFlashRows`, `recolorMarioFlash`) and `PlayScene` (key of normal / fire / `f<step>` palette, with sheet cache). When the phase ends the fire palette remains.
- **Castle flag above the castle:** `addChildAt(castleFlag, 1)` leaves it behind everything; it is now drawn behind the scenery.
- **Skid in the air:** `checkState` changes the `skid` frame to `walkEndLab` (`walk-3` in 3-frame skins, `walk-4` in 4-frame ones) when in the air; before, the skid one was kept.
- **Crouch jump:** the `crouch` frame is a stop frame (`MarioBase.jump`); releasing down in the air does not stand Mario up until he lands (`checkState` only re-evaluates on the ground). Before, he stood up (and changed the collision box) on release.

## L10. Fifth batch of tests (2026-12-04 06:03) and platforms/springs
- **Coin right above a block:** `Brick.standingOnGround` -> `BOUNCE_HIT_DCT` -> `hitObjectsAbove` -> `Coin.gBounceHit`: when the block is hit, the coin above it is collected (it comes out as a `FlyingCoin` and counts as a coin). `World.hitObjectsAbove` does this.
- **Small castle flag:** in the original the castle sprite is opaque (sky blue between the battlements), so the flag is only visible when it passes the castle's top edge; `LevelView.syncCastleFlag` clips the flag below that edge.
- **"Already visited area" flag:** the `rebuildLevel` formula was already applied on the first `changeArea` (the initial world is in `worlds`); now only if the area was left before (`Game.leftAreas`).
- **Moving platforms (3H.1):** `core/platforms.ts` (`Platform.as`): origin x = center, y = top of the 16 px box, width in half tiles (hard -2, minimum 2); one-way landing. Types: ConstantRise/Fall 110 px/s with wrap-around, StepFall 225 px/s while Mario is on top, StepConstantRight 120 px/s after being stepped on, WaveHorizontal +-60 px at 1.5 rad/s, WaveVertical +-150 px at 1 rad/s, Pully (pairs joined by `pullyCorner*`; the loaded side goes down with ay 200, vmax 275; if the rider reaches the bottom the rope breaks and they fall with ay 500). Mario is dragged (`dx`) and stuck to the top (`dy`). They are drawn with `PlatformMc normal-N`; the pulley rope is a 2 px rectangle (the `PullyRope` clip is not in the atlas; pink/gray color by corner name, approximate).
- **Springs (3H.1):** `Spring` (`SpringRed.as`): Mario lands on top, stays still (vx = 0, x fixed) while it compresses (frames at 20 Hz; visible heights 62/46/30/46/46 px measured from the sprite) and on reaching `brownEnd` leaves with vy -500 (-1000 if he pressed jump during the compression; green: -2750) and recovers his contact vx. While on top it does not count as "on the ground" (he cannot jump), as in `AnimatedObject.groundBelow`. Limitation: the spring's sides do not block.
- **View:** `rebuildView` also resets `ActorsView` (composite sprites die when the sheets are recolored).
- **Teleporters (3G.3):** see `PHASE3.md`. Columns of the same type/number/x are merged into one (height = from the first to the last cell); the original's `hitDistOver` is only a collision-test optimization and is not ported.

## L11. Sixth round of tests (2026-12-04 22:38)
- **CRITICAL - crash when a big Mario grabs the flower (levels other than 1-1):** `Atlas.invalidate()` deleted *all* composite textures when recoloring Mario's sheet (fire palette / flashing), including those of other views still on screen (flower, platforms); Phaser failed to draw them (`Cannot read properties of null (reading 'resolution')`) and the canvas went blue. Now only sprites of clips using the swapped sheet are invalidated. It was not visible in 1-1 because no composite sprites were on screen.
- **One-tile gaps at full speed:** while crossing the gap Mario sank a few px and the far edge acted as a wall; `Mario.moveX` now lifts him onto the ledge if he is within 6 px (`SINK_FORGIVENESS`). `tests/gap.ts` (4-2, x 720 -> > 1000).
- **Invisible castle tiles (4-4 and others):** `groundSinglePiece` (1177 solid cells in SMB) was not drawn; `groundCoral` (underwater) and `groundRail` (mushroom) were also missing. They are drawn now (`GroundThemeMc`; coral by vertical neighbours, rail by horizontal ones).
- **Bushes in front of the castle:** in the original `Scenery.FRONT_LAYER_DCT` (castles and `railing`) is drawn *after* the rest of the scenery, so the castle covers the bushes; `BACK_LAYER_DCT` (waves, colour fills) goes behind. Replicated in `LevelView` (depths).
- **4-2 platforms "teleporting to the ceiling":** a rising platform dragged Mario through ceiling tiles and, on wrapping around the stage, moved him to the bottom at once. The platform now lets go of Mario if the jump is > 24 px or the carried position collides with a solid.
- **Slow pulleys:** the loaded side now applies its acceleration twice per step (`PULLY_RIDE_STEPS`); this is an empirical adjustment (in the original `setCharOnPlat` fires from Mario's collision and seems to run more than once per frame). To be confirmed against the original.
- **`x` meter in 4-4:** it is the real world position; a correct teleporter jumps *forward* (`end.x - start.x > 0`) and a wrong one backwards, so a growing `x` means the right path. The debug HUD now also shows `y` and `vy`.
- **Pause menu (Esc/P):** Resume, Restart level and Level select (`scenes/pauseMenu.ts`; strings in `i18n`). Simulation and views stay frozen while it is open.
- **No change (suggestion):** big->fire transition without flicker; the original alternates palettes, so 1:1 is kept and the smooth variant goes to the modern-features backlog.
- **To verify:** "the castle flag is cut even more" (the castle clipping is intentional; it could not be compared with the original).

## L12. Pulleys and castle flag (2026-12-05)
- **Pulleys, slow fall (correction to L11):** once the rope snaps (`pullyFall`) the pair controller (`Pulley.drive`) kept applying `updatePully` damping to the platforms' `vy`, which stayed at ~8 px/s instead of accelerating (ay 500, cap 350). A broken pair is no longer driven. The empirical x2 adjustment from L11 is removed (it was a wrong diagnosis). Breaking the rope awards `PULLY_FALL` = 1000 points with a `ScorePop` (`Platform.setCharOnPlat`). Test in `tests/platforms.ts`.
- **Castle flag cut off:** the clipping at the castle's top edge (L10) was unnecessary and wrong: the castle sprite is already opaque (sky blue between merlons, from 8 px below its top) and is drawn *in front of* the flag, so it hides exactly what the original hides. The clipping is removed; the final flag is fully visible (cloth and pole down to the castle edge).

## L13. Seventh test round (2026-12-05 09:04)
- **Fire bar blocks not solid:** the block is `boxGray`; `Level.as` turns every name containing ground/block/cloudFace/platform/box into a `SimpleGround`, but `classify` only considered "ground*". `boxGray` (31 cells in castles) and `bowserBridge` (`BowserBridge extends Ground`) are now solid (`core/levelEntities.ts`, `core/tiles.ts`).
- **Falling platforms / "teleport to y = -16":** `Platform.as` respawns/despawns at `GLOB_STG_TOP - hHeight` (-16 px) in every level **except castles (x-4)**, which use `GLOB_STG_TOP + 2 tiles`. I used -16 everywhere (that was the 4-2 "teleport to the ceiling"). `Game` now gets `levelId` and `MovingPlatform` uses `wrapTop`. **Uneven spacing in 1-2:** it comes from the original data and code: the two platforms are 192 px apart and the cycle is `480 + 16 = 496` px, so the gap alternates 192 / 304 px. Kept 1:1; an evenly spaced variant goes to the modern-features backlog.
- **Big -> fire transition:** the first step of the palette cycle (`flashPoweringUp`) starts with the FLASH marker (green), not NEW_ROW, and `replacementsFor` rejected it: that step did not recolor and Mario "blinked" entirely. `recolorMarioFlash` no longer validates the marker (`Character.flash`/`setFlashArr` swaps colours by index). All 4 steps of the cycle are applied in order, like the original. `tests/palette.ts` checks the 4 steps with the real palette.
- **Clouds over platform stems:** stems (`standardPlatformStem*`) are not in `BACK_LAYER_DCT`, so `Level.setIndexOfStgObjs` stacks them *above* clouds, hills, bushes and trees. Replicated (`LevelView` depths; bushes are back in the back layer).
- **Castle level end (preliminary, no Bowser):** `bowserAxe` is a pickup (`kind 'axe'`). Touching it (`BowserAxe.touchPlayer` without Bowser) stops the clock, removes the axe and Mario walks right on his own (`Character.getAxe`: vx = vxMax + right); after 300 ms, if still left of the axe he is placed on its right. At `levelExit` he releases the buttons and stops (visible, remaining time is not converted: `enterLevelExit` only does so with a flag pole). Then `ScreenManager.displayThankYouText`: "Thank you MARIO!" (y=150), 1.5 s later "But our princess is in another castle!" (y=220; last world: "Your quest is over."), 3.5 s and the next level loads. `Game.stage`: `axe -> exit -> thanks -> complete`. Toad/Peach are drawn as an NPC from the character's icon clip (`MarioBaseIconMc` `toad`/`princess`, bottom-centre anchor), not as the scenery tile. The Bowser bridge is drawn as ground and the axe is animated (`BowserAxeMc`). `tests/castle.ts`.
- **Pending (Phase 4):** Bowser, bridge collapse (`bridgeChain`, 75 ms per piece), `WIN_CASTLE` music, final camera scroll (`SCROLL_SPEED_BEAT_DUNGEON`), credits after 8-4.

## L14. Eighth test round (2026-12-05 22:19)
- **Descending platforms still "teleport":** real cause, distinct from the wrap (L13): `MovingPlatform.advance` computed `dy = y - lastY` *across the respawn jump* (~±496 px) and `Mario.landOnPlatform` uses `tol = 4 + |dy|` as landing tolerance; right after a wrap the tolerance was ~500 px and Mario "landed" on a far-away platform (sudden jump). The respawn now updates `lastY`, so it does not count as movement. `tests/platformFuzz.ts` (deterministic fuzz on 1-2 and 4-2; fails if Mario rises > 25 px at once without a spring).
- **Mario blinking on big -> fire:** not the palette. Every step recolours the sheet and `MarioSprite.refresh()` destroys his images; `PlayScene` applied the palette *after* `marioSprite.update`, so Mario was not drawn in that render. He is now redrawn in the same frame (`marioSprite.update(0)`). The palette alternation (4 `flashPoweringUp` steps) is unchanged.
- **Where Mario stops at a castle end:** the original leaves him at the left edge of the `levelExit` cell (measured on 1-4: Mario centre 4864.7 vs exit.x 4864; Toad at 4912), not on top of Toad. I released the buttons on touching the cell and the slide (`vx *= 0.075^t` down to 40 px/s, ~52 px) carried him to ~4904. Buttons are now released when `x + castleSlide(vx) >= exit.x` (`castleSlide = (vx-40)/ln(1/0.075)`), leaving Mario ~1 px from the edge (4863.2). Empirical approximation: the original's exact mechanism (contact ~45 px earlier) was not located. Checked in `tests/castle.ts`.
