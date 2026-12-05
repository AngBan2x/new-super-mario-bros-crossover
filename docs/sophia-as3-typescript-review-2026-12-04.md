# Sophia AS3 ↔ TypeScript review — 2026-12-04

## Scope and evidence

This pass inspected the original ActionScript sources and their TypeScript counterparts on `gpt/web-port`:

- `Sophia.as` ↔ `src/engine/sophia.ts`, `src/engine/physics.ts`, `src/engine/levels.ts`, `src/engine/combat.ts`
- `SophiaHoverBar.as` ↔ `getSophiaHoverBarFrame()` and the Sophia HUD renderer
- `SophiaBase.as` / `SophiaWheel.as` ↔ `getSophiaRenderPose()` and the character renderer
- `SophiaBullet.as` ↔ Sophia aim/rotation helpers and projectile update logic
- `Character.as` / `FlagPole.as` / `CastleFlag.as` ↔ level-clear and flagpole state handling

The original source files are versioned in this repository and were treated as the behavioral reference. This is a source-level review; it is not a claim of complete gameplay parity.

## Confirmed source contracts

| Area | Original AS3 contract | TypeScript mapping / status |
|---|---|---|
| Hover capacity and meter | `SophiaHoverBar.updateDisplay(n)` selects frame `n + 1`; the meter is positioned at (30, 100). | `getSophiaHoverBarFrame()` maps integer fuel 0–8 to frames 1–9. The clamp is equivalent for valid game state; no behavioral change justified. |
| Hover timing | Drain one unit every 300 ms; recharge one unit every 2000 ms. | Entity timers and physics loop use 0.3 s / 2 s intervals. Existing tests and previous audit cover core timing, but boundary/event-order coverage remains incomplete. |
| Wheel cadence | Wheel timer selects cadence based on tangential speed; water has separate cadence. | `getSophiaWheelFrameDelay()` has separate dry/water thresholds. Sprite registration and exact timer phase still require visual comparison. |
| Wall jump | Apply a 400 normal impulse and a 130 px normal segment while preserving tangential velocity. | `getSophiaWallJumpMotion()` preserves the tangent; geometry and collision paths need full four-orientation integration coverage. |
| Cannon aim | Muzzle position and sprite rotation depend on aim, surface orientation, and Sophia scale; Triple Missile retains launch orientation; Homing rotates toward target. | Dedicated helpers encode muzzle/rotation rules. Full collision/target reacquisition and frame-by-frame sprite comparison remain to be completed. |
| Pickup quantities | Triple Missile pickup +6; Homing Missile pickup +2. | Constants and pickup paths are present; modern/classic mode and cap behavior need systematic tests. |
| Ceiling landing | A solid landing ends the fixed jump segment and restores floor state. | The earlier correction clears jump targets/timers and vertical velocity; regression test added. |

## Confirmed correction already present

A ceiling-jump landing could convert Sophia's geometry to floor orientation while leaving the fixed jump segment active. That state was internally inconsistent and could preserve airborne displacement after contact. The landing path now clears the jump segment, target coordinates and start timer, marks the jump released, and zeros vertical velocity.

Regression: `finishSophiaCeilingJumpOnLanding` in `src/__tests__/physicsCollision.test.ts`.

## Review gaps: behaviors not yet proven by tests

These are coverage gaps, not assertions that the implementation is necessarily wrong:

1. **Surface contact matrix:** every transition between floor, left wall, ceiling and right wall, with normal/inverted probes, blocked corners, narrow gaps, platforms, invisible/revealed blocks, and each required upgrade combination.
2. **Jump interruption:** fixed jump segment interrupted by solid contact, platform contact, damage, water, hover activation, or a second surface; assert all target/timer/velocity fields.
3. **Input mapping:** simultaneous opposing inputs, direction change while aiming up, release order, focus loss, and wall/ceiling remapping. Include keyboard and gamepad snapshots.
4. **Hover timer phase:** partial timer progress across hover activation/deactivation, landing, water, star power, infinite-ammo mode, and game pause; verify no extra unit is drained or gained.
5. **Rendering lifecycle:** chassis/wheel frame phase, back-wheel one-frame lag, turn transition registration, aim-up 50 ms reposition steps, hover flame alternation, recolor isolation, and foreground HUD visibility.
6. **Projectile lifecycle:** normal/triple/homing muzzle origins on all four surfaces; target eligibility and reacquisition; inactive 2 s expiry; exact `HT_BRICK`/`HT_GROUND_NON_BRICK` registrations; enemy and interactive-block interactions; projectile clipping/transparent edges.
7. **Ammo lifecycle:** pickup quantities, maximum caps, random-drop selection, classic-upgrade conversion, weapon switching, and empty-ammo fallback.
8. **Goal sequence:** flagpole contact at multiple mast heights and from each surface/hover state; detach, slide, flag movement, delay, auto-walk, gravity restoration, and music transition.

