# Mega Man Metal Blade contact parity audit — 2026-12-29

## Source behavior

`MegaManProjectile.attackObjNonPiercing()` handles `TYPE_METAL_BLADE` by:
- reversing horizontal velocity (`vx = -vx`);
- applying the upward deflection (`vy = -VY_DEFLECT`, where `VY_DEFLECT = 350));
- setting `stopHit = true` to suppress subsequent contacts;
- when the reversed horizontal velocity is zero (a vertical launch), choosing `-SPEED` if the projectile is left of the target and `+SPEED` otherwise; `SPEED = 450`.

This handler is used for non-piercing enemy and Brick contacts.

## Port correction

The port previously reversed `vx` directly in both enemy and Brick contact paths. That left a vertically launched Metal Blade with `vx = 0`, unlike the original. Both paths now use `resolveMetalBladeContact()` to preserve the zero-velocity fallback and the common `vy = -350` / stop-hit transition.

## Regression coverage

- Unit tests cover left/right target selection for zero-`vx` vertical blades and ordinary reversal for nonzero `vx`.
- Runtime collision test creates a vertical Metal Blade and a resistant enemy, then verifies the source horizontal fallback, vertical impulse, stop-hit state, and projectile persistence.

This correction is based on the original ActionScript constants and `attackObjNonPiercing()`; it does not claim pixel-perfect rendering parity.
