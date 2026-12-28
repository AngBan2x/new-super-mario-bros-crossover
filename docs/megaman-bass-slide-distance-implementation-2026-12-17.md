# Mega Man / Bass slide distance correction — 2026-12-17

## Scope

Correct the measurable horizontal slide contract used by Mega Man and Bass. This is a focused movement slice, not a claim of complete slide or Charge Kick parity.

## Original-source contract

Inspected `src/com/smbc/characters/base/MegaManBase.as`:

- `SLIDE_SPEED = 300` px/s.
- `TOT_SLIDE_DIST = 125` px.
- `SLIDE_SPEED_WATER = slideSpeed` and `TOT_SLIDE_DIST_WATER = TOT_SLIDE_DIST`: water does not change the slide's speed or travel distance.
- `slide()` records `slideStartX` and `slideEndX` from the player's starting X and facing direction, sets horizontal velocity to ±300, then enters `ST_SLIDE`.
- The source exits slide on reaching the end coordinate, moving back past the start, or hitting a wall (subject to its `ceilingAboveSlide` handling).
- `skinDisableSlide` is true for Mega Man source skins 16, 17, 25 and 26, and Bass source skins 7 and 8. A disabled skin only slides when Charge Kick is the primary weapon or the active secondary and at least 4 energy is available; otherwise Down+Jump falls through to the normal jump.

## Port correction

- Replaced the previous 320 px/s and 340 ms approximation with the source 300 px/s and 125 px contract.
- Added an explicit `slideEndX` and locked `slideDirection`; the port clamps the final movement to the source endpoint rather than allowing frame-step overshoot.
- Keeps the slide active based on remaining distance, not a fixed duration. It ends early when horizontal collision stops velocity.
- Uses the same speed/distance while `player.inWater` is true.
- Prevents retriggering a second slide before the current one ends and prevents starting a slide while carrying the Super Arm brick.
- Resolves curated skins through `sourceSkinNum` and applies the source slide-disabled skin set. An active primary or secondary Charge Kick with at least 4 energy enables the slide on those skins.

## Regression coverage

Added to `src/__tests__/physicsCollision.test.ts`:

- Mega Man and Bass each travel exactly 125 px at 300 px/s, including the water-state case.
- Left-facing slide travels exactly 125 px in the opposite direction.
- All six source slide-disabled skin IDs jump without Charge Kick; funded primary/secondary Charge Kick enables the slide, while an underfunded slot does not.
- Tests advance at 50 ms steps to verify the endpoint clamp is independent of a 60 fps-only timer assumption.

## Verification

- Focused `physicsCollision.test.ts`: 346/346 passed after adding slide-distance and skin-restriction cases.
- Full `bun run test`: **803/803 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; Vite retains the existing large-chunk warning (main JS 620.00 kB minified).
- `bun run test:e2e -- --grep-invert audio`: **5/5 passed**, including title-to-gameplay smoke and Mega Man weapon selection/attack input.

## Remaining parity gaps

- Original `ceilingAboveSlide` is modeled for solid map tiles and moving platforms using the source 50px proximity and overhead band. The slide remains active past `slideEndX`, and extended movement is not snapped back when clearance returns. Opposite directional input now cancels a slide immediately without a ceiling, or reverses it under a ceiling and defers the stop until clearance returns. Airborne slide state is preserved until landing or a side collision.
- Skin restrictions are enforced for the source IDs represented by the port metadata and known Bass Quick Man IDs. Additional legacy/uncurated skin mappings still need verification.
- The original `slide()` rejects carrying-item and `shoot && stopWhileShooting` states. The port now blocks slide initiation during the source 200ms stop-while-shooting window for Mega Man/Bass attacks whose `shootStart()` uses `stopWalking=true`; Bass Buster instead locks grounded movement only while its remapped primary attack remains held.
- Exact slide pose, hitbox transitions, dash-jump behavior, live Charge Kick graphic attachment and manual Flash comparison remain pending.
- No release or production deployment is authorized; the user's personal acceptance remains required.


## Ceiling-clearance follow-up — 2026-12-18

- Source review of `MegaManBase.checkState()` confirmed `SLIDE_CEILING_CHECK_DIST = 50`, `SLIDE_TOP_OFS = 30`, and `SLIDE_BOT_OFS = 10`; `ceilingAboveSlide` is recomputed from nearby `Ground` geometry each state check.
- Added `hasMegaManSlideCeiling()` over solid map tiles and moving platforms, using the source overhead band and 50px center-distance threshold.
- The slide now remains active beyond the nominal endpoint while that overhead band is obstructed. It preserves the extended travel distance when clearance returns instead of snapping the player back to `slideEndX`.
- Regression coverage includes a continuous low ceiling; the existing clear-ceiling 125px travel tests remain green for Mega Man and Bass.
- Focused slide travel tests: **4/4 passed**.
- Full `bun run test`: **804/804 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite chunk-size warning remains (main JS 620.72 kB minified).
- This does not close shooting-state guards, input-driven slide reversal/`stopSlide`, complete pose/hitbox parity, or manual Flash acceptance.