## Corrections in this pass

### Homing missile deactivation — corrected source interpretation and fix

A second inspection of `SophiaBullet.as` together with `AnimatedObject.updateObj()` and `LevObj.updateLoc()` corrects the earlier interpretation in this document. `deactivateMissile()` sets `updateOffScreen=false`, not a global update freeze. On-screen `updateObj()` continues to run and `updateLoc()` integrates `nx += vx*dt; ny += vy*dt`; only off-screen updates are disabled. The 2,000 ms timer controls expiry, and `reactivateMissile()` restores active homing if a target becomes available.

The previous TypeScript implementation incorrectly kept the missile stationary throughout the inactive window. It now preserves the last velocity and continues integrating position while on-screen, and expires after the original two-second window. A separate collision-registration check confirmed that homing missiles remove `HT_BRICK` and never register `HT_GROUND_NON_BRICK`; therefore they pass through terrain in both active and inactive states. The port now skips tile collision for homing missiles.

Regression: the inactive-missile test now asserts retained velocity, cleared target, advancing timer, and on-screen coasting.

### Homing target selection — source quirk preserved

`SophiaBullet.getEnemyToTrack()` initializes `cDist` from the first eligible enemy but does not update it when a later enemy replaces the target. The chosen target is therefore the last eligible enemy whose distance is less than the first candidate's distance, not necessarily the nearest overall. The port now preserves this iteration-order behavior in both initial acquisition and reacquisition rather than silently correcting the original quirk.

Regression: a three-enemy case verifies that a later candidate can replace the true nearest target while remaining closer than the first candidate.

### Underwater movement — source comparison and correction

The original `Sophia.movePlayer()` contains vertical swim acceleration (`AY_WATER=900`), signed exponential drag, and a one-pixel neutral sink. This pass added the missing TypeScript `updateSophiaWaterMovement()` branch (commit `c96d90e`). A follow-up inspection refined the speed-cap behavior: `Sophia.enterWater()` assigns `VY_MAX_WATER=190` in normal water regardless of surface orientation, and assigns `MAX_SPEED_CLIMB_WATER=80` only while `cState == ST_CLIMB`. The port now uses `player.wallClinging` as the TypeScript representation of `cState == ST_CLIMB` for the 80 px/s exception and 190 px/s otherwise. `player.climbingVine` represents the distinct AS3 `ST_VINE` state and must not select the 80 px/s cap.

The integration tests account for update order: neutral sink and Down acceleration may affect the player before the delayed jump segment begins. Coverage verifies the normal-water cap (190), wall-climb cap (80), directional drag, neutral sink, and grounded/jump-rise exclusions. The previous report that water movement was absent, and the later claim that the 190 cap was wall-only, are both superseded by this source comparison.

### Triple Missile lifetime — source timer audit

`SophiaBullet` only creates `missileExpireTmr` when a homing missile is deactivated. Normal `SH_MISSILE` projectiles have no age-based expiry; they are removed by ground collision or the inherited off-screen lifecycle. The port previously removed them after the arbitrary `maxAge=2.8s`, which shortened their lifetime on long, unobstructed paths. The age-expiry check now excludes `sophia_missile`; a regression keeps an on-screen missile alive beyond 2.8 seconds while it continues moving.

The previous statement that inactive homing missiles freeze is superseded by the source-based correction above.


### Vertical wall transition matrix — coverage expansion

A further source comparison focused on the vertical branch of `Sophia.checkWallsForClimb()`. The original distinguishes normal (24 px) and inverted (8 px) probes, checks support and clearance separately, and chooses ceiling/floor transitions according to tangential direction. The TypeScript evaluator already models those branches; the previous tests concentrated mainly on left-wall/upward cases.

