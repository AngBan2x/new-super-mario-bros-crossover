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
