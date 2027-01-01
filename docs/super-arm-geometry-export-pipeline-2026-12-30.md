# Super Arm source geometry export pipeline — 2026-12-30

## Purpose

Make the original Super Arm launch-origin investigation reproducible without committing or publishing copyrighted game media. The extraction workflow emits a small JSON artifact containing MegaMan source timeline labels, MegaManArm transforms and Super Arm layer bounds, plus discovery-only Bass-named clip candidates and any related arm transforms. It never includes bitmap pixels, sprite sheets, SWF bytes, audio, or campaign content.

## Visual CI changes

Repository: `AngBan2x/new-super-mario-bros-crossover-visual-ci`, branch `main`.

- `scripts/export_super_arm_geometry.py` reads the locally extracted `sprites-manifest.json` and writes `super-arm-geometry.json`.
- `scripts/test_super_arm_geometry.py` covers MegaMan metadata, optional Bass parent/arm metadata, and missing-source-data failures.
- `.github/workflows/original-asset-extraction.yml` runs the unit tests, exports the metadata after original asset validation, preserves it at `C:\SMBC-Original\extracted\latest\super-arm-geometry.json`, and uploads only that JSON as a 14-day workflow artifact.
- The full sprites manifest, SWF, bitmap sheets, audio, and other original media are not uploaded by this new artifact step.

Commits:
- `bc3f87a` — add metadata-only exporter.
- `583f8c5` — add exporter unit tests.
- `271eb99` — wire the exporter and artifact upload into extraction workflow.

## Validation status

The first three attempts exposed workflow wiring issues (test discovery against the wrong checkout, then a missing workflow-repository checkout, then an unset staging-path input). These were corrected by placing the exporter and its tests in the game repository and using an explicit default for the staging path.

- Run #10 (`52773516270`, commit `946f717`) completed successfully on the self-hosted Windows runner.
- All 13 workflow steps passed, including the exporter tests, EXE hash verification, original asset extraction, validation, geometry export, preservation, and artifact upload.
- Artifact: `super-arm-source-geometry-52773516270`, 1,095-byte ZIP containing only `super-arm-geometry.json` (11,533 bytes), SHA-256 `921143b0c4894e61f9844dad3615603b22e0954f3b6ddab95ab0553cf0bc256c`.
- The original EXE remained local; no original media was uploaded.

## Extracted source facts

- `MegaMan` source label `stand` is frame 2; its `MegaManArm` subclip transform is `(x=9, y=-23, scaleX=1, scaleY=1, rotation=0)`.
- `MegaMan` source label `throw` is frame 4; its `MegaManArm` subclip transform is `(x=15, y=-25, scaleX=1, scaleY=1, rotation=0)`.
- `MegaManArm` source label `superArm` is frame 3. Its only exported layer is `skin`, with UV bounds `[307,187,17,17]`, transform `(x=-6, y=-24, scaleX=1, scaleY=1, rotation=0)`, and `runtimeCurrentMaxLayerHeight=34`.
- The export currently contains Mega Man parent-clip transforms only. It does not establish Bass-specific pose transforms or left-facing runtime behavior; those remain separate validation requirements.

## Runtime implementation — 2026-12-30

The fixed combat launch offsets have been removed. The renderer and combat now use the same functions in `src/engine/superArm.ts`:

- `getSuperArmParentFrameLabel()` resolves the same current parent pose for both paths.
- `getSuperArmCarriedBrickPosition()` applies the original `MegaManBase.finalCheck()` transform:
  `x = player.x - TILE_SIZE/2 + (abs(arm.x) + 4) * facing`
  and
  `y = player.y - abs(arm.y) - armHeight - TILE_SIZE + 10`.
- `getSuperArmProjectileCenter()` converts the carried Brick draw origin to the projectile entity's center, matching the projectile renderer's `x - width/2`, `y - height/2` convention for its 32×32 Brick.
- Combat reads the active parent frame's `MegaManArm` transform and the `superArm` layer height, snapshots the projectile position, and only then clears `superArmCarry` and starts the shooting animation. If required source geometry is unavailable, it does not spend energy or create a projectile using a guessed fallback.