Added a geometry-derived regression matrix for both wall orientations and both vertical directions, covering normal and inverted corner transitions. The tests derive probe coordinates from the oriented SWF HRect instead of hard-coding a single wall side. This is a coverage improvement, not evidence of a newly discovered runtime defect; no physics behavior was changed in this slice.

Commit:
- `fc4580b` — test: make Sophia wall transition matrix geometry-driven.

## Verification status

- The prior regression commit `ed4cd7b` passed CI: 8 test files, 283 tests, TypeScript check and production build.
- That CI run validates `ed4cd7b`, not the current branch head.
- This pass used repository file inspection through the connected GitHub interface. A local checkout/dependency install was unavailable in this execution environment, so no local `bun run test`, `bun run lint`, or `bun run build` result is claimed here.
- The repository CI workflow runs all three commands on pushes to `gpt/web-port`; a fresh run on this report commit will be checked before reporting validation.

## Exit criteria

Do not claim 1:1 parity until each review gap has either (a) a source-backed implementation comparison plus deterministic regression coverage, or (b) an explicit manual acceptance result against the original game. Keep manual visual/audio/control checks distinct from automated CI evidence.


### Missile terrain registrations — collision matrix corrected

`Projectile` registers `HT_ENEMY` and `HT_BRICK` by default. `SophiaBullet` adds `HT_GROUND_NON_BRICK` and `HT_PLATFORM` only when `missile == false`. Thus:

- `SH_MISSILE` (Triple Missile) retains `HT_BRICK`, so it can hit interactive blocks, but it does not register ordinary ground/platform collisions.
- `SH_HOMING_MISSILE` removes `HT_BRICK` and, because it is a missile, never adds `HT_GROUND_NON_BRICK` or `HT_PLATFORM`; it collides with enemies but passes through all terrain, whether active or inactive.
- Basic/Hyper/Crusher shots register both brick and non-brick ground interactions and retain their separate impact behavior.

The port previously treated both missile kinds as terrain-colliding projectiles. It now checks only brick/qblock tiles for Triple Missiles and skips tile collision entirely for Homing Missiles. Regressions cover homing-vs-brick, homing-vs-ground, triple-vs-ground, and Triple Missile block damage/penetration.


### Facing and turn animation — held input versus key-down

`Sophia.movePlayer()` continuously synchronizes `scaleX`/`sophiaScaleX` from held tangential input, including while `cState == ST_CLIMB`; it returns only during `ST_WALL_TRANS`. The `pressLftBtn()`/`pressRhtBtn()` handlers are a separate path: they start `BASE_TURN_TMR` and set the turn clip only on a physical key-down edge, and only when the base is not already in the fully raised `up` pose. `pressUpBtn()` stops that timer.

The port had conflated these paths: it suppressed all facing updates while `wallClinging` and restarted the turn timer whenever held direction changed. It now updates facing from held tangential input during wall attachment, starts the turn timer only on a direction edge when the base permits it, and preserves the up-pose suppression. Side-wall blocking is currently approximated from the attached `left-wall`/`right-wall` orientation; the original `wallOnLeft`/`wallOnRight` are per-frame collision flags, so nearby independent side-obstacle cases remain an explicit parity test gap.


### Ground/air wheel state and damage response

A focused comparison of `Sophia.checkState()`, `checkWheelTmrDelay()`, `startWheelAnimation()`/`stopWheelAnimation()`, and `takeDamageStart()` found three concrete differences:

1. **Airborne wheel gating:** the original does not animate wheels merely because horizontal velocity remains. Outside `ST_CLIMB`/ground support, exactly one held tangential direction starts the wheel timer; no direction or opposing directions stop it and preserve the current frame. On the ground or while climbing, tangential velocity controls the animation through frictional deceleration. The port previously used residual speed in both cases. It now separates these rules and uses the original 45 ms airborne dry cadence.
2. **Water wheel phase:** the original has a separate two-frame back-wheel cycle in airborne water (60 ms at or below 130 speed, 30 ms above it); on-ground water movement returns to the normal ground wheel cycle. The port previously derived the water frame from global elapsed time and reset `walkFrame` on every water pose. The simulation now owns the wheel phase, freezes it on stop, advances it only under the matching input/state conditions, and the renderer reads that phase. The grounded-water path retains the ordinary four-frame cycle.
3. **Damage while airborne:** `Sophia.takeDamageStart()` applies the horizontal impulse whenever the vehicle is in the floor orientation, whether grounded or airborne; climbing, wall orientation, and wall-transition states detach instead. The port previously applied the impulse only when `onGround`. It now applies the source impulse in floor orientation and detaches on wall-transition interruption as well.

