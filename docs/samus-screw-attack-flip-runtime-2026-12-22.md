# Samus Screw Attack flip runtime — 2026-12-22

## Source contract

`Samus.as` sets `flipStartPos` to 60px above the takeoff position only when a horizontal direction is held at jump start. The flip becomes active after crossing that point while rising, and ends when descending back through it, landing, pressing Up, or entering the shooting pose. The source resets its one-sound-per-jump latch at every jump. Screw Attack damage applies only during the active flip, excludes Bowser, and is bypassed while Star Power is active.

## Web runtime change

- Replaced the generic 600ms jump timer with explicit `samusFlipStartY` and `samusFlipActive` state.
- The flip threshold is 60px above takeoff; the active window ends on the descending threshold crossing or source interruption (Up, attack/shooting, landing, Morph Ball, vine, pipe, goal or damage).
- Combat now requires the active flip and yields to Star Power. The renderer uses the active flip state for the `flipStart` pose.
- Regression tests cover rise activation, descent termination, Up/fire interruptions, Star Power precedence, Goomba defeat and Bowser exclusion.

## Remaining source parity

- The original plays `SFX_SAMUS_SCREW_ATTACK` once per jump. The checked-in extracted SFX manifest does not contain `SamusScrewAttackSnd`. Inspection of the uploaded offline SWF also found no `SamusScrewAttackSnd` entry in its exported assets/SymbolClass table and no corresponding `DefineSound` resource (the SWF has 13 `DefineSound` tags). The ActionScript constant exists, but the supplied build does not include the sound resource; this port does not substitute an invented sound.
- The original flashes `paletteScrewAttack` loaded from palette row 4. The current renderer does not yet expose that source flash-palette cycle; Varia/Power suit color columns are not a substitute. Visual palette parity remains pending.
