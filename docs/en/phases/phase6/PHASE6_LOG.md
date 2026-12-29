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