The original damage path calls `startReplaceColor()` and ends the no-damage period after 1,250 ms; it does not use the generic whole-sprite visibility flicker used by other characters. The port now keeps Sophia visible and selects the PowerUp palette variant during that window. **Remaining visual gap:** AS3 cycles the `palettePowerUp` rows through `flash()`; the current sprite palette interface exposes only a variant column, so the port currently shows the first PowerUp variant rather than reproducing the full row-by-row flash sequence. Do not treat damage recolor as 1:1 yet.

Regression coverage added for ground wheel motion during residual deceleration, airborne frame freeze after release, airborne animation while one direction is held, slow airborne water cadence, and airborne damage knockback. The full local suite passes: 8 test files, 326/326 tests; `npm run lint` (TypeScript), `npm run build`, and `git diff --check` also pass. The uncommitted vine work is not covered by a dedicated parity test matrix yet.


### Hover flame cadence — timer phase instead of global render time

`Sophia.wheelTmrHandler()` alternates `hoverBigFlame`/`hoverSmallFlame` through `WHEEL_TMR` at `DEL_HOVER_FLAME=25 ms`, after the 60 ms `hoverTrans` entry has completed. The previous port derived the flame label from `elapsedTime`, so its phase depended on when the global game clock started rather than when Sophia entered hover; it also could advance during the transition.

The simulation now owns `sophiaHoverFlameTimer` and `sophiaHoverFlameFrame`. The timer starts with the first/repeated hover engagement, advances only for the portion of a simulation step after `hoverTrans`, toggles at 25 ms, and stops on release/deactivation. Rendering reads the stored frame rather than deriving it from global elapsed time.

Regression: transition pause plus two consecutive 25 ms flame toggles; renderer test confirms elapsed time cannot change the selected flame frame. The full local suite now passes: 8 files, 327/327 tests; `npm run lint`, `npm run build`, and `git diff --check` pass.


### Death-state duration

`Sophia.as` declares both `DIE_TMR_DEL_NORMAL` and `DIE_TMR_DEL_PIT` as 2,500 ms. The port used a shared 2,000 ms death timer for every character, shortening Sophia's normal and pit-death sequences by 500 ms. Sophia now uses 2.5 seconds while other characters retain their existing duration. Regression coverage checks both normal death and forced/pit death paths. Full validation after this change: 8 files, 328/328 tests, TypeScript lint, production build, and `git diff --check` all pass; GitHub Actions for `a0757ca` also completed successfully.


### Airborne wheel animation with zero instantaneous speed

A final edge-case comparison found that the original airborne gate is purely input-driven: while exactly one tangential direction is held, `startWheelAnimation()` keeps `WHEEL_TMR` active at 45 ms in dry air (or at the water cadence). The timer is not gated again by `vx`/`vy`. A wall/block collision can therefore leave the instantaneous tangential speed at zero without stopping the airborne wheel animation. The port had a second `wheelSpeed > 0` condition after its input gate, incorrectly suppressing that frame progression.

The wheel-eligibility rule is now explicit and shared: on a surface it depends on tangential speed (including frictional residual motion); in the air it depends on one held tangential direction and a non-engaged hover. The wheel timer advances in the airborne zero-speed case using the correct dry/water delay. Unit regressions cover zero-speed held input, released/opposing input, hover suppression, and the distinct surface rule. Full suite: 8 files, 330/330 tests; TypeScript lint, production build, and `git diff --check` pass.


### Underwater jump-rise wheel cadence

`SophiaWheel.checkFrame()` allows the normal wheel cycle while `!classic && jumpRise`; `Sophia.checkState()` switches to `WATER_1/WATER_2` only in classic mode or after `jumpRise` ends. `checkWheelTmrDelay()` selects 100/70/45 ms from tangential speed for the normal wheel labels, while the special water labels use 60/30 ms around the 130px/s threshold. The port had selected the 60/30 ms branch for every airborne underwater state. It now selects the normal speed-based delay during modern jump-rise and the water delay only when the water-wheel state is active. A regression uses an intermediate speed and a 60ms step to distinguish the original 70ms normal cadence from the water 60ms cadence. Full suite: 8 files, 331/331 tests; lint, build, and diff check pass.


