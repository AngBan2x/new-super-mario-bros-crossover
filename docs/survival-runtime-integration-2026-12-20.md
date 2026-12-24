# Survival Runtime Integration — 2026-12-20

## Scope

This implementation connects the tested Survival roster model to the React menu, campaign save lifecycle and GameCanvas death/warp/stage-clear callbacks. It is a functional runtime slice, not a claim of full Survival parity.

## Runtime behavior implemented

- Starting a new Survival run creates the roster with all ten currently supported characters fallen and opens the initial revival gate.
- The first character selection consumes exactly one life and marks that character alive.
- After an ordinary death, GameCanvas does not decrement lives. It stores the dead character's death carry, marks only that character fallen and opens character selection if another enabled character remains alive.
- Character selection and the Random cell use the current candidate list: fallen characters during a revival window (living-character strengthening is gated), otherwise living characters only.
- When no living character remains, the app enters Game Over.
- Infinite Lives bypasses the fallen transition and follows the existing same-character respawn path.
- A stage clear opens the revival gate on the original world-ending level rule: level 4 in each world, plus world 8 level 3. The last world level 8-4 also matches the normal level-4 condition.
- A warp to another level opens the revival gate and presents character selection for the destination level.
- Survival state is included in save snapshots and restored on load. Survival saves preserve zero lives; other modes retain the pre-existing minimum-one-life save behavior.
- Legacy Survival saves without a roster are migrated with the saved active character alive, all other characters fallen and the revival gate closed.
- The character selection grid marks unavailable characters disabled and moves its cursor to the first eligible character when entering the screen.

## Source evidence

The gate rule mirrors `StatManager.beatLevelHandler(worldNum, levNum)` in `src/com/smbc/managers/StatManager.as`:
`levNum == LEV_NUM_MAX || (worldNum == LAST_WORLD && levNum == LEV_NUM_MAX - 1)`, with `LEV_NUM_MAX = 4` and `LAST_WORLD = 8`.

The initial gate, no-life-loss death branch, Infinite Lives exception, and revival cost follow the previously documented source audit in [Survival Campaign Roster Revival Source Audit](./survival-campaign-roster-revival-source-audit-2026-12-20.md).

## Deliberate limitation

The original revival UI also permits selecting a living, not-fully-upgraded character and spending one life to apply two calls to `Character.hitRandomUpgrade(charNum, false)`. This path remains disabled in the port. The TypeScript project does not yet preserve the full source `availableUpgradesVec`, `viewedUpgradesVec`, tier progression and replacement rules for every character. Enabling living-character revival without those semantics would silently omit the two upgrades or apply an inaccurate substitute.

Accordingly, during a revival window the current UI exposes fallen characters only. The exact two-upgrade strengthening flow and source-equivalent fully-upgraded detection remain open work.

## Verification

- Survival state tests cover initial roster, one-life revival, normal living-only selection, death/reselection across multiple living characters, final-survivor roster exhaustion, Infinite Lives, revival-gate eligibility and the strengthening safety guard.
- Playwright `e2e/survival.spec.ts` verifies the initial Survival selection, one-life deduction, living roster state and consumed initial gate through the saved-run payload.
- Manual original-Flash comparison remains pending by user request. No release or deployment is authorized.


## Browser acceptance follow-up — final roster exhaustion

Playwright now also loads a Survival save with exactly one living character, runs that character into the same deterministic level-death path, and verifies the Game Over screen after the final roster member falls. The saved run must remain in Survival, preserve its five lives, and record every roster member as fallen. This complements the existing living-character handoff test: one validates continuation when a survivor exists; the other validates exhaustion when none exists.

The check is automated browser-flow coverage, not a substitute for original-Flash manual acceptance.
