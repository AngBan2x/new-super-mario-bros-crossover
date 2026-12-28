# Samus Screw Attack flip runtime — 2026-12-22

## Source contract

`Samus.as` sets `flipStartPos` to 60px above the takeoff position only when a horizontal direction is held at jump start. The flip becomes active after crossing that point while rising, and ends when descending back through it, landing, pressing Up, or entering the shooting pose. The source resets its one-sound-per-jump latch at every jump. Screw Attack damage applies only during the active flip, excludes Bowser, and is bypassed while Star Power is active.

## Web runtime change

- Replaced the generic 600ms jump timer with explicit `samusFlipStartY` and `samusFlipActive` state.
- The flip threshold is 60px above takeoff; the active window ends on the descending threshold crossing or source interruption (Up, attack/shooting, landing, Morph Ball, vine, pipe, goal or damage).
- Combat now requires the active flip and yields to Star Power. It applies the source `DamageValue.SAMUS_SCREW_ATTACK` (`int.MAX_VALUE / 4`) to non-Bowser enemies. The renderer uses the active flip state for the `flipStart` pose.
- During an active Screw Attack flip, the renderer maps `Character.defColors` (palette-main item 1, column 1) to palette-sheet item 4 (`IND_PALETTE_SCREW_ATTACK`) and cycles its four output columns (2 → 3 → 4 → 1) at the source 30fps flash cadence; Star Power retains visual precedence.
- Regression tests cover rise activation, descent termination, Up/fire interruptions, Star Power precedence, Goomba defeat and Bowser exclusion.

## Remaining source parity

- `Samus.setCurrentBmdSkin()` loads `paletteScrewAttack` from `paletteSheet.getPaletteFromRow(IND_PALETTE_SCREW_ATTACK, skinNum)` with `IND_PALETTE_SCREW_ATTACK = 4`. `Samus.flash()` selects `paletteStar` when Star Power is active, otherwise `paletteScrewAttack` during Screw Attack, and advances its four output rows at 30fps. The web renderer now limits recoloring to palette-sheet item 4 and cycles its output columns 2 → 3 → 4 → 1. The flash counter continues advancing behind Star Power, while Star Power's palette takes visual precedence. The original `flashCtr` is shared with other character flashes and is not reset by `startReplaceColor()`, so the exact starting phase can differ if another flash immediately preceded Screw Attack; full shared flash-state parity remains pending.
- The original requests `SFX_SAMUS_SCREW_ATTACK` once per jump. The checked-in extracted SFX manifest does not contain `SamusScrewAttackSnd`. Inspection of the uploaded offline SWF also found no `SamusScrewAttackSnd` entry in its exported assets/SymbolClass table and no corresponding `DefineSound` resource (the SWF has 13 `DefineSound` tags). The ActionScript constant exists, but the supplied build does not include the sound resource; the three Trilogy SWFs (1.2.03, 2.1.11 and 3.1.21) also contain no `SamusScrewAttackSnd`/`ScrewAttack` identifier. No verified replacement asset is present in either supplied archive, so this port does not substitute an invented sound.