### Damage recolor animation

`Character.startReplaceColor()` only enables recoloring; the actual palette is advanced by `Character.update()` when `flashAnimTmr` fires. `ANIM_FAST_TMR` is 1000/30 ms. `Character.flash()` increments `flashCtr`, uses `palettePowerUp` (or `paletteStar` when star power is active), and selects `rowOfs + flashCtr` with `rowOfs=1` and a ten-row wrap. The Sophia palette bitmap is 264px wide, i.e. eleven 24px palette columns including the base column; the TypeScript palette mapper already supports the ten variant columns. The renderer now derives the selected column from elapsed invulnerability time, leaves the base palette before the first 30Hz tick, cycles 2…10…1, and preserves Star priority. Unit tests cover the sequence and wrap-around. A separate integration regression confirms airborne wheel animation survives a wall collision that sets tangential velocity to zero while the direction remains held.


### Death sequence: normal/lava/time-out versus pit

`Character.initiateDeath()` zeros `vx` and `vy`, then selects normal or pit death based on `_fellInPit`. `Sophia.initiateNormalDeath()` stops updates/animation/hits, adds `SophiaExplosion(this)`, hides Sophia, and starts the 2500ms timer. `Sophia.initiatePitDeath()` sets the same 2500ms timer and plays the dedicated death cue; it does not spawn the player explosion. Since lava and timeout do not set `_fellInPit`, they follow the normal explosion route.

The port had conflated all `forceKill` cases and applied a generic `vy=-520` death arc, moving Sophia during the 2.5s wait. The physics API now distinguishes `pitDeath` from forced damage bypass; Sophia's velocity remains zero and the dead-state update advances only the timer. Normal forced deaths (including lava/time-out) spawn the player explosion; pit deaths do not. Tests verify the two branches, stationary position, zero velocity, and 2500ms duration. The two temporary failures in the vine WIP were subsequently resolved in the vine section below; the full suite now passes 339/339 tests, with TypeScript lint and production build passing.


### Vine attachment and Sophia vine pose

Source comparison: `Vine.riseSpeed` is 60 px/s; the stage-bottom vine targets five tiles of growth. `Character.climbVineStarter()` positions the player at the stage bottom, `checkVinePosition()` clamps the feet to `GLOB_STG_BOT - 2*TILE_SIZE`, and `checkVineBtns()` moves at `VINE_CLIMB_SPEED=130` while directional input is held. `hitPickup()` attaches when the player's bottom reaches `vine.yStart`; `getOffVine()` requires the horizontal exit intent after releasing and pressing a direction. The port now models these gates, keeps gravity disabled while attached, ignores jump, hides the player during stage-vine growth, and auto-climbs after the stage vine finishes. Vine destinations invoke the area-transfer callback once the player's feet cross the top boundary.

Sophia's `getOnVine()` resets its parts and wheel frames. `checkVinePosition()` sets base position (11,-19), front wheel (7,-35), rear wheel (7,-3), and rotates all three subclips -90°. The TypeScript renderer now supports per-subclip rotation overrides and applies the exact offsets relative to the main Sophia clip's source positions; the wheels remain at the stopped start/roll-4 frames while attached. Regression tests cover stage growth/auto-climb, exact 130 px/s displacement, release stop, horizontal exit, destination transfer, and jump/hover suppression. The full suite passes 339/339 tests across eight files; TypeScript lint and production build pass.

Remaining source-parity checks: global `GS_WATCH` input/camera locking for cross-area vines, exact climb-cycle timing for non-Sophia characters, and manual visual verification of the vine pose and area transition.


### Grounded aiming, chassis bounce, and jump-apex wheel pose

`Sophia.sophiaPressUpBtn()` starts `MOVE_PARTS_TMR` and sets the base clip to `DIAG` immediately. `sophiaRelUpBtn()` does the same when releasing from `UP`. The chassis/wheel positions then move in 50ms timer steps (base 4px, each wheel 2px); a short tap that is released before the first timer event still displays DIAG until that event returns it to HORZ. The port previously inferred the clip label only from the interpolated position, delaying DIAG on press/release. It now tracks timer-active state separately from pose progress, including release from the fully raised pose and a short press/release before the first tick. Aim-pose timers are suspended during vine climbing and reset on vine entry.