## Shooting guards and slide-direction follow-up — 2026-12-18

- Source `MegaManBase` defines `SHOOT_TMR_DUR = 200` and calls `shootStart(weapon, true)` for Metal Blade, Pharaoh Shot, Hard Knuckle, Screw Crusher, Super Arm throws, and Bass Buster rapid-fire. The port now carries a separate 200ms `stopWhileShootingTimer`; it does not reuse `shootAnimTimer` because visual shoot poses and movement locks are separate contracts.
- Grounded Mega Man/Bass movement and new slide initiation are blocked while that timer is active. Airborne movement remains available; landing during the active window zeros horizontal velocity, matching `landOnGround()`.
- Bass Buster movement lock follows the primary attack button while held and respects `attackButtonsSwapped`, then releases immediately with the button. Source `stopWalking=false` weapons such as Magma Bazooka do not receive the lock.
- `slide()` rejects the grounded stop-while-shooting state as well as Super Arm carry. Existing source skin restrictions remain in effect.
- Opposite directional input now follows the source `stopSlide` behavior: without overhead clearance obstruction it cancels the slide and stops horizontal velocity; with a low ceiling it reverses facing/direction and defers the stop until the ceiling clears. The source directional edge inequalities are represented according to facing.
- The slide state is retained while airborne; endpoint completion is resolved on ground contact, while a horizontal wall collision can still terminate it. This follows the original airborne `ST_SLIDE` branch, which keeps the slide state and applies its special vertical ground-displacement checks.
- Regression coverage adds grounded stop-lock and unlock timing, a `stopWalking=false` Magma Bazooka case, Bass rapid-fire with swapped controls, Pharaoh release lock, free-space slide cancellation, and low-ceiling reversal/clearance.
- Focused source movement/Pharaoh tests: **21/21 passed**.
- Full Vitest suite: **809/809 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite large-chunk warning remains (main JS 621.86 kB minified).
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): **5/5 passed**. The settings test helper now waits for the title prompt specifically (the earlier boot-logo prompt advances only to the disclaimer) and handles the settings submenu being restored after a reload.
- `git diff --check`: passed. The working tree is prepared for an atomic commit; CI will be checked after push.

## Remaining Charge Kick work

- Wall/ceiling collision transitions and source-visible `Ground` filtering beyond the current solid-tile/moving-platform proxy.
- Full `stopUpdate` path for airborne Hard Knuckle, Charge Kick graphic attachment Y-offset, and source-visible `Ground` filtering beyond the current solid-tile/moving-platform proxy.
- `MegaManSimpleGraphics.TYPE_CHARGE_KICK` attachment, source frame cadence and cleanup behavior.
- Verify uncurated legacy skin source IDs and source-visible ground filtering.
- Manual Flash comparison and user acceptance remain deferred until all implementation work is ready, as requested. No release or deployment is authorized.


## Frame-specific slide/dash hitboxes — 2026-12-18

- The extracted `sprites-manifest.json` contains original `MegaMan` frame hitboxes: frame 20 (`dash`) has `hRect [-13.5, -48, 27, 48]`; frame 21 (`slide`) has `hRect [-13.5, -30, 27, 30]`.
- Source `MegaManBase.slide()` chooses `FL_DASH` when `canDashJump` is true and `FL_SLIDE` otherwise. Source skin rules: Mega Man can dash-jump only with Rokko-Chan (source skin 11); Bass can dash-jump except Quick Man NES/SNES (source skins 7 and 8).
- Added `hasMegaManDashJump()` using the catalog's source-skin resolver. The renderer now selects the original `dash` or `slide` pose accordingly, and `getHeroCollisionBounds()` switches to the exact frame-specific 27x48 or 27x30 hRect while the slide state is active.
- `hasMegaManSlideCeiling()` now automatically uses that active frame's hRect, so overhead-clearance checks no longer use the standing collision box.
- Regression tests cover standard Mega Man, Rokko-Chan, standard Bass, and both Quick Man Bass skins. Existing low-ceiling continuation and reversal tests still pass with the corrected active-slide geometry.
- Full Vitest suite: **812/812 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite large-chunk warning remains (main JS 622.06 kB minified).
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): **5/5 passed**.
- The actual slide-jump input/impulse transition (normal vs high jump, including water), Hard Knuckle's airborne `stopUpdate`, visual attachment Y-offset, and source-visible Ground filtering remain open. Manual Flash comparison remains deferred until the implementation is complete.


