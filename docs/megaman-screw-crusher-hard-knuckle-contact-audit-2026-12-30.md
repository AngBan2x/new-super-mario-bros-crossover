# Mega Man Screw Crusher and Hard Knuckle contact audit — 2026-12-30

## Source identity

This audit uses `src/com/smbc/projectiles/MegaManProjectile.as` from the repository's original ActionScript source. The extracted SWF timeline mapping is recorded in [the projectile rendering audit](./megaman-projectile-rendering-audit-2026-12-28.md).

## Screw Crusher

The original `screwCrusher()` launch behavior is:

- Spawn at `megaMan.hMidX + 48 * megaMan.scaleX`, `megaMan.hMidY`.
- Initial horizontal velocity: `450 * facing / 3` (±150 px/s).
- Initial vertical velocity: `-450 * 1.25` (-562.5 px/s).
- Gravity: 1500 px/s².
- Damage comes from `DamageValue.MEGA_MAN_SCREW_CRUSHER`.

The original `attackObjNonPiercing()` includes Screw Crusher in its deflection branch. On a resistant contact it reverses horizontal velocity, sets vertical velocity to -350, and sets `stopHit = true`. The shared zero-horizontal-velocity fallback selects ±450 based on the projectile's position relative to the target; Screw Crusher's normal launch is nonzero horizontally.

The port implements the source launch vector and damage in `getScrewCrusherLaunch()` and applies the equivalent gravity scale. The follow-up audit found that ordinary solid terrain contacts were not yet routed through the same deflection transition as Brick/ItemBlock contacts. The fix now applies the source deflection to every solid-tile contact, while retaining block damage for breakable tiles, and `screwCrusherStopHit` prevents subsequent enemy or terrain contacts after deflection. Integration tests exercise both facing directions, the launch values, resistant-enemy deflection, one-contact stop behavior, and ordinary solid-terrain deflection.

## Hard Knuckle

The source starts at `hardKnuckleAppearStart` and uses `EXPLOSION_ANIM_TMR_DEL = 32 ms`. Its appearance timeline spans frames 18–22; `checkFrame()` activates flight after the appearance end, at frame 23. This gives five timer intervals (160 ms) before activation.

At activation the source switches to `hardKnuckleStart`, clears `stopHit`, and resumes the player's update. During flight it accelerates horizontally at 450 px/s², caps horizontal speed at 350 px/s, and reads up/down input for vertical velocity of -50/+50 px/s. Its piercing property is `PR_PIERCE_AGG` with strength 10.

The existing port tests cover the 160 ms startup and contact gate, the skin-specific spawn offsets, horizontal acceleration and cap path, vertical aim, and passage through a resistant target so it can reach a later susceptible target. Additional regression tests now assert the exact ±350 px/s horizontal cap in both facing directions and the source's up-before-down vertical input priority. The port deliberately does not reverse or destroy Hard Knuckle on a resistant target, matching the source override.

## Verification boundary

The new Screw Crusher test is committed separately from gameplay changes. It adds regression coverage; it does not claim that previously implemented behavior was newly changed. CI must complete before this test is considered verified.

These checks establish source-driven gameplay timing, launch values, and contact transitions. They do not establish pixel-perfect projectile rendering or animation registration against the original Flash runtime.