`Sophia.checkState()` raises the wheels as soon as `vy >= 0` on the floor, even if the fixed `jumpRise` segment flag remains true; wheel pose now follows vertical velocity at the apex. `baseVertTmrHandler()` toggles the chassis only at exact `BASE_DEF_Y` or `BASE_UP_DEF_Y`, leaving intermediate DIAG positions unchanged; the port gates periodic bounce on progress endpoints. Water movement uses the actual state cap: 190px/s normally and 80px/s in `ST_CLIMB`. Although `enterWater()` assigns `GRAVITY_WATER=400`, `checkState()` keeps `defyGrav=true` during swimming, so `gravityPull()` does not apply; `movePlayer()` instead uses `AY_WATER=900` for up/down input, water friction when neutral, and `WATER_FALL_SPEED=1` px/update for neutral drift. The port preserves that buoyancy and caps by attached-state geometry rather than a legacy wall boolean. Added regressions cover immediate DIAG, short taps, release from UP, wheel pose at apex, base-bounce eligibility, swim acceleration/drift, and both water caps. Full suite: 8 files, 344/344 passing; TypeScript, production build, and diff checks pass.


The water movement/cap correction was isolated in commit `5540908` after a separate full-suite, TypeScript, and production-build validation. It derives the 190/80px/s cap from Sophia's actual support orientation and runs `updateSophiaWaterMovement()` before the generic gravity stage. Sophia's water gravity stage remains disabled, as in the source: `setJumpRise()` and `checkState()` keep `defyGrav=true` while swimming, so the assigned `GRAVITY_WATER=400` does not reach `gravityPull()`.


### Wall/ceiling jump wheel pose and fall offset

`Sophia.moveWheelsDown()` lowers both wheels at jump start, but `Sophia.checkState()` only calls `moveWheelsUp()` at `vy >= 0` when `rotation == ROT_WALL_BOT`. Thus floor jumps raise the wheels at the apex, whereas side-wall and ceiling jumps keep them lowered until the next supported state. The renderer now uses the persistent surface orientation/support to distinguish those cases. `moveWheelsUp()` also adds `BASE_VERT_OFS_FALL` to the chassis only when its Y coordinate is exactly `BASE_DEF_Y`; the port now suppresses the +2px offset for `UP` and intermediate `DIAG` poses. Tests cover wall/ceiling jumps, reattachment, and falling while aiming up/diagonal.


Validation for the wall/ceiling jump and fall-offset refinements: full suite 8/8 files, 346/346 tests; focused Sophia/physics tests 292/292; TypeScript check and production build pass. Build retains the existing main-chunk warning (~502 kB versus the 500 kB threshold).


### Wall-transition wheel/timer reset and orientation-specific jump pose

`Sophia.wallTransStart()` stops `WHEEL_TMR`, calls `setUpWheelsForLand()` (front wheel at `start`, rear at the preceding frame), and repurposes `BASE_VERT_TMR` as the 25ms 8/9-frame transition timer. The port now resets `walkFrame`, wheel timer, and base/landing bounce timers at transition start, while preserving the current chassis offset. Tests seed non-default animation/timer state and verify it is cleared.

`Sophia.checkState()` only calls `moveWheelsUp()` for `ROT_WALL_BOT` (floor). Side-wall and ceiling jumps keep wheels down even after vertical velocity becomes nonnegative. `moveWheelsUp()` applies `BASE_VERT_OFS_FALL` to the chassis only when the base is at `BASE_DEF_Y`; it does not shift an already raised `UP`/intermediate `DIAG` pose. The renderer now uses the surface orientation and exact base pose to select wheel and fall offsets.


### Ground-stop behavior of BASE_VERT_TMR

`Sophia.checkState()` has three distinct timer paths. While moving on a surface, `BASE_VERT_TMR` keeps toggling. When tangential speed reaches zero, it stops immediately only if the base is already at the bounce coordinate; if it is at the neutral coordinate, the timer remains active for one more event, which produces a final bounce before the next `checkState()` stops it. When airborne, the timer is stopped immediately. The raised `UP` bounce has the additional `sophiaUpBtn` condition. The port now tracks the timer's active state separately from its elapsed phase and reproduces these stop conditions. Integration regressions cover the final neutral tick, immediate stop from the bounce pose, and immediate stop on becoming airborne. Full suite: 8 files, 349/349 passing; TypeScript and production build pass.


