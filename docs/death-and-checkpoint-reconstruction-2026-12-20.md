# Death and Checkpoint Reconstruction Contract — 2026-12-20

## Original ActionScript evidence

- `Character.die()` dispatches `EVENT_MNGR.playerDie()` before the death animation timer completes.
- `StatManager.playerDie()` decrements a life and sets the player's power state to `PS_NORMAL` outside Survival mode. In Survival mode it marks that character `PS_FALLEN` instead.
- `EventManager.checkGameOver()` calls `level.reloadLevel()` when the campaign still has a playable life/character; otherwise it enters game over.
- `Level.reloadLevel()` selects the saved halfway/checkpoint area when `shouldStartAtCheckPoint` is true, otherwise the first playable area (or the post-intro area).
- `Level.loadNewLevel()` and `ScreenManager.loadNewLevel()` clear level/area statistics and rebuild the level. `StatManager.resetLevelStats()` clears only level/area statistics.
- `StatManager.saveStartLevelStats()` snapshots obtained/available/stored upgrades, ammunition reserves and player-state vectors at level start. Those campaign progression collections are not cleared by `resetLevelStats()` or the ordinary non-Survival death path.

## Port discrepancy and correction

The web port's `onPlayerDeath` rebuilt the level with score, coins and lives but omitted `carryPlayer`. This reset weapon unlocks, upgrades and character-specific ammunition even though the original's campaign progression collections survive an ordinary death/reload.

Added `getHeroDeathCarry()` as a deliberately narrower projection than area reconstruction:

- Retains character identity, selected subweapon, unlocked weapons, upgrade state, weapon energy and character-specific ammunition/resources.
- Retains Mega Man/Bass control preferences held on the hero model.
- Does not carry power tier, HP or transient Mega Man refill timers/queues. Power tier returns to the constructor baseline; this matches the source's non-Survival `PS_NORMAL` reset. The port's HP model has no one-to-one AS3 field mapping established by this audit, so its constructor baseline is preserved without claiming a source-level HP equivalence.
- Does not carry movement/combat transients such as Charge Kick slide state or a carried Super Arm brick.

The death callback now supplies this projection to `buildGameStateFromParsedLevel`, while same-area/area-transition reconstruction continues using the broader `getHeroReconstructionCarry()` contract.

## Coverage and limits

- Regression tests verify Mega Man progression and Classic control preferences survive death reconstruction while power tier resets.
- Regression tests verify Link bombs/arrows, Samus missiles, Simon hearts and Ryu ninjitsu reserves survive death reconstruction.
- Existing reconstruction tests continue to cover transient-state cleanup.
- The original Survival campaign marks a dead character `PS_FALLEN` rather than normalizing it; this change does not claim to implement the full Survival character-roster lifecycle.
- Full Flash comparison remains pending. No release or deployment is authorized.