## Slide-jump input and impulse parity — 2026-12-18

- Source `MegaManBase.pressJmpBtn()` permits jumping out of `ST_SLIDE` only when `ceilingAboveSlide` is false. Bass can jump with Down held; Mega Man skins other than Rokko-Chan must release Down; Rokko-Chan can jump with Down held.
- The initial Down+Jump press that starts a slide is not reused as a jump. A blocked slide-jump key press is consumed immediately rather than remaining buffered until Down is released or the ceiling clears.
- Source grounded slide-jump power is 650 px/s. In water, skins without `canDashJump` use the 560 px/s water high-jump value; Rokko-Chan and standard Bass keep the 650 override. Bass retains its source air double-jump (565 px/s, or 500 in water); Mega Man and Quick Man Bass do not receive that air double-jump.
- Added `hasMegaManDoubleJump()` using source skin mapping. The port now exits the slide state on a valid jump, applies ground-vs-air and water-vs-land source impulses, preserves Bass's remaining air jump where supported, and clears the slide state/pose without losing horizontal momentum.
- Regression coverage includes initial press suppression, Mega Man Down-release requirement, Bass/Rokko dash-jumps, Quick Man Bass Charge Kick override without air double-jump, Bass air double-jump during slide, water high-jump variants, and ceiling-blocked input consumption.
- Focused slide-jump tests: **8/8 passed**.
- Full Vitest suite: **820/820 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite large-chunk warning remains (main JS 623.02 kB minified).
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): **5/5 passed**.
- The preceding frame-specific hRect commit's GitHub Actions CI completed successfully. The current slide-jump block remains uncommitted pending its own atomic commit and CI.


## Airborne Hard Knuckle startup and stopUpdate — 2026-12-18

- Source `MegaManProjectile.hardKnuckle()` starts on frames 18–22 (`hardKnuckleAppearStart`…`hardKnuckleAppearEnd`) at `EXPLOSION_ANIM_TMR_DEL = 32ms`, then activates on frames 23–24. The appearance phase lasts 160ms and uses an offscreen hRect; the active hRect is `[-8, -6, 16, 12]`.
- Source spawn X offset is 38px. Ground/air Y offsets are 26/34px normally, 19/31px for Mega Man Game Boy and Proto Man skins, and 22/32px for Rokko-Chan. The port resolves original source skin IDs before applying those offsets.
- During appearance, the projectile cannot hit or move. After activation it accelerates horizontally at 450px/s² up to 350px/s, follows Up/Down at 50px/s, and ignores gravity. Port animation advances through the five appearance frames at 32ms and loops the two active frames at 30fps.
- Source damage is 800 (port 8 HP) with aggregate piercing strength 10. The source permits one non-default Mega Man projectile at a time; Hard Knuckle now observes that shared limit before spending energy.
- When fired airborne, source sets `MegaManBase.stopUpdate` until `hardKnuckleActivate()`. The port models that 160ms player update freeze while the 200ms `stopWhileShooting` timer continues independently. Grounded shots retain the 200ms grounded movement lock without the extra freeze.
- Regression tests cover spawn coordinates/skin offsets, active hitbox and damage, startup delay, acceleration/vertical aim, airborne freeze/resume, and the one-projectile limit.
- Focused Hard Knuckle tests: **5/5 passed**.
- Full Vitest suite: **825/825 passed** across 32 files.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite large-chunk warning remains (main JS 624.39 kB minified).
- Playwright E2E: **5/5 passed** with `--timeout=60000 --workers=1`. The default 30s test timeout was insufficient for the settings tests on this remote desktop; rerunning with 60s completed successfully.
- Remaining Charge Kick work: source-visible `Ground` filtering beyond the current tile/platform proxy and final wall/edge transition details. Manual Flash comparison remains deferred until implementation is complete.


## Charge Kick graphic attachment geometry — 2026-12-18

- Source `MegaManBase.slide()` attaches `MegaManSimpleGraphics` at `source.nx + 16 * source.scaleX` and `source.ny - source.height / 2`.
- The extracted `MegaMan` frame 20 (`dash`) and frame 21 (`slide`) manifests show the same visible MovieClip bounds: skin bitmap from y=-66 to -31, head child from y=-42 to -25, and arm child above that. The union is 41px high. This is distinct from the frame-specific collision hRects (48px and 30px).
- The renderer now anchors Charge Kick at `p.x + 16 * facing`, `p.y - 20.5`, using the visual MovieClip height rather than half the collision hRect. This prevents the effect shifting vertically when the dash/slide collision pose changes.
- Added regression coverage for both 30px and 48px hRects and both facing directions.
- Focused renderer geometry test: **1/1 passed**. Full suite/build/E2E verification pending for this block.