### Direction change on the UP-to-DIAG release edge

`Sophia.sophiaRelUpBtn()` changes the base clip to `DIAG` immediately when releasing from `UP`, while `MOVE_PARTS_TMR` still has to return the chassis to horizontal. A left/right press on that same update is therefore allowed to start `BASE_TURN_TMR` (`sophiaPressLftBtn()`/`sophiaPressRhtBtn()` only reject the actual `UP` label). The port previously blocked it while `aimUpProgress` remained 1 for the first 50ms. It now recognizes the release edge and starts the turn timer, while `getSophiaRenderPose()` keeps DIAG in priority until the move-parts transition finishes. Integration regression covers simultaneous UP release and direction press.


Validation after the UP-release turn-edge correction: full suite 8 files, 350/350 tests; TypeScript and production build pass. Vite reports the existing main bundle at 502.61 kB, slightly above the 500 kB warning threshold.


### Timers that continue during ST_WALL_TRANS and held-input replay

`wallTransStart()` stops `WHEEL_TMR` and repurposes `BASE_VERT_TMR`, but does not stop `MOVE_PARTS_TMR`, `BASE_TURN_TMR`, `noDamageTmr`, or `starPwrTmr`. The port's transition early-return previously froze these independent timers. It now continues aim-pose progression, turn, invulnerability, star, and shot timers while suppressing ordinary movement and wheel animation.

`wallTransEnd()` calls `attachToWall()` followed by `setSophiaDirBtns()`, which releases and re-presses the currently held directions after the new orientation is installed. The port resets aim/turn pose, preserves `baseVertOfs` through `resetAllParts()`, and marks held input for one-frame re-synchronization. Regressions cover continued timers, input release during transition, reapplication of held directions, and retained chassis fall offset.


### Input and child-timer behavior across wall transitions

The source input callbacks ignore new presses while `cState == ST_WALL_TRANS`, but release callbacks still invoke `sophiaRel*Btn()`. Thus an already-running `MOVE_PARTS_TMR` continues, and releasing its held direction can reverse the chassis pose during the transfer; a new press cannot arm a new pose. `BASE_TURN_TMR` and invulnerability timers also continue independently while normal movement is suspended. On completion, `attachToWall()` calls `resetAllParts()`, stops `BASE_VERT_TMR`, sets the base to `HORZ`, and then `setSophiaDirBtns()` releases/re-presses held inputs under the new orientation. The port now preserves the current base offset during the transition, resets pose/bounce/turn state on completion, ignores new directional press edges while allowing releases, and re-synchronizes held controls once after the orientation changes. Regressions cover each transition edge.


Validation for wall-transition input/timer parity: 8 test files, 353/353 tests passing; TypeScript, production build, and `git diff --check` pass. Main bundle is 503.42 kB (148.62 kB gzip), retaining Vite's >500 kB warning.


### Sprite-manifest cross-check for grounded turn/wheel frames

The extracted `public/assets/extracted/sprites-manifest.json` independently confirms the `SophiaBase` timeline: frame 1 `horz`, frame 2 `turnStart`, frame 3 `turn-2`, frame 4 `turnEnd`, frame 5 `diag`, frame 6 `up`, frame 7 `open`. `SophiaBase.checkFrame()` returns to `horz` as soon as `turnEnd` is reached, so only the first two turn frames are visible; the port's 60ms + 60ms mapping is consistent with `BASE_TURN_TMR` (two 60ms cycles). The same manifest confirms both wheel clips have the 11 expected labels (`start`, `roll-1`, `roll-3`, `roll-4`, `end`, water/hover frames); the rear wheel starts one frame behind the front via `setUpWheelsForLand()`.


### BASE_VERT_OFS_FALL in hover and attached poses