## Mega Man arm walking-frame mapping — 2026-12-31

`MegaManBase.finalCheck()` maps parent `walk-1` to arm `walk-1`, parent `walk-2` and `walk-4` to arm `walk-2`, and parent `walk-3` to arm `walk-3`. This is not a modulo-three cycle: the parent has four walking frames while the arm has three pose labels. The renderer now derives the arm pose from the same four-frame parent index and applies the source mapping, including the `walk-4` to `walk-2` case and the correct cycle restart. Tests cover indices 0 through 4 to assert the four source parent labels and corresponding arm labels.

## Airborne throw pose persistence — 2026-12-31

Source inspection of `MegaManBase.shootTmrHandler()`, `checkFrame()`, and `finalCheck()` shows that the 200ms `shootTmr` expiry does not reset the arm while airborne. `finalCheck()` restores the normal arm only for the parent labels `stand`/`walk-0` and the walking labels; it does not reset it for `jump`, `jumpShoot`, or `jumpThrow`. `checkFrame()` explicitly changes `jumpShoot` back to `jump` when shooting ends, but does not make that transition for `jumpThrow`. Therefore, after an airborne Super Arm throw timer expires, the arm remains on `throw` until landing; Proto Man-style skins also remain on `jumpThrow`, while ordinary Mega Man and Bass return to the non-shooting `jump` parent frame.

The port now records an airborne Super Arm throw pose and keeps it until ground contact. The 200ms timer still controls the initial throw transition; after expiry, the persisted pose follows the original per-skin parent-frame behavior. On landing, the persisted airborne state is cleared and the normal grounded arm pose resumes. Regression coverage asserts the post-timer airborne labels for Proto Man and ordinary Mega Man, plus the landing reset.

## Full walking carry cycle — 2026-12-31

The source geometry export contains all four walking labels, not only the first two:

| MegaMan parent label | Arm subclip `(x,y)` | Brick center facing right | Brick center facing left |
|---|---:|---:|---:|
| `walk-1` | `(8,-23)` | `(112,37)` | `(88,37)` |
| `walk-2` | `(8,-27)` | `(112,33)` | `(88,33)` |
| `walk-3` | `(8,-23)` | `(112,37)` | `(88,37)` |
| `walk-4` | `(8,-27)` | `(112,33)` | `(88,33)` |
| `walkShoot-1` | `(8,-23)` | `(112,37)` | `(88,37)` |
| `walkShoot-2` | `(8,-27)` | `(112,33)` | `(88,33)` |
| `walkShoot-3` | `(8,-23)` | `(112,37)` | `(88,37)` |
| `walkShoot-4` | `(8,-27)` | `(112,33)` | `(88,33)` |

The source `MegaManBase.checkFrame()` cycles the parent timeline between `walk-N` and `walkShoot-N` according to whether the character is shooting or carrying an item. `throwUsesNonShootFrames` selects the non-shooting parent cycle only for Mega Man's Proto Man-style skins and Ice Man NES; ordinary Mega Man skins and Bass use the shooting cycle while carrying. The new combat regression test covers all four frame indices, both facings, Proto Man skin 3, ordinary Mega Man skin 0, and Bass skin 3.

These assertions validate the source-derived launch origin and parent-label selection. They are not a pixel-difference comparison of the original Flash render and the web renderer.

## Runtime regression coverage

Added/extended:

- `src/__tests__/superarmposition.test.ts`: source pose-label selection, exact stand/walk/jump/jump-shoot geometry, mirrored X transform, and conversion from Brick draw origin to projectile center.
- `src/__tests__/superarmcombat.test.ts`: launch alignment for both facings across stand, walk-1, walk-2, jump, and jumpShoot; verifies the source pose is sampled before the throw timer is set, that missing geometry does not trigger a guessed launch or energy spend, and retains energy/Rush Coil regressions.
- `src/__tests__/classicMegaManControls.test.ts`: supplies extracted-geometry fixtures for the Classic secondary-button launch paths.

