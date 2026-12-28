# Bill Weapon Parity Audit ? 2026-12-13

## Scope and confidence

Static comparison of Bill's original ActionScript implementation with the current TypeScript port. Findings below are observed in source unless explicitly marked pending. No Bill gameplay behavior was changed in this audit.

## Original source contracts

- `src/com/smbc/characters/Bill.as:104-118`: walk speed is 150; simultaneous projectile limits are 4 normal, 6 machine-gun, 10 spread, and 6 flare entries (the flare count includes its invisible center projectile). Machine-gun cadence uses a 110 ms timer, six shots per burst, and a 50 ms delay timer before its shot counter resets.
- `Bill.as:626-712`: machine-gun starts a repeating timer; spread constructs five bullets but adds only as many as fit below the 10-projectile cap; laser invokes `BillBullet.createLaser`; flare is capped at six projectile entries; normal bullets are capped at four.
- `Bill.as:784-857,917-920`: releasing the relevant attack stops the machine-gun timer; after six shots the 50 ms timer resets the burst counter. The repeating timer checks the six-projectile cap before firing.
- `src/com/smbc/projectiles/BillBullet.as:64-78`: rapid speed multiplier is 10% per Rapid upgrade. Source speed expressions evaluate to 288 normal, 315 machine gun, 333 laser, 333 spread, and 211.5 flare before rapid upgrades. The source comments beside these expressions contain inconsistent hand-written values; the expressions, not those comments, are the executable reference.
- `BillBullet.as:195-202`: each Rapid upgrade adds 10% of the base speed; two upgrades therefore add 20% total.
- `BillBullet.as:230-243,306-330`: laser consists of four segments. Existing player projectiles are destroyed when the laser is created. The leading segment is active immediately; three trailing segments start hidden/non-colliding and activate when they reach the leading segment's reveal threshold. Segment spacing is 26 px, or 18 px for rotated directions.
- `BillBullet.as:204-228,264-269`: flare is an orbiting projectile around an invisible moving center, with radius 32 px and angular speed 22 degrees/s; it is not a straight projectile.
- `BillBullet.as:247-254,288-305`: spread projectiles expand in scale by 0.018 per update until 1.6. Their separation constants are 60 px cardinal and 50 px diagonal, with a 6 px muzzle offset; each of the five shots receives a distinct offset through `setSpread`.
- `BillBullet.as:331-342,552-562`: a confirmed hit triggers `blowUp`, stopping movement and collision and starting a 50 ms cleanup timer. A hit on an enemy plays Bill's shot-hit sound. The 50 ms timer is hit cleanup, not a general projectile lifetime.
- `src/com/smbc/data/DamageValue.as:12-16`: original damage constants are 100 normal, 100 laser, 200 flare, 125 machine gun, and 125 spread. Conversion through the original global damage multiplier must be considered before comparing these directly with port HP units.

## Confirmed port differences

- `src/engine/combat.ts:870-973` currently uses speeds 470 normal/machine, 440 spread, 560 laser, and 380 flare, rather than the source expressions above. It also uses a `0.72` attack-cooldown multiplier whenever `rapidLevel` is truthy; the inspected Bill source applies Rapid upgrades to projectile speed in `BillBullet.getRealSpeed`, not to the 110 ms machine-gun timer.
- Spread currently emits five fixed-angle shots (`-22,-11,0,11,22` degrees) on every trigger, with no source-style per-shot velocity offsets, growth, or 10-projectile cap.
- Laser currently emits three simultaneously visible segments spaced 14 px apart, at speed 560, and marks them `pierce_always`. The source creates four segments, clears existing player projectiles, stages visibility/collision, and each segment blows up on its confirmed hit.
- Flare currently travels in a straight line at speed 380; the source uses the orbiting flare/hidden-center pair.
- The port assigns general `maxAge` values (0.9?1.3 seconds) to Bill shots. The inspected BillBullet source uses off-screen destruction and a 50 ms post-hit cleanup timer; it does not show these general age limits.
- Machine gun currently auto-fires from the held attack input at a 110 ms cooldown, but has no six-shot burst counter/50 ms reset behavior or source-equivalent projectile cap.

## Not yet established

- Exact hitbox dimensions and visual registration for each BillBullet MovieClip frame were not compared against extracted hit rectangles in this pass.
- The full effect of `DamageValue.dmgMult` on each enemy class was not traced, so damage normalization is intentionally not declared a mismatch here.
- Classic Mode's primary/secondary weapon swap and the Bill Rapid pickup progression require a separate end-to-end audit.
- Manual original-vs-port timing, projectile layering, collision, and audio comparison remains pending.

## Recommended correction order

1. Restore projectile lifecycle and source limits; implement machine-gun burst cadence and rapid-speed semantics.
2. Rebuild laser as four staged segments with projectile-clearing behavior and per-segment hit consumption.
3. Rebuild spread velocity offsets, muzzle placement, scale growth, and cap-aware partial volleys.
4. Rebuild flare's orbiting center/projectile pair.
5. Compare all eight aim directions, standing/crouching/jumping/falling muzzle offsets, hitboxes, enemy damage, brick interaction, and shot-hit audio in-browser.

No parity-complete claim should be made until the manual comparison matrix is recorded.


## Follow-up — 2026-12-28: six-shot burst boundary

The original `Bill.as` defines `MAX_M_SHOTS_BEFORE_DELAY = 6`. In `mGunTmrLsr()`, the counter is incremented for each of the first six shots; the next timer event starts `M_GUN_MAX_DEL_TMR`, whose duration is 50 ms, instead of creating a seventh projectile.

The web port's burst guard used `>= 7`, which admitted a seventh shot when the active-projectile cap did not block it. The guard now uses `>= 6`. A deterministic regression test fires six shots while freeing projectile slots between attempts, then verifies that the seventh attempt creates no projectile and starts the 50 ms delay.

This closes only the off-by-one burst boundary. Full cadence under held input, source timer scheduling, and manual original-versus-port acceptance remain separate verification items.
