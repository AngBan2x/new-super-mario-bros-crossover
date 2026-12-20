# Mega Man / Bass Hero Reconstruction Lifecycle — 2026-12-20

## Scope

Audit whether Charge Kick slide state, its visual/combat bookkeeping, or unrelated character state survives a hero reconstruction during an area transition, checkpoint/death respawn, or level rebuild.

## Source and port findings

- Original `MegaManBase.as` owns `chargeKickGraphic` as a character-instance field. `endSlide()` destroys the graphic and clears its reference when leaving `ST_SLIDE`; the previous lifecycle audits cover the state transitions that invoke it.
- The web port's `GameCanvas.tsx` rebuilds the destination area through `buildGameStateFromParsedLevel()`. The new state receives a `carryPlayer` projection containing progression/resource fields (power tier, subweapon, weapon unlocks/energy, refill state, upgrades, ammunition and HP), not the old hero object wholesale.
- `levels.ts:createHeroEntity()` constructs a fresh `HeroEntity` field-by-field. It carries selected same-character progression and preferences, while movement, animation, pipe/goal/death state and Charge Kick slide fields are not copied. `chargeKickGroundHitIds` is explicitly initialized to an empty array.
- Death/checkpoint respawn similarly creates a new game state without passing the previous hero as `carryPlayer`; game-over instead changes mode and does not rebuild the player.
- Area visual cache restoration restores area-owned runtime collections after the new state is created; the code comment explicitly retains the newly created hero and level-scoped timers.
- No stale `chargeKickGraphic` object can be retained by the port's reconstructed hero: rendering derives the Charge Kick effect from current hero state rather than storing a separately owned display-object reference.

## Regression coverage

`superarmcleanup.test.ts` now reconstructs both Mega Man and Bass from a deliberately populated slide/Charge Kick state and verifies:

- slide endpoint/direction and Charge Kick active/started/elapsed/hit state do not transfer;
- ground-hit de-duplication starts empty;
- carried Super Arm brick state does not transfer;
- unlocked weapon, weapon energy, Attack/Special swap and Charge Kick secondary preference remain intact.

## Conclusion

The audited reconstruction paths already establish a fresh hero and do not expose a reproducible stale Charge Kick reference. This block adds regression coverage and documents the lifecycle contract; it does not change runtime behavior.

## Verification boundary

Automated tests validate the entity reconstruction contract. This does not replace manual Flash comparison of the full gameplay transition or constitute full-game parity acceptance. No release or deployment is authorized by this work.