The regression fixtures use the source metadata values from the verified artifact, not hand-estimated offsets. The runtime tests mock the manifest frames because the original media manifest is not committed to the repository.

For a reproducible fixture player at `(100,100)`, `TILE_SIZE=32`, source arm height `34`, and a 32×32 Brick, the expected projectile centers are:

| Source pose | Arm subclip `(x,y)` | Facing right center | Facing left center |
|---|---:|---:|---:|
| stand | `(9,-23)` | `(113,37)` | `(87,37)` |
| walk-1 | `(8,-23)` | `(112,37)` | `(88,37)` |
| walk-2 | `(8,-27)` | `(112,33)` | `(88,33)` |
| jump | `(8,-27)` | `(112,33)` | `(88,33)` |
| jumpShoot | `(6,-39)` | `(110,21)` | `(90,21)` |

## Current validation and remaining scope

CI run #52780533001 for commit `9dff191722d042b3b81fa1b3937fa866a903dea2` has passed Vitest (44 files; 1,246 passed, 5 skipped), TypeScript type-check, production build, and Playwright browser smoke tests (11 passed). All CI steps completed successfully.

**Mega Man:** the tested source parent poses now share the same world-space transform for rendering and launch. The extraction artifact documents the exact MegaMan source values used by the fixtures.

**Bass source-manifest and ActionScript mapping:** the extended exporter scanned the original extracted manifest (189 MovieClip timelines). It found zero Bass-named clip candidates, zero Bass parent clips with arm subclips, and zero Bass arm clips with a `superArm` label. Inspection of the original ActionScript now resolves why: `Bass.as` extends `MegaManBase` and its constructor explicitly sets `inheritedForceShortClassName = "MegaMan"`. The shared base constructs the arm from `MovieClipInfo.MegaManArmMc`, while `MovieClipInfo.as` embeds the `MegaMan` and `MegaManArm` symbols from the original graphics SWF. `MegaManBase.mcReplacePrep()` identifies the embedded arm subclip and replaces it with `MegaManArm`. Bass also sets `showHead = false`, which is a presentation difference and does not select a separate arm timeline. This is direct source evidence that Bass intentionally reuses the MegaMan parent/arm timeline; the absence of Bass-named clips is expected, not missing extraction data. The port's shared `MegaMan`/arm timeline mapping for Bass is therefore source-backed. Remaining Bass validation is runtime parity across Bass skins and poses, not discovery of a separate Bass clip.

**Visual proof:** the CI Playwright smoke test is a browser-level regression gate, not a pixel-diff against the original Flash runtime. Exact visual comparison of carried Brick and launched Brick remains a separate verification task.

### Bass-capable extraction validation — run #11