`moveWheelsUp()` sets `baseVertOfs=2` whenever `onGround` is false. `checkState()` calls it not only for descending floor jumps but also from `ST_CLIMB` when wheel Y or `baseVertOfs` is not at its expected value. Thus attached wall/ceiling poses can carry the +2px chassis offset; airborne side-wall/ceiling jumps keep it at zero because `moveWheelsUp()` is gated by `rotation == ROT_WALL_BOT`. `moveWheelsUp()` only changes the chassis Y when its current Y is exactly `BASE_DEF_Y`, so UP/DIAG poses do not receive the +2px. The port had hard-coded +2px in all hover poses and omitted the fall offset during hover exit. The render pose now shares the actual offset calculation across hover, hover exit, and normal states, including periodic bounce stacking on the offset. Focused `sophia.test.ts`: 130/130 passing; full suite/build pending.


Validation for the corrected hover/fall chassis offset: full suite 8/8 files, 354/354 passing; TypeScript and production build pass. Bundle is 503.38 kB (148.63 kB gzip), with Vite's existing size warning. GitHub Actions for `662fe68` passed; this hover correction is the next local commit.


### Wall/ceiling detachment and transition destination matrix

Rechecked `Sophia.detachFromWall()` against `detachSophiaFromSurface()`. The original shifts the registration point by half the HRect width/height on side walls, by the full HRect height on the ceiling, and only flips logical `scaleX` when `revScaleX` is active on a non-vertical (ceiling) pose. A right-wall pose may have `revScaleX=true`, but because it is vertical the logical facing must remain unchanged when detaching; the TypeScript branch already does this by limiting the facing flip to the non-vertical branch. Added a regression for right-wall detach with `reverseScaleX=true`, asserting the +/−19px X snap, +15.5px Y snap, unchanged logical facing, and airborne support state.

Expanded the `planSophiaWallTransition()` regression table to cover normal and inverted destinations across floor/ceiling to both side walls and both side walls to floor/ceiling. One newly written expected coordinate was initially wrong; direct comparison with `wallTransStart()` showed ceiling-to-right-wall inverted uses `gBot - CLIMB_INVERTED_OFS` (120px for the fixture), and the fixture was corrected. No runtime physics change was justified by this pass.

Validation: full suite 8 files, 362/362 tests; `npm run lint` (tsc --noEmit), production build, and `git diff --check` pass. Production bundle remains 503.38 kB and triggers Vite's existing >500 kB advisory.


### Ceiling-transition viewport guard

`Sophia.wallTransStart()` rejects `WALL_TOP_STR` when the target ground's bottom equals `GLOB_STG_BOT` or its transformed right edge exceeds `GLOB_STG_RHT`. `Level.as` sets these to screen height/width; `renderer.ts` translates world geometry by `(-cameraX, -cameraY)`. The port now exposes `canSophiaTransitionToCeilingWithinViewport()` and applies it to both grid-ground and moving-platform transition startup. It rejects `ground.bottom === SCREEN_HEIGHT` and `ground.right - cameraX > SCREEN_WIDTH`, preserving equality at the right edge and accounting for horizontal camera scrolling. Regressions cover bottom-edge rejection, right-edge rejection, exact-edge acceptance after camera movement, and in-bounds targets.

### Facing al terminar cambios de superficie: dos callbacks distintos

La auditoría de `scaleX`, `sophiaScaleX` y `revScaleX` exige no mezclar `activateAttachToWall()` con `wallTransEnd()`:

- **Adherencia inmediata (`activateAttachToWall`)**: `attachToWall()` reconstruye `sophiaScaleX` con el `revScaleX` destino y el callback invierte `scaleX`/`sophiaScaleX` una segunda vez. En los destinos inmediatos permitidos (suelo→techo y pared izquierda↔pared derecha), el facing lógico final se conserva.
- **Transición temporizada (`wallTransEnd`)**: no ejecuta la inversión extra. `attachToWall()` interpreta el `scaleX` de display conservado desde la superficie origen y aplica el `revScaleX` destino. Por eso `sophiaScaleX` final es `facingOrigen × signo(reverseOrigen) × signo(reverseDestino)`.

`attachSophiaToSurfaceImmediately()` conserva ahora el facing lógico y lo sincroniza con `facing`; `finishSophiaWallTransitionOffset()` aplica la fórmula de la ruta temporizada. Las pruebas cubren las ocho transiciones adyacentes válidas con facing inicial positivo y negativo, y ambas direcciones de adherencia inmediata entre paredes. Implementación: `e762c04`; documentación complementaria: `e840281`.
