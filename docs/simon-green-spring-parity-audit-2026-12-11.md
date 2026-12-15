# Simon green-spring trajectory parity audit ? 2026-12-11

## Scope

Follow-up to the Simon TLL 2-1 recording. This audit focuses on source-backed movement and vertical physics while Simon is launched from a green spring. It does not infer the exact boost input used in the recording.

## Original AS3 evidence (observed)

Source: `src/com/smbc/characters/Simon.as`.

- `setStats()` sets `jumpPwr = 565`, `gravity = 1500`, `xSpeed = WALK_SPEED`, `vxMax = WALK_SPEED`, and `vyMaxPsv = 2000`.
- `WALK_SPEED` is a class constant of `150`.
- On water levels, `setStats()` saves the non-water gravity and changes Simon gravity to `750` (half of 1500).
- The base `Character` initializes `vyMaxPsvWater = 250`; its water-state logic clamps downward velocity to this value when not pulled down.
- `Simon.springLaunch(spring)` sets `launchedFromGreenSpring` only for `SpringGreen`. During `GS_PLAY`, this makes `Simon.classicMode` return false.
- `Simon.movePlayer()` then takes its direct-control branch. Right/left input assigns `vx = ?xSpeed` (150), and no horizontal direction assigns `vx = 0` (except its explicit death/vine special cases). This is not an acceleration ramp.
- `SpringGreen` inherits `SpringRed.springLaunch()`: default launch power is 500; boosted launch power is 4250 for Simon. Boost is consumed only when `springBoost` is set during compression.

## Port discrepancies (observed)

Before this change, `CHAR_META.simon` used walkSpeed 170, runSpeed 215, jumpPower 550, and gravity 1420, with no Simon maxFallSpeed. The generic physics used 720px/s as the non-water fallback fall cap and 0.34? gravity in water for most characters.

While `launchedFromGreenSpring` was active, Simon passed through the generic non-acceleration target-velocity branch, which adjusted vx toward the requested direction at 780px/s?. At a 50ms step this changed vx by at most 39px/s, unlike the original direct assignment to ?150px/s.

## Correction

- Align Simon metadata with `Simon.setStats()`: walkSpeed 150, runSpeed 150 (Simon does not use a separate run speed in this movePlayer path), jumpPower 565, gravity 1500, maxFallSpeed 2000.
- During `launchedFromGreenSpring`, use direct horizontal velocity assignment to ?150px/s or zero when no direction is held, instead of the generic acceleration ramp.
- Use 0.5? base gravity for Simon while underwater, yielding 750px/s? from the source's 1500px/s? base value.
- Use the original 250px/s underwater passive fall cap for Simon, rather than the generic 260px/s cap.
- Preserve the existing green-spring boost power 4250 and normal power 500; no spring impulse values were changed.

## Regression coverage

`src/__tests__/physicsCollision.test.ts` verifies:

- Simon's source-backed movement and physics metadata.
- Direct -150px/s left movement while the green-spring override is active, and zero vx after releasing direction.
- Normal-air gravity integration (1500px/s?), underwater integration (750px/s?), and non-water passive fall cap (2000px/s).
- Existing green-spring flag cleanup on landing.

## Recording interpretation and open questions

- The uploaded TLL 2-1 recording shows Simon ascending far above the spring and leaving the visible playfield for portions of the clip. This observation alone does not establish whether the 4250px/s boosted launch was activated.
- If Simon was boosted, a very large vertical excursion is consistent with the source's high launch power. Underwater, source gravity is 750px/s?; in a non-water area it is 1500px/s?. Exact apex and airtime must be measured from runtime state and compared under identical conditions.
- The source's green-spring flag ends on `landOnGround()`. The port currently clears it on floor/platform landing. Damage recovery is still not represented as a complete Simon-specific state transition.
- `Level.scrollScreen()` in `src/com/smbc/level/Level.as` follows `cgpx`/`player.localToGlobal(...).x` and adjusts the horizontal screen position; it does not implement vertical player tracking. The port's gameplay camera likewise updates `cameraX`, while `cameraY` remains unchanged. Therefore leaving the 480px viewport vertically is not by itself evidence of a camera bug.

## Validation

- Targeted physics suite: 217/217 passed.
- Full test, lint, and build results are recorded after running them on the final commit candidate.
- Browser Playwright gameplay acceptance remains pending: previous smoke test loaded the title screen but did not enter a playable level.
- Manual original-versus-port comparison with identical water state, boost input, and horizontal input remains pending.

## Acceptance limit

These changes correct source-backed Simon movement and vertical physics constants. They do not establish full Simon 1:1 parity or prove which spring launch mode appears in the uploaded recording.

## Verification update — 2026-12-15

The current Playwright suite now enters actual playable runs for Mario and Mega Man and includes real NES/SNES audio and SMB 6-2 pipe journeys. However, it still has no dedicated Simon / The Lost Levels 2-1 green-spring journey. Therefore the earlier statement that browser gameplay acceptance was pending is narrowed to that specific scenario: the Simon TLL 2-1 spring trajectory, landing, and horizontal-control behavior still require a dedicated automated/manual original-versus-port comparison. Manual identical-condition acceptance remains pending.
