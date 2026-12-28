# Phase 6: problem log

## L1. Fonts, HUD and language (6A, 2026-12-28)
- **Fonts:** as in the original, they are cells of the skin's interface sheet, recolored with its palette. Each letter's advance follows the color `FontChar.calcPos` measures (the shadow, in the menu font).
- **Accents:** the original has no accents, ñ or inverted question/exclamation marks. They are composed: marks drawn over the base letter, and `?`/`!` turned upside down (the shadow is drawn again).
- **No comma:** the HUD font lacks it, so messages using it leave it out. `tests/bitmapFont.ts` checks that it covers both languages.
- **Lives:** the original HUD does not show them; they appear before each level (6B). Until then they are not on screen.
- **Names:** some skins rename the hero and the princess (`core/names.ts`).
- **Language:** English by default; changed in the pause menu and saved with the settings.
