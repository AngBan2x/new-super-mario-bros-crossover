# Phase 6: problem log

## L1. Fonts, HUD and language (6A, 2026-12-28)
- **Fonts:** as in the original, they are cells of the skin's interface sheet, recolored with its palette. Each letter's advance follows the color `FontChar.calcPos` measures (the shadow, in the menu font).
- **Accents:** the original has no accents, ñ or inverted question/exclamation marks. They are composed: marks drawn over the base letter, and `?`/`!` turned upside down (the shadow is drawn again).
- **No comma:** the HUD font lacks it, so messages using it leave it out. `tests/bitmapFont.ts` checks that it covers both languages.
- **Lives:** the original HUD does not show them; they appear before each level (6B). Until then they are not on screen.
- **Names:** some skins rename the hero and the princess (`core/names.ts`).
- **Language:** English by default; changed in the pause menu and saved with the settings.

## L2. Notes from the 6A test (2026-12-28)
- **Every Bill Blaster in the level fired at once** (a phase 4 bug): `Canon` is a `Ground` and the original pauses its timer off screen (`Ground.checkStgPos`: 3 tiles to the left, 2 to the right). The port did not. Test in `tests/hammerbro.ts`.
- **HUD face:** recolored with the same palette column as Mario (normal or fire flower), as `MarioBase.setPowerState` does; it does not flash with the star.
- **Fonts:** `¿` and `¡` are `?` and `!` turned 180 degrees, starting at column 1; the tilde of the ñ is centered on the letter.
- **Debug HUD:** moved below the game HUD.
- **Controls:** `↑` no longer jumps. The original's buttons are used (Z jumps, X runs and fires; `ButtonManager`), and Space and Shift still work. Standing still with `↑`, Mario uses `standUp` (only some skins draw it differently: 6 and, when big, 11).
- **Pause:** the help text also mentions the P key.

