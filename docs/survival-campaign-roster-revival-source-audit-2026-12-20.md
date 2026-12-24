# Survival Campaign Roster and Revival Source Audit — 2026-12-20

## Original ActionScript contract

### Initial roster and death

- `StatManager.setUpDefaultVecs()` populates `DEF_P_ST_ARR_SURVIVAL` with `Character.PS_FALLEN` for every character. `resetAllStats()` installs that vector in Survival mode; other modes initialize every character as `PS_NORMAL`.
- `StatManager.startNewGameHandler()` calls `resetAllStats()` and sets `_allowCharacterRevival = true`, so the initial Survival character selection starts in revival mode.
- In `StatManager.playerDie()`, Survival without Infinite Lives marks the current player and `pStateVec[curCharNum]` as `PS_FALLEN`. It does not call `loseLife()` on death.
- `EventManager.checkGameOver()` reloads the level in Survival while at least one character is not fallen. It enters game over when `checkPStateVecForAllZeroes()` finds every roster entry fallen.
- Infinite Lives follows the non-Survival branch: the player is reset to `PS_NORMAL`, and `loseLife()` returns without decrementing the lives counter.

### Character selection and revival

- `ScreenManager.createLevel()` opens `CharacterSelect(statMngr.allowCharacterRevival)` for modes other than Single Character and Random Character, including Survival.
- `CharacterSelectBox` uses its Revival mode only when Survival is active, `allowRevival` is true and at least one life remains. Otherwise it uses ordinary Character Select mode.
- Ordinary Character Select makes only non-fallen, enabled characters selectable.
- Revival mode makes enabled characters selectable while they are not fully upgraded; fallen portraits are marked visually. Thus revival mode can select a fallen character or strengthen a living one.
- `reviveCharacter()` spends one life. If the chosen character was fallen, it changes that character's state to `PS_NORMAL`. If the chosen character was already alive, it applies two `Character.hitRandomUpgrade()` calls instead. When lives fall below the revival threshold or only one revival candidate remains, the UI returns to ordinary Character Select mode.
- `_allowCharacterRevival` is cleared when character selection starts. It becomes true again at specific gates: starting a new game, completing the designated end-of-world level (`beatLevelHandler`), entering a warp pipe, or continuing after game over. It is not simply re-enabled after every death.

## Web-port discrepancy

The current web port has no per-character fallen-state roster or revival UI. Its death callback consumes a life and reconstructs the same character for every mode. That behavior is incompatible with Survival, where ordinary death marks the current character fallen without spending a life, then routes back through character selection if another character remains alive.

## Implementation requirements

Survival must be implemented as a cohesive campaign state machine rather than a boolean branch in the death callback:

1. Initialize all enabled characters as fallen and expose the initial revival selection with the source-backed one-life cost.
2. Store each character's progression snapshot separately from its `alive`/`fallen` status.
3. On ordinary death, mark only the active character fallen and do not decrement lives; if all are fallen, enter game over, otherwise route to ordinary selection among living characters.
4. Model the source revival gates (new run, eligible end-of-world clear, warp and continue) and the revival-mode candidates.
5. Spend one life for a revival-mode choice; revive a fallen character or apply two source-equivalent random upgrades to a living eligible character.
6. Preserve roster/progression across level rebuilds and include it in save/load state if the port claims campaign continuation parity.
7. Respect enabled-character configuration and Infinite Lives behavior.

## Scope decision

No Survival gameplay change is made in this audit. Implementing only fallen-state tracking would still be incorrect because it would omit the revival mode, its life cost, the upgrade-strengthening option and the source-specific gates that enable it. The audit is the contract for the next cohesive implementation block.

## Acceptance

- Add deterministic tests for all-fallen game over, death without life loss, normal selection filtering, revival costs, upgrade strengthening and each revival gate.
- Add Playwright journeys for initial Survival revival, switching to another living character after death, reviving a fallen character at a permitted gate and roster exhaustion.
- Manual original-versus-port comparison remains required. No release or deployment is authorized.


## Follow-up correction — Infinite Lives revival cost (2026-12-23)

The revival selection now preserves the current life count when the Infinite Lives cheat is enabled. This matches `StatManager.loseLife()`, which returns immediately under `Cheats.infiniteLives`; the same source method is used by `CharacterSelectBox.reviveCharacter()`. The App selection path passes the active cheat setting into the shared Survival selection transition. Regression coverage verifies that ordinary revival still costs one life and Infinite Lives revival costs none.

## Follow-up source verification — continue and Infinite Lives (2026-12-23)

A direct re-read of the checked-in AS3 source confirms two lifecycle details:

- `StatManager.playerDie()` sends Survival deaths with Infinite Lives through the ordinary branch: it restores the current character to `PS_NORMAL` and calls `loseLife()`; `loseLife()` itself returns without decrementing while the cheat is active. The web runtime likewise bypasses its Survival fallen-roster callback when Infinite Lives is enabled and uses the ordinary respawn path.
- `StatManager.continueAfterDyingHandler()` calls `resetAllStats(false)`, resets the current level to the first level of its world, and re-enables character revival. `resetAllStats` recreates the default Survival roster and resets character upgrade/progression vectors. The web continue action starts a fresh Survival state and opens the initial revival selection, rather than carrying the exhausted roster forward.

The current unit suite covers the roster transitions and the Infinite Lives state helper. The browser suite covers initial revival selection and its life cost (including Infinite Lives), but does **not** yet drive a real in-level death through the browser and verify the resulting selection/respawn route. That remains an explicit E2E gap; the unit tests are not evidence that the full death animation and route transition match Flash.

No gameplay code changed in this follow-up. The source-level behavior above was verified against `src/com/smbc/managers/StatManager.as` (`playerDie`, `loseLife`, `continueAfterDyingHandler`, `resetAllStats`) and `src/com/smbc/managers/EventManager.as` (`checkGameOver`, `continueAfterDying`).


## Follow-up parity fix — Survival continue level (2026-12-24)

The original `StatManager.continueAfterDyingHandler()` calls `changeToFirstWorldLevel()`, which changes the current level to level 1 of the same world. The web port previously restarted the exact level where Game Over occurred. The continue action now applies the source rule only in Survival mode; other game modes retain their existing continue destination. Canonical world-level identifiers are converted to `world-1`; custom/noncanonical identifiers are preserved. Regression tests cover ordinary worlds, the final world, multi-digit world numbers, and custom identifiers.


## Browser regression — Survival death handoff (2026-12-24)

Added a Playwright journey that loads a source-shaped Survival save with two living characters, enters SMB 1-1, and uses ordinary gameplay input to trigger the active character's death. The expected handoff is ordinary character selection with the other living hero still selectable, no life decrement, and the fallen status persisted. This exercises the real canvas death callback rather than a test-only death hook. CI is the acceptance check for timing stability; the manual original-versus-port comparison remains outstanding.


### E2E correction — enter the loaded level before driving gameplay (2026-12-24)

The first browser run exposed a setup error in the new test: loading a save opens the pre-level screen, and the test sent movement input before confirming that screen. The runtime intentionally ignores gameplay movement until Enter/Jump/Start advances into the level. The test now asserts the pre-level screen, confirms it with Enter, waits for it to disappear, and only then drives the character toward the in-level death path. This corrects the test setup; it does not change production gameplay code.