- Visual CI run `52779707292`, commit `a056ce71155d115bfafc1b206200bbf30c36817584771ff6c87723546a5f9ac7`, completed successfully.
- All 14 workflow steps passed, including the Python exporter tests, original EXE SHA-256 verification, complete extraction/validation, expanded geometry export, preservation, and artifact upload.
- Verified original EXE SHA-256: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`.
- Artifact: `super-arm-source-geometry-52779707292`, 1,150-byte ZIP containing only `super-arm-geometry.json` (11,675 bytes), SHA-256 `b3103e7fed0c3b9086f23249cb6b3da1808e79422d27428a581e6bb942c2dbcb`.
- Exported 33 MegaMan parent frames and one MegaMan arm layer. Bass scan returned 0 candidate clip names, 0 parent clips with arm subclips, and 0 arm clips with a Super Arm label.
- The original EXE and extracted media remained on the self-hosted runner; no original media was uploaded.

### Extraction summary integrity fix — run #12

- Visual CI run `52780309745`, commit `5f9ea8c98f5341ec0b382a0592155bc9b74ae1e805ff4ee2fcf91145f5ac1ee8`, completed successfully with all 14 steps passing.
- Fixed the push-triggered workflow's preservation step to use the same default `EXPECTED_SHA256` as the verification step. The preserved `extraction-summary.json` now records the verified original EXE hash instead of an empty value.
- The artifact remained metadata-only and byte-identical to run #11: 11,675-byte JSON, SHA-256 `b3103e7fed0c3b9086f23249cb6b3da1808e79422d27428a581e6bb942c2dbcb`.
- The summary now records `sourceSha256=9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`, 189 sprite timelines, and zero Bass-named candidates/arm clips. No original media was uploaded.

### Bass launch regression follow-up

- Commit `d5c4c57149113ddd882b916df777750f97d83658` adds explicit Bass stand-launch checks in both facing directions. The expected projectile centers (113,37) and (87,37) are derived from the same extracted MegaMan stand transform already used by the shared MegaMan/Bass renderer path.
- The regression asserts that the launch samples the `MegaMan/stand` parent frame and does not request a `throw` frame before the projectile is created.
- Commit `1712d46ef975f10c8455a75371a3dbec3d27f21f` expands the five-pose launch matrix (stand, walk-1, walk-2, jump, jumpShoot) to both Mega Man and Bass, in both facing directions. This exercises 20 character/pose/direction combinations against the extracted MegaMan timeline.
- Missing source geometry now has fail-closed coverage for both Mega Man and Bass; neither character may spend energy or launch from a guessed origin.
- CI run `52783534682` for this test commit passed Vitest, TypeScript type-check, and production build. Playwright browser smoke tests were still running at the time this note was written.
- Scope remains explicit: these checks verify the port's shared Bass/MegaMan runtime mapping, not an independently extracted Bass-specific source timeline. The original manifest scan found no Bass-named MovieClip candidates, so Bass-specific source parity is not claimed.


### Bass ActionScript asset-mapping resolution

Source inspection of the original AS3 files establishes the shared timeline contract:

- `src/com/smbc/characters/Bass.as`: `Bass extends MegaManBase`; its constructor sets `inheritedForceShortClassName = "MegaMan"` before calling `super()`. It also sets `showHead = false`.
- `src/com/smbc/characters/base/MegaManBase.as`: `mcReplacePrep()` instantiates `MovieClipInfo.MegaManHeadMc` and `MovieClipInfo.MegaManArmMc`, finds the embedded arm MovieClip in the selected character clip by matching its frame count, and replaces it with the shared `MegaManArm` subclip wrapper.
- `src/com/smbc/data/MovieClipInfo.as`: the embedded SWF symbols are explicitly named `MegaMan` and `MegaManArm`.
- `src/com/smbc/characters/base/MegaManBase.as`: the same inherited implementation positions `carryingItem` from the live `arm.x`, `arm.y`, and `arm.height`, and creates the Super Arm projectile before clearing carry and invoking the throw animation.

This evidence closes the earlier uncertainty about whether Bass should have a separately named parent clip. It does not by itself prove every Bass skin's rendered frame parity or facing-specific pixel output; those remain runtime/visual validation tasks.


## Fail-closed rendering consistency — 2026-12-30

A follow-up audit found that combat already refused to launch when the source `MegaManArm/superArm` layer metadata was unavailable, but the carried-Brick renderer could still draw using a zero-height fallback. Rendering now requires both the parent `MegaManArm` transform and at least one source `superArm` layer, matching combat's fail-closed condition. This prevents a fabricated visual carry position when the source layer geometry is absent. The change does not alter valid extracted geometry or launch coordinates.

## Skin/timeline mapping audit — 2026-12-30

Original ActionScript inspection narrows the remaining skin question:

- `MegaMan.as` declares 27 Mega Man skin indices (`0` through `26`) and its character constructor delegates to `MegaManBase`.
- `MegaManBase.setCurrentBmdSkin()` calls `updatePalettes()`. That method selects palette rows with `paletteSheet.getPaletteFromRow(index, skinNum)`, so skin identity explicitly participates in recoloring.
- The same method sets special behavior flags for Proto Man-style and Ice Man skins (`throwUsesNonShootFrames`, `customThrowFrames`, `showHead`), which means pose/throw presentation is not necessarily identical across skins.
- `MegaManBase.mcReplacePrep(thisMc)` creates the shared `MovieClipInfo.MegaManArmMc`, locates the embedded arm MovieClip by matching its frame count, and replaces that embedded child with the `MegaManArm` wrapper. The arm symbol itself is embedded once in `MovieClipInfo.as` as `MegaManArm`.
- `Bass.as` sets `inheritedForceShortClassName = "MegaMan"` before `super()`, so Bass resolves the same MegaMan parent timeline and shared arm symbol. Bass's `showHead = false` is a presentation distinction.

**What this establishes:** source code supports one shared Super Arm arm timeline/geometry source for Mega Man and Bass rather than independent per-skin arm symbols. Skin-specific palettes and special throw-frame behavior remain real differences and must not be conflated with arm geometry. This source audit does not establish pixel-identical output for every skin, nor prove that all skins select the same parent-frame label at every point in their custom throw animations.

### Skin-index geometry regression

- Commit `55db8df458109fba90723c7674e2e1d4fbbd0002` adds regression coverage that the shared geometry transform remains unchanged across the Mega Man skin-index range and representative Bass skin indices.
- The test exercises the shared pose resolver and draw-origin/projectile-center conversion using the extracted `MegaMan/stand` and `MegaManArm/superArm` source transforms.
- This is a deterministic transform-level test, not a rendered pixel comparison. The next visual-parity step is to capture the carried Brick and throw transitions for the special-frame skins (especially Proto Man-style and Ice Man) and compare them with the original Flash runtime through Visual CI.
## Source-specific Super Arm carry poses — 2026-12-31

A focused re-read of the original `MegaManBase.as` confirms that carried-item parent poses differ by skin:

- `PROTO_MAN_SKIN` is exactly `[3, 4, 5, 8, 9, 19]`.
- `setCurrentBmdSkin()` sets both `throwUsesNonShootFrames` and `customThrowFrames` for a Mega Man instance when `skinProtoMan` is true or the skin is `MegaMan.SKIN_ICE_MAN_NES` (`14`).
- `Bass` does not satisfy `this is MegaMan`; it retains both flags as false, even though it shares the Mega Man parent timeline.
- In the grounded walking path, `checkFrame()` / `checkState()` use the normal `walk` sequence for carrying Proto Man/Ice Man and the `walkShoot` sequence for ordinary Mega Man/Bass.
- In the airborne path, carrying with `throwUsesNonShootFrames` selects `jumpThrow`; the other carrying case selects `jumpShoot`.

The port now models this distinction in `usesNonShootSuperArmCarryFrames()` and `getSuperArmParentFrameLabel()`. It applies only to Mega Man source indices `[3, 4, 5, 8, 9, 14, 19]`; Bass remains on the default shoot-frame carry path. The helper also retains the original shared arm geometry and does not alter the pre-throw Brick position.

### Regression coverage

`src/__tests__/superarmposition.test.ts` now verifies:
- all six original Proto Man indices and Ice Man index 14 select normal walking and `jumpThrow` while carrying;
- ordinary Mega Man and Bass select `walkShoot` and `jumpShoot` while carrying.

This is source-backed pose-selection logic and deterministic unit coverage. It is not a pixel-level comparison of the original Flash and web renderers, and it does not yet model the separate post-launch `armCustomFrame` / `customThrowFrames` throw animation state.
### Extracted parent-frame transform cross-check

The Visual CI source-geometry artifact `super-arm-source-geometry-52773516270` includes the original parent timeline transforms for `walkShoot-1` and `walkShoot-2` (both x=8, y=-23/-27), and confirms that `jumpShoot` and `jumpThrow` both use x=6, y=-39. The combat regression fixture now includes these shoot-frame transforms and asserts the actual carry-selected labels (`walkShoot-*` for ordinary Mega Man/Bass and `jumpShoot` for ordinary airborne carry). The artifact contains geometry metadata only; no original bitmap or audio data is committed.
## Mega Man/Bass vine animation cadence — 2026-12-31

`MegaManBase` assigns `vineAnimTmr = AnimationTimers.ANIM_SLOWEST_TMR`; `AnimationTimers.DEL_SLOWEST` is 130ms. While `cState == ST_VINE`, `checkState()` uses that timer, and `checkFrame()` loops from the `climbStart` label to `climbEnd` and back to `climbStart`. The extracted source geometry confirms these labels are adjacent parent frames 18 and 19 and that both use the same MegaManArm transform `(6,-39)`.

The renderer previously selected `climbStart` for every vine frame. The port now advances a dedicated per-hero vine animation phase at the source 130ms cadence and alternates the two source labels, wrapping every 260ms. The extracted arm-subclip transform is unchanged across the two labels; when carrying a Brick, the existing `superArm` arm override remains selected. Tests cover both sides of each 130ms boundary and the 260ms loop reset.

This closes frame-label cadence selection for Mega Man and Bass; it does not certify pixel-identical animation timing against a live Flash runtime.

## Super Arm post-launch throw pose — 2026-12-31

Original `MegaManBase.as` provides the transition contract:

- `SHOOT_TMR_DUR` is 200ms.
- `shootStart(..., stopWalking=true, armType=FL_ARM_THROW)` sets `armCustomFrame`, selects the arm's `throw` frame (or `standThrow` when grounded), and locks grounded movement.
- For a Mega Man Proto Man-style or Ice Man skin, `customThrowFrames=true`: the parent clip uses `throw` while grounded and `jumpThrow` while airborne.
- For ordinary Mega Man skins and Bass, `customThrowFrames=false`: the parent clip remains `shoot` / `jumpShoot`, while the arm still uses `standThrow` / `throw`.
- `landOnGround()` changes the arm to `standThrow` and the parent to `throw` for the custom-frame skins; other skins remain on the shoot parent frame.

The port now records a dedicated `superArmThrowTimer` for the source 200ms window. The renderer resolves parent and arm labels separately, preserving the original distinction between Proto Man/Ice Man parent poses and the shared thrown-arm pose used by all Mega Man/Bass skins. The combat launch timer is aligned to 200ms and the timer is advanced by the physics update.

Regression tests cover grounded and airborne parent/arm labels for Proto Man, ordinary Mega Man, and Bass. This validates deterministic state-to-frame selection; visual comparison of the actual Flash and browser frames remains outstanding.


## Super Arm retained arm-frame lifecycle — 2027-01-01

A source re-read of `MegaManBase.finalCheck()`, `checkState()`, `checkFrame()`, and `shootTmrHandler()` identified an additional stateful detail: `finalCheck()` only assigns an arm frame for parent labels `stand`/`walk-0` and the four `walk-N` labels (when not shooting or carrying). For other parent labels—including `jump` and `climbStart`/`climbEnd`—it does not assign a replacement frame. Also, `shootTmrHandler()` clears the `shoot` and `armCustomFrame` flags but deliberately does not reset the arm MovieClip. Thus, the arm subclip retains its last explicit pose until a later source frame/state performs an assignment.

The web port now records the explicit Super Arm throw arm frame (`throw` airborne or `standThrow` grounded) separately from the 200ms timer. After the timer, the retained frame remains available across airborne and vine parent labels; it is released only when the derived grounded parent frame reaches `stand` or `walk-1` through `walk-4`, matching the labels that `finalCheck()` explicitly restores. Carry still has priority and selects `superArm`. Added regression coverage checks airborne, vine, standing, and walking release conditions.

This change models the source's arm-frame persistence contract; it is not a pixel-difference comparison against a live Flash runtime. Exact phase alignment and visual parity remain pending Visual CI capture/comparison.


## Mega Man/Bass non-Super-Arm attack pose persistence — 2027-01-01

The original `MegaManBase.shootStart()` assigns `MegaManArm` to its `armType` (default `shoot`); the weapon call sites explicitly pass `throw` for Metal Blade, Pharaoh Shot, Screw Crusher and Super Arm, and `fist` for Hard Knuckle. A grounded `throw` with `stopWalking=true` is remapped to `standThrow`. `shootTmrHandler()` clears `shoot` and `armCustomFrame` after the timer but its direct arm reset is commented out. `finalCheck()` only assigns `normal`/walk arm frames on stand/step/walk parent labels, so the last explicit arm frame remains visible on other parent labels until the character returns to one of those restoring labels.

The port now tracks all four source arm outcomes (`shoot`, `throw`, `fist`, `standThrow`) for Mega Man/Bass attacks that create the corresponding source projectile/weapon state: default Mega Buster, Bass Buster, charge shots, Metal Blade, Pharaoh Shot/charged balloon release, Hard Knuckle, Flame Blast, Screw Crusher, Magma Bazooka, and initial Water Shield. Explicit retained frames take precedence over the generic shoot timer, preserving throw/fist poses during the timer as well as after it. The retained pose is still cleared only when a grounded source stand/walk parent label would cause `finalCheck()` to restore the arm.

The implementation follows source call-site mappings; live Flash-vs-web pixel comparison and exact runtime frame-phase validation remain outstanding.


### Replacing a transient throw pose with a subsequent source shot

A follow-up state-transition review found that the web-only `superArmThrowTimer` and `superArmAirThrowPose` must not outlive a later `shootStart()`. The original has one shoot timer reset by each new shot; a subsequent buster/weapon attack immediately assigns its own arm frame. Added `setMegaManArmFrame()` as the single transition for new explicit source arm poses. It stores the new pose and clears the previous Super Arm-only timer/airborne hold. A regression test starts from an active airborne Super Arm throw and verifies that a new Hard Knuckle `fist` pose replaces it.


### Custom throw parent timelines for non-Super-Arm weapons

A further source call-site check confirmed that `shootStart()` selects the parent `throw`/`jumpThrow` timeline for custom-throw skins whenever `armCustomFrame` is set by a `throw` or `fist` arm type and `stopWalking` is true. This applies beyond Super Arm to Metal Blade, Pharaoh Shot, Hard Knuckle and Screw Crusher. The port now derives that parent label from the retained arm type while the shot timer is active: custom Mega Man skins use `throw` on ground and `jumpThrow` in air; standard Mega Man skins and all Bass skins retain `shoot`/`jumpShoot`. Added source-skin and grounded/airborne regression cases.


### Distinguishing source weapon shots from non-shot secondary actions

The original `MegaManBase` call-site inventory shows that Rush Coil activation does not call `shootStart()`; likewise, expanding an already-created Water Shield does not start a new arm shot. The shared web `fireSubWeapon()` previously set `shootAnimTimer` before dispatching every secondary weapon, incorrectly assigning a shooting pose to these non-shot actions and also starting the timer before some failed/empty branches. The timer is now started only for non-Mega-Man character subweapons at the shared entry point; Mega Man/Bass source projectile cases start their timer and retained arm frame together after their success checks. Added a regression test for Classic Rush Coil proving it applies the bounce without creating a shooting pose.


## Grounded Mega Man/Bass arm-frame retention — 2027-01-01

The source `MegaManBase.finalCheck()` assigns the arm subclip from the current parent frame only on grounded `stand` and `walk-1` through `walk-4` labels (when neither shooting nor carrying). On other labels it leaves the last assigned arm frame intact. The port now stores the last grounded normal/walk arm frame independently of transient attack poses. Physics synchronizes it immediately before movement, preserving the departing grounded frame when a jump/slide starts, and again after collision resolution, so a landing restores the current stand/walk pose in that same simulation tick. The renderer uses the live grounded stand/walk pose when applicable and the retained grounded pose during airborne, vine, and slide states. This models frame-state persistence; exact Flash/browser pixel parity still requires paired runtime captures.