## L3. Second 6A round: accents and text color per skin (2026-12-29)
- **Accents in the outline color and an off-center tilde:** composition took the first opaque pixel as the letter color, which in outlined fonts (skins 1, 3, 4, 10) is the outline. The style is now read from the sheet: letter color (the brightest; the darkest in SML2's menu font), dark edge if any, and whether it surrounds the letter or only shades it. Marks use the letter color, get their own edge and are centered over the letter.
- **SML2 text color:** the original draws its menus in a box of the skin's color (`MessageBox.changeBackgroundColor`, pixel 219,84 of the sheet); its black letters are meant for that light cyan box. The pause menu now has the box and the mushroom cursor. On the black game over screen SML2 uses the light (credits) coloring. The box frame comes with 6E.
- **Skin 7 (invisible):** no HUD and no box, as in the original.
- All 16 skins checked with a render of their composed letters.

## L4. Level objects depending on the character (2026-12-29)
- **Symptom:** 7-1 had one row of bricks too many (two rows where the original has one).
- **Cause:** `core/levelParser.ts` only filtered by difficulty. The original also decides by character (`Level.determineHelperVisibility` / `getPropertyVisibility`): `charHorz`, `charVert`, `BadSwimmer` and `WideCharacter`.
- **Fix:** the four rules are ported (`ParseOptions.traits`). Mario and Luigi have every trait off, so objects marked `charHorz=Show`, `charVert=Show`, `BadSwimmer=Hide` or `WideCharacter=Show` are not spawned. The other characters pass their traits in phase 7.
- **Scope (normal difficulty):** 26 of the 33 SMB levels change (2-4 among almost all of them) and many in Lost Levels and Special, mostly helper platforms and ground.
- **Test:** `tests/levelVisibility.ts`.

## L5. Power-up and stomp in the same step (2026-12-29)
- **Symptom:** taking a power-up while stomping an enemy damaged Mario and lost the power-up.
- **Cause:** `Game.step` ended the step as soon as `collect` froze the world, without resolving the stomp; once grown, Mario was already inside the enemy. The original resolves every collision of the frame before `freezeGame()`.
- **Fix:** the step that picks up the power-up still resolves the contacts.
- **Test:** `tests/pickupStomp.ts`.

## L6. HUD, input screen and level list (2026-12-29)
- **TIEMPO against the edge:** the original position is meant for "TIME". A longer text now keeps a 16 px margin and the number goes centered under it (deliberate deviation for the translation).
- **Input screen (debug):** also shows the up arrow and translates JUMP/RUN (`t('input.jump')`, `t('input.run')`); the rest of the debug HUD stays untranslated.
- **Pause level list:** the eighth column overflowed the box. It is now one world per row (4 columns) and the rows shrink so the 13 worlds of the Lost Levels fit.

## L7. Worlds A-D, 9-1 and debug HUD (2026-12-29)
- **The HUD showed "13-":** the level name was cut at three characters. `levelLabel` (`core/names.ts`) shows worlds 10-13 as A-D in the HUD, the level list and the "WORLD" screen.
- **SMB 9-1:** it is the character select map; `selectableLevels` removes it from the list and from the progression (finishing 8-4 no longer enters 9-1). `?level=9-1` still works for debugging.
- **Debug HUD:** translated like the rest (user's decision; replaces the earlier rule).

## L8. "WORLD x-y" and "TIME UP" screens (2026-12-29)
- They last 2.5 s (single character campaign) and stop the simulation, with no music. "WORLD x-y" appears at the start of every level (new game, death, warp pipe, level completed, continue and level list); not on area changes. "TIME UP" comes before the lives check.
- Positions of `InformativeBlackScreen` read from the SWF. The HUD shows the level's full time, as the original does.
- The figure is the skin's character in its current state (small, big or fire, with its palette), centered on (206, 232) as in the original (see L10).
- Translations are centered where the English text ends up.

## L9. Warp zone texts (2026-12-29)
- **Symptom:** neither "Welcome to Warp Zone!" nor the pipe numbers appeared.
- **Cause:** they are `sceneryText_*` scenery objects with an empty clip; the original adds the text when it creates them (`Scenery.as`) and the port did not.
- **Fix:** `core/sceneryText.ts` gives text and position (numbers half a tile higher) and `LevelView` writes it with the HUD font. Translated; changing the language rebuilds the view. Test: `tests/sceneryText.ts`.

## L10. Figure on the "WORLD x-y" screen (2026-12-29)
- **Symptom:** Mario appeared about 20 px lower than in the original and always small.
- **Cause:** the whole frame rectangle, transparent padding included, was centered, and the small frame with the normal palette was forced.
- **Fix:** `core/spriteBounds.ts` computes the bounds of what is drawn from the PNG (never reading the canvas) and the figure uses the frame and palette of the current state. Test: `tests/spriteBounds.ts`.

## L11. Title screen and start menu (2026-12-30)
- Background: level 1-1 with Mario on his own (`TitleLevel.gameLoop`/`checkForJump`): waits 5 s, walks at 110 px/s, jumps walls and pits, takes no damage; when the level ends or he falls it starts over (`core/titleDemo.ts`). The other characters' recorded runs arrive with them (Phase 7).
- `TitleBmp` logo at y=60, centered on what is drawn (the frame has transparent room on the right); version at (16, bottom-26) until "Click screen or press any key to begin" appears at 5.5 s, blinking every 0.5 s (`core/titleScreen.ts`).
- Any key or a click opens the menu (`ButtonManager`); up/down, jump to choose, attack to close. Box with the `MessageBoxBackground` frame and the skin's color, growing from the center (`graphics/titleOverlay.ts`). That frame can be reused in 6E.
- `TITLE_SCREEN` music of the skin's game (`extract_music.py` now includes it as `title`). The browser plays nothing until the first key.
- Not ported: the "use the arrow keys" message on a click with the menu open. The version shown is the port's (`package.json`).

## L12. The logo stayed fixed and the demo walked on to the castle (2026-12-30)
- The logo and version are added to the level (`addChild`), so they scroll away with the camera; only the prompt and the menu stay on the screen.
- `Character.flagDelayTmrLsr` marks the title level as beaten when he lets go of the flag pole: the demo restarts there, without walking to the castle (`TitleDemo.over`).

## L13. Title banner (2026-12-30)
- `NewsTicker`: a 450x18 box centered at y=40, menu-font text coming in from the right at 75 px/s and repeating 10 px behind, cut to the box. It does not start over when the demo does (`core/newsTicker.ts`, `graphics/newsTicker.ts`).
- The original downloaded the text from its website; the port shows a fixed credit chosen by the user (`title.ticker`, en/es).

## L14. New game options (2026-12-30)
- "new game" opens `NewGameOptionsMenu` (it used to start right away): Map Set (Smb, Special, Lost Levels), Map Difficulty, More Settings, full screen and Start Game. Jump or right: next value; left: previous; attack: back. Each submenu is a new box that grows.
- More Settings (classic mode): Lives (1, 3, 5, 7, 10), Attack Strength (x0.66 to x3 on `int(damage)`; with Mario only Bowser shows it), When Hit, Piranhas (6 variants; "All Pipes" adds one to every mouth without a piranha), Replace Goombas (Buzzy Beetle, Spiny, Spike Top) and Enemy Speed (65 or 90). The title level forces normal piranhas and goombas, as `Level.buildLevel` does.
- Choices are saved in `smbc.settings` (`pack`, `rules`). Special and Lost Levels can be picked, but their full review belongs to Phase 9.
- Full screen uses the browser's, without the original's "how to leave" message.

## L15. With the fire flower, a hit did not leave Mario as in the original (2026-12-30)
- Cause: `Mario.hit` went from fire to small. `Character.takeDamage` (classic, "Previous State", the default) takes only the flower: Mario stays big, with the color flash and no shrinking animation (`MarioBase.takeDamageStart`). Fixed; the check in `tests/pickups.ts` asserted the wrong behavior.

## L16. The title used the game choices, and D restarted it (2026-12-30)
- D (debug, difficulty) did not check the screen: on the title it reloaded the scene without it and started the game. Now every key on the title belongs to the menu, and D works only in debug and outside the black screens.
- The title background was built with the chosen difficulty. `TitleLevel`/`Level.buildLevel` force SMB, NORMAL, "Some Pipes" and Goombas (`titleChoices`, `core/newGameMenu.ts`); enemy speed is not forced, as in the original. The menu choices are not reset: the original only restores them at launch (`setDefaults`); the port remembers them between sessions.

## L17. Buzzy Beetles replacing Goombas looked like green Koopas (2026-12-31)
- Cause: `Koopa` picks its clip from the cell name, and the replacement kept `enemyGoomba`. The factory now creates the Beetle with the name `enemyBeetle`; clip check in `tests/rules.ts`.

## L18. Pause menu and options (2026-12-31)
- As in `MenuBox`: the cursor also rests on greyed out lines (it does not skip them) and the pause button closes from any page. The pause page remembers its line (`PauseMenu.lastIndex`).
- Additions of the port: restart level, FPS, frameskip, left wall and language. Level select is still the port's grid, available without a cheat until 6E.3.
- Coin sound (normal/quiet/off): as in the original it only applies outside the pause (menus chime at normal volume).
- Spanish texts: "Goomba será" and "Velocidad enemiga"; English stays as in the original.

## L19. Fixes after testing 6E.1 (2026-12-31)
- Coin sound: it did apply in game (measured gain 0.55 / 0.25 / 0), but menus always chime at normal volume, so the change was not heard while choosing it. Port addition: changing that setting chimes at the new volume.
- "Back" (and "cancel") sound like a bumped block, as the run button does; also when leaving the level grid.
- Level select keeps the current score, coins, lives and power. Restart level goes back to the ones the level was entered with (`StatManager.startLevelStats`, `core/levelStats.ts`).

## L20. Skins (6E.2, 2026-12-31)
- Two numberings: map skins (17) and Mario skins (16) do not match (map 7 is "invisible", Mario 7 is the SMB2 one). The N debug key loaded the same number for both; it now changes the map only.
- Each part uses its own skin: theme and map (with their palette), Mario, enemies (with their game's palette and theme) and interface. Random: the map is drawn on every level load; so are enemies and interface.
- Choices are saved with the settings (`validSkins` replaces impossible values). The title uses the saved ones; the original draws a random skin at startup, which was not ported.
- Not ported: the description box scrolling under the grid (`SkinDescriptionBox`) and the grids' own cursor sound (the one of the other menus is used).
- In the grids, the C key is the original's special button (random skin).

## L21. Coin volume in menus and classic screen scroll (2026-12-31)
- The "coin sound" setting was not heard in menus: the port copied the original, whose menus always chime at normal volume. At the user's request the setting now applies everywhere (including "off"). Supersedes L18 and L19 on this.
- The "left wall" option is now "classic screen scroll" (in the original a `CheatMenu` cheat; `Cheats.classicScreenScroll`). The behaviour was already the same: on, the camera only advances and Mario pushes it at x=240; off, it follows him both ways. It stays in Options > General and on by default (the user's earlier decision; the original ships it off). A choice saved as `leftWall` is kept.

## L22. HUD coin, SMW cursor and grid names (2027-01-01)
- HUD coin: the original skips the blank frames at the end of the animation (`CoinSymbol.setUpStatics`); the port played all four, so the SML2 coin kept vanishing (same for SMB SNES, one frame). Level coins and blocks already did it.
- SMW cursor: the cursor animation used seconds where the timer is in milliseconds, changing frame every ~133 s. SMW has two blank frames, so it stayed invisible for minutes. It now blinks as in the original. The same bug kept the grid frame still.
- Map skin grid: the top name is the game's (`MapSkinMenu.generateTopText`), not the menu's short label. The "enemy/interface skin" lines keep the short one, as the original does (`SkinNames`).

## L23. The demo goes on behind the title's options (2027-01-01)
- The port froze the simulation with any menu open. In the original only `pauseGame` stops the level; the title options do not, and `TitleLevel` starts over when it ends even with them open (`allowRestart`).
- `PauseState.freezesWorld` tells both cases apart. When the demo restarts, the open menu is handed to the new scene.

## L24. Right wall and the animation back from the options (2027-01-01)
- One could walk past the level's end and fall. The wall of `Level.checkCollisions` was missing: 6 px (`SCREEN_UNWALKABLE_BUFFER`) inside the right end of the scroll, which is the level's end or, while the axe is there, 8 px past it. `Game` sets it every step (`mario.wallRight`). The original's exception (character select) is not ported.
- Closing the title's options did not grow the start menu again: `TitleScreen.optionsClosed`.

## L25. Cheats, first batch (2027-01-01)
- As in the original: they start locked (`? ? ?`, choosing one says how to unlock it), unlock by playing or with the code, and "level select" is in the pause menu only once unlocked. `LevelSelectMenu` replaces the port's own level grid. Classic screen scroll moves from General to Cheats (still on by default in the port).
- With an effect: all weapons pierce, always break bricks, bouncy pits, evil Hammer Bros, extra checkpoints, infinite lives and time, invincible. Greyed: those for other characters (Phase 7) and, until the second batch, ground of bricks, all Hammer Bros and water mode.
- `MenuBox` shows 9 lines and scrolls the rest.
- Differences: entering the code does not play the Contra music; the unlock counts are kept in the browser (not per save file, that comes in 6G).

## L26. Notes on the first batch of cheats (2027-01-02)
- HUD and options live: with the world frozen `updateHud` was not called; every change in the menu now redraws the scene (`redrawFrozen`).
- Invincible: `forceTakeNoDamage` leaves the character at alpha .75 (`marioAlpha`), also on the title screen when the cheat is on. The demo's own invincibility stays opaque (`TitleLevel` does not touch it).
- Infinite time: `StatManager.convertTimeToScore` does not count the seconds left; it raises the castle flag at once. The port was converting them with the clock hidden.

## L27. Cheats, second batch (2027-01-02)
- Spanish names changed at the user's request: "rebote en pozos" and "armas perforantes" (the English originals stay).
- Ground of bricks (`brickGround`): as in `Level.buildLevel`, pipes, Bill Blasters, unbreakable bricks and everything from the flag (or one tile before the axe) on stay as they are; the original builds the map row by row, so the ceiling rows above the axe change too. The brick under the side of a pipe keeps a coin. Applied when the level is built.
- All Hammer Bros: every enemy of the map but Bowser; Bullet Bill zones (every 2 s), Bill Blasters, flying Cheep Cheeps and Lakitu send them too. The launched ones touch no enemy until they land.
- Water mode: water physics in any level, can be switched while playing; defeated enemies do not hop aside (`Enemy.die`, now also in water areas).
- The title screen applies these cheats, as in the original.
- `Game` takes the cheats in its options: the map and the enemies are created before the scene could assign them.