## Charge Kick graphic attachment and timeline — 2026-12-19

- Source `MegaManSimpleGraphics.TYPE_CHARGE_KICK` sets its position to `source.nx + 16 * source.scaleX` and `source.ny - source.height / 2`, both at creation and on every update. The port now centralizes this exact attachment formula in `getMegaManChargeKickGraphicPosition`; it uses the hero's current height and facing rather than the slide collision hRect height.
- Source `CHARGE_KICK_ANIM_TMR_DEL` is 80ms. The extracted `MegaManSimpleGraphics` timeline identifies frames 10 (`chargeKickStart`), 11, and 12 (`chargeKickEnd`); source loops to the start immediately after the end frame. The previous port started at frame 9, which was the preceding blank/other-effect frame, and never rendered frame 12. It now loops 10→11→12 at 80ms per frame.
- Renderer regression tests verify attachment offsets for both facings and distinct character heights, plus exact frame selection at 0, 80, 160 and 240ms.
- Focused renderer suite: **17/17 passed**. Full Vitest suite after the Ground-filter regression test: **828/828 passed** across 32 files. `bun run lint` and `git diff --check` passed.
- `bun run build`: passed; the existing large-chunk warning remains (main JS 624.47 kB minified).
- Playwright E2E (audio tests excluded): **5/5 passed** in 56.6s with a 60s per-test timeout and one worker.
- Charge Kick Ground contact continues to be represented by the tile collision proxy: source `Brick` is the only `Ground` subclass implementing `IAttackable`, while `ItemBlock` inherits from `Brick`; generic `Ground`, `Pipe`, `Platform`, `Canon`, `SpringRed`, `BowserBridge` and `SimpleGround` do not implement it. The port therefore restricts this path to `brick` and `qblock` tiles and now explicitly tests that generic `ground` is ignored. The hit registry prevents repeat damage during continuous contact and permits a new hit after separation/recontact.
- Remaining: broaden source-accurate Ground object collision/contact modeling where the current tile proxy cannot distinguish all Flash `Ground` subclasses, and keep testing slide exits at walls/edges. No manual Flash acceptance has been performed; it remains deferred until implementation is ready.


## Slide wall-stop persistence under low ceilings — 2026-12-19

- Source `MegaManBase.checkState()` ends a slide on `vx == 0` only when the low-ceiling continuation is not active. With `ceilingAboveSlide`, a wall collision can leave the character in `ST_SLIDE` with zero horizontal velocity; `movePlayer()` only assigns a new slide velocity when the player explicitly presses the opposite direction, in which case it reverses facing and marks `stopSlide`.
- The port previously reapplied `slideDirection * 300` at the beginning of every physics frame, so removing a wall while the low ceiling remained caused the stopped slide to restart without input. A regression test reproduced the unwanted 5px movement after the wall was removed.
- The port now preserves zero slide velocity until explicit reversal or ceiling clearance. When the ceiling clears, the existing `vx === 0` termination path ends the slide. The regression also verifies the slide remains active while the low ceiling is still present.
- Focused wall/ceiling tests: **3/3 passed**. Full Vitest suite: **829/829 passed** across 32 files; lint and `git diff --check` passed. `bun run build` passed with the existing large-chunk warning (main JS 624.48 kB minified).


## Slide exits when losing Ground — 2026-12-19

- Source `MegaManBase.checkState()` switches from `ST_SLIDE` to `ST_JUMP` as soon as the character is no longer on Ground. `setState(ST_JUMP)` invokes `endSlide()`, which destroys the attached Charge Kick graphic. The slide-specific hitbox and Charge Kick contact attack therefore stop on the grounded→airborne transition, rather than continuing until the nominal 125px endpoint.
- A regression test removes the supporting Ground beneath a Mega Man after Charge Kick starts and verifies the jump-state transition clears slide coordinates/direction, slide timer, active Charge Kick state and contact registries.
- The first test setup retained adjacent floor contact; expanding the removed floor cells to cover the full slide hRect produced the intended airborne transition and passed.
- Focused Charge Kick/slide suite: **10/10 passed**. Full Vitest suite: **830/830 passed** across 32 files; lint and `git diff --check` passed. `bun run build` passed; the existing large-chunk warning remains (main JS 624.77 kB minified).
