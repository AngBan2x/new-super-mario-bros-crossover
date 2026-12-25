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

## Two-upgrade strengthening runtime — completed 2026-12-25

The living-character branch is now connected. During an available revival window, a living character remains selectable while it has source-defined upgrades remaining. Selecting it spends one life and runs the source-equivalent two sequential \`Character.hitRandomUpgrade(charNum, false)\` selections.

- \`SurvivalState.upgradeProgress\` stores independent per-character \`available\`, \`obtained\`, \`viewed\`, tier and replacement state; initial progress is created from the active AS3-derived catalog and each character's source start-with upgrades.
- \`strengthenSurvivalCharacter()\` selects both upgrades in order, records each selection before choosing the next (so a replacement can become available between picks), and stores the canonical pickup IDs in \`pendingUpgradePickups\`.
- \`App.tsx\` sends those pending IDs to \`GameCanvas\`; after constructing the selected character's hero, GameCanvas applies each pickup through the ordinary \`applyPickupToHero\` dispatcher. This applies actual gameplay effects rather than only updating progression IDs.
- Pending IDs are cleared after stage clear or when the selected character dies; they are part of the Survival save state until applied. Save restoration preserves existing per-character progression and reconstructs missing progression from saved character carry data for older saves.
- The revival selector uses source full-upgrade detection: modern mode checks upgrade-pool exhaustion; Classic mode checks the Mushroom and Fire Flower state. Fully upgraded characters are excluded from the strengthening candidates.

The pickup effect allowlist remains deliberately conservative. Character-specific candidates require an explicit runtime pickup effect; metadata-only replacement IDs without verified independent effects are not promoted into the direct pickup allowlist.

## Verification

- Vitest: 1,019 passed, 5 skipped (39 test files).
- Playwright: 11 passed.
- TypeScript and production build passed in the same GitHub Actions run (\`51804717534\`, commit \`4ec69e193812be6de12afb98523f02173035483e\`).
- The original Flash game comparison is still pending; this CI evidence does not replace the user's manual parity acceptance.

## Verification

- Survival state tests cover initial roster, one-life revival, normal living-only selection, death/reselection across multiple living characters, final-survivor roster exhaustion, Infinite Lives, revival-gate eligibility and the strengthening safety guard.
- Playwright `e2e/survival.spec.ts` verifies the initial Survival selection, one-life deduction, living roster state and consumed initial gate through the saved-run payload.
- Manual original-Flash comparison remains pending by user request. No release or deployment is authorized.


## Browser acceptance follow-up — final roster exhaustion

Playwright now also loads a Survival save with exactly one living character, runs that character into the same deterministic level-death path, and verifies the Game Over screen after the final roster member falls. The saved run must remain in Survival, preserve its five lives, and record every roster member as fallen. This complements the existing living-character handoff test: one validates continuation when a survivor exists; the other validates exhaustion when none exists.

The check is automated browser-flow coverage, not a substitute for original-Flash manual acceptance.
