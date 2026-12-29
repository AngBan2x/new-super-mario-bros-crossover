# Mega Man weapon projectile animation parity — 2026-12-28

## Verified original ActionScript

The repository's original ActionScript sources provide the missing runtime timers and lifecycle; the frame labels alone were insufficient.

Sources inspected:

- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/data/AnimationTimers.as`
- `src/com/smbc/main/LevObj.as`

### Metal Blade

- `determineShotType()` calls `gotoAndStop(FL_METAL_BLADE_START)`.
- It sets `mainAnimTmr = AnimationTimers.ANIM_MODERATE_TMR`.
- `AnimationTimers.DEL_MODERATE = 75` ms.
- `checkFrame()` loops to `metalBladeStart` when the frame passes `metalBladeEnd`.
- Original animation therefore alternates the two inclusive labeled frames at 75 ms per frame (about 13.33 fps), not 24 or 30 fps.
- It has `PR_PASSTHROUGH_DEFEAT`; its non-piercing contact handler reverses horizontal velocity and applies the source upward deflection rather than treating the animation as a one-hit visual.

### Screw Crusher

- `determineShotType()` starts at `screwCrusherStart` and sets `mainAnimTmr = AnimationTimers.ANIM_MODERATE_TMR`.
- `DEL_MODERATE` is 75 ms.
- `checkFrame()` loops to `screwCrusherStart` after `screwCrusherEnd`.
- Its animation also alternates the two inclusive labeled frames at 75 ms per frame.
- The source applies gravity 1500, uses the dedicated Screw Crusher trajectory setup, and its non-piercing contact handler reverses horizontal velocity and applies `VY_DEFLECT = 350`. These movement/contact constants remain separately tracked from this rendering correction.

### Flame Blast

- Initial state: `flameBlastBullet`, `stopAnim = true`, gravity 1300, horizontal speed 450; bullet and burst damage are both 350 source units.
- `accurateAnimTmr = new GameLoopTimer(AnimationTimers.DEL_MIN_FAST)`; `DEL_MIN_FAST = 50` ms.
- `LevObj.initiate()` assigns a `CustomTimer` accurate animation timer as `mainAnimTmr` and routes its ticks through `animate()` and `checkFrame()`.
- On a valid ground contact (`!(ground is Brick) || Brick(ground).item`), `flameBlastExplode()` clears the hit de-duplication dictionaries, stops movement, starts `flameBlastFlameStart`, disables further non-brick/platform ground contacts, and changes damage to `MEGA_MAN_FLAME_BLAST_FLAME` (350 source units). It anchors to the surface and rotates 0°/180°/90°/270° for floor/ceiling/left/right contacts.
- Before the burst, enemy contact reverses the bullet's horizontal velocity. The burst persists on enemy contact; source hit dictionaries prevent repeat damage while an enemy remains overlapped and permit a new hit after separation.
- `checkFrame()` destroys the projectile immediately after `flameBlastFlameEnd`.
- The burst spans 15 inclusive frames and uses the continuing 50 ms accurate timer: 750 ms total. It is not a looping animation.
- A non-item Brick contact does not enter `flameBlastExplode()`; it applies the block hit and reverses the bullet. An item-bearing Brick does enter the burst. The runtime checks `TileData.item` for both `brick` and `qblock`.

## Port changes

Commit `4809c71`:

- Metal Blade now loops its two original labeled frames at 75 ms.
- Screw Crusher now loops its two original labeled frames at 75 ms.
- Flame Blast uses the source 450 px/s speed and 1300 px/s² gravity, retains its bullet frame until a qualifying terrain impact, then anchors and orients the 15-frame burst on the contacted surface at 50 ms and is removed at the source duration.
- Bullet-to-enemy contact reverses direction; burst-to-enemy contact does not consume the projectile. Active overlap tracking permits repeat hits only after separation.
- Both bullet and burst use the source 350 damage units (3.5 in the port's 100-unit scale).
- Flame Blast's source burst state and elapsed time are explicit projectile fields, keeping rendering independent of generic projectile age.
- Added focused frame-cadence and missing-manifest fallback tests.

## Scope limits

The Flame Blast contact path now covers source bullet motion, block/non-block contact distinction, four-sided burst anchoring/orientation, and enemy-contact lifecycle. A pixel-for-pixel runtime comparison against the original executable is still required to certify visual registration; automated tests verify the collision-side mapping and timing.

No proprietary media payloads were added.

## Follow-up closure — Flame Blast contact parity

- Ground contact resolves the source side and uses the source edge registration: floor top, ceiling bottom, contacted wall edge. The flame clip rotates 0°/180°/90°/270° respectively.
- Ordinary/used bricks are hit and reverse the bullet; item-bearing blocks trigger the burst. Other ground surfaces trigger the burst.
- Enemy contact reverses the travelling bullet. The stationary burst persists through enemy contact and tracks only currently overlapping enemies, allowing a later hit after separation.
- Source flight constants (450 speed, 1300 gravity), source 350 damage units, 50 ms frame cadence, and 750 ms burst lifetime are represented in the port.
- Focused tests cover each contact orientation and the item/non-item block trigger predicate.


## Follow-up correction — block contact de-duplication

- The travelling Flame Blast now tracks the ordinary Brick/ItemBlock tiles it overlaps during each update.
- It applies a block hit and reverses only on first contact; continued overlap does not repeatedly add Brick damage or re-trigger an ItemBlock bump. The ledger clears when no block remains overlapped, allowing a later, distinct contact.
- This mirrors the source contact-dictionary behavior. Regression tests cover persistent overlap, separation, and a distinct adjacent block.


## Screw Crusher trajectory/contact parity correction

- The original `screwCrusher()` starts at `megaMan.hMidX + 48 * scaleX`, `megaMan.hMidY`, with horizontal velocity `450 / 3 * scaleX` and vertical velocity `-450 * 1.25`.
- The original projectile uses gravity `1500`, source damage `MEGA_MAN_SCREW_CRUSHER = 175`, and `attackObjNonPiercing()` reverses horizontal velocity, sets vertical velocity to `-350`, and sets `stopHit = true`.
- The port now maps gravity to its 1200 px/s² base (`gravityScale = 1.25`), converts source damage to 1.75, and stops further contacts after a deflection.
- Brick and ItemBlock contacts use the source projectile hit path and deflect once; ordinary non-Brick terrain does not consume Screw Crusher.
- Enemy contacts consume the projectile when the target accepts the default pierce property; targets with positive pierce resistance deflect it, following the port's existing resistance convention.
- Regression tests cover both facing directions and the deflection impulse.


## Metal Blade source launch and contact correction

- `metalBladeSetDir()` launches from `megaMan.hMidX/hMidY`, not the generic muzzle offset.
- Up/Down selects vertical speed ±450; horizontal input or no vertical input sets horizontal speed to `450 * scaleX`. Diagonal vectors are multiplied by 0.75.
- Source damage is `MEGA_MAN_METAL_BLADE = 150`, normalized to 1.5 in the port. The source property is `PR_PASSTHROUGH_DEFEAT`, not always-piercing.
- Metal Blade now uses `pierce_on_defeat`: it survives a lethal enemy hit but is consumed by a surviving susceptible enemy. A target that rejects the default pierce property deflects it once with `vx = -vx`, `vy = -350`, and stop-hit behavior.
- Brick and ItemBlock contacts hit the block and deflect the blade; ordinary non-Brick terrain does not consume it.
- Regression tests cover center origin, vertical/horizontal/diagonal vectors, facing, damage, and the shared pierce-resistance decision.


## Magma Bazooka charged-shot passthrough correction

- The original `magmaBazookaCharge()` adds `PR_PASSTHROUGH_DEFEAT`; the normal `magmaBazooka()` does not.
- The charged volley now maps to `pierce_on_defeat`, while the normal volley remains non-piercing. Damage and three-direction launch values were already source-matched.
- Regression tests assert the distinct normal/charged projectile properties.


## Water Shield source orbit/contact parity correction

- The original `createWaterShield()` creates eight orbs with a 45 px radius, 4 rad/s rotation, and direction inherited from Mega Man/Bass facing. Facing left offsets each starting angle by `-PI`.
- Orbs whose initial angle is positive begin hidden and `stopHit=true`; they continue rotating and become visible/hittable at the source threshold (`angle >= 2PI` when facing right, `angle <= -PI` when facing left).
- Source damage is `MEGA_MAN_WATER_SHIELD = 275`, normalized to 2.75 HP. The projectile has the base `PR_PIERCE_AGG` property, not `PR_PASSTHROUGH_ALWAYS`; an orb is consumed on its first eligible enemy contact.
- Activating Water Shield again does not create another set or debit energy while orbs remain. If any orb is still hidden, the source cancels expansion; once all remaining orbs are visible, the second activation anchors their center and expands the radius by 5 px per source frame (120 px/s at 24 fps), after which they are destroyed when leaving the viewport.
- The port now reproduces these count, registration, rotation, visibility, contact, reactivation, and expansion rules. Regression tests cover both facing directions, staged visibility, and expansion energy behavior.


## Hard Knuckle collision-window and lifetime correction

- The source constructor sets `stopHit=true` during `hardKnuckleAppearStart`; `hardKnuckleActivate()` changes to the active label and clears `stopHit` only after the appearance clip ends. The port now explicitly blocks enemy contacts during its 5 × 32 ms (160 ms) appearance window and enables contacts on activation.
- The source `Projectile` constructor defaults `destroyOffScreen=true`. Hard Knuckle does not set a finite lifetime. Removed the port's arbitrary 1.76-second expiry; it now remains active until it leaves the viewport, where it is cleaned up.
- Added regression coverage for no damage during appearance, contact activation at 160 ms, and viewport-only lifetime cleanup.
- The source damage is `MEGA_MAN_HARD_KNUCKLE = 800` (8 HP after port normalization); source `PR_PIERCE_AGG` strength is 10, matching the port's current `pierceStrength: 10`.


## Hard Knuckle resistant-enemy contact

- The source projectile carries `PR_PIERCE_AGG` strength 10. A target that rejects this property routes to `MegaManProjectile.attackObjNonPiercing()`; Hard Knuckle has no special branch there, so it is neither reversed nor destroyed.
- The port now preserves the projectile after a resistant contact while recording the enemy in `hitIds`, matching the source hit dictionary and allowing it to continue to later susceptible targets. The existing generic consume path remains for susceptible targets.
- Added a regression with a resistance-11 target followed by a susceptible target at the same contact position.


## Metal Blade and Screw Crusher off-screen lifetime parity

- Both source constructors inherit `Projectile.destroyOffScreen=true`; neither `metalBladeSetDir()` nor `screwCrusher()` assigns a finite lifetime or disables off-screen destruction.
- Removed the port's arbitrary 1.5 s Metal Blade and 1.6 s Screw Crusher expiries. They now remain active until leaving the viewport, with all four viewport edges checked.
- Added parameterized regression coverage for remaining active beyond the old expiry and being removed after leaving the viewport.


### Follow-up correction — Metal Blade spawn path

- The first lifetime patch updated the shared Flame Blast/Hard Knuckle/Screw Crusher branch but missed Metal Blade's dedicated spawn branch, which still assigned `maxAge: 1.5`.
- Updated the Metal Blade spawn to use the same no-age-expiry policy. The regression test exposed this omission before CI completion.


## Magma Bazooka normal/charged lifetime parity

- Both `magmaBazooka()` and `magmaBazookaCharge()` inherit the base `Projectile.destroyOffScreen=true` behavior and do not assign an age-based timeout.
- Removed the port's arbitrary 1.6-second expiry for all three normal and charged volley projectiles. They now persist until leaving any viewport edge.
- Added regression coverage for both volley variants, including their three-projectile count and off-screen cleanup.


## Mega Man/Bass base projectile lifetime parity

- `Projectile()` sets `destroyOffScreen=true` for player projectiles. Mega Buster, Bass Buster, weak/full charge shots and Pharaoh Shot do not override it or assign a finite age timeout.
- Removed the port's arbitrary 1.0–1.6 second lifetimes for those projectiles. They now use viewport cleanup; the attached Pharaoh Balloon is exempt from age expiry and remains attached until its source release/contact lifecycle changes it.
- Added regression coverage for all five travelling projectile kinds and an attached Pharaoh Balloon surviving beyond the previous 30-second timeout.


## Mega Buster, Bass Buster and Pharaoh Shot resistant-target deflection

- Source `MegaManProjectile.attackObjNonPiercing()` includes `TYPE_MEGA_BUSTER`, `TYPE_BASS_BUSTER` and `TYPE_PHARAOH_SHOT`: it reverses horizontal velocity, sets vertical velocity to `-VY_DEFLECT` (−350), and sets `stopHit=true`. If horizontal velocity is zero, it chooses ±450 according to the projectile/enemy relative position.
- The port now applies that exact contact response when target pierce resistance exceeds the projectile's strength. The projectile remains in flight but no longer registers additional hits after deflection.
- Added parameterized regression coverage for all three projectile kinds, including unchanged resistant-enemy health and post-deflection hit suppression.
