# Survival two-pick strengthening progression — 2026-12-22

## Scope

Adds a pure projection for two sequential selections from the character's available upgrade tiers. This is only the tier-selection portion of the original Survival revival-strengthening sequence; it is deliberately not wired to the revival UI and does not apply pickup effects.

## Behavior

For each of up to two tier-based selections, the helper:

1. Selects an unviewed available upgrade using the existing tier selector.
2. Runs the same progression bookkeeping as pickup spawn (prepareSurvivalUpgrade).
3. Records the selected upgrade as obtained (recordSurvivalUpgradeObtained) before making the next selection.

That ordering matters: an explicit replacement such as Sophia's Wall Climb → Ceiling Climb can become eligible for the second pick. The helper returns fewer than two picks if no tier candidate remains; it does not invent a max-tier reward.

The original StatManager.getRandomUpgrade has additional priority branches that this helper does not yet model: it can choose Mushroom and Fire Flower based on the active power-up state, character type and Classic Mode. It also returns character-specific max-tier fallback pickups when no tier remains. Both branches remain pending integration and must be resolved before this helper can represent the complete original selection algorithm.

## Tests

- Two distinct candidates from one tier.
- Replacement eligibility between the first and second selection.
- Exhaustion before a second selection.
- Input progress remains immutable.

## Safety boundary

The result models tier progression only. It does not implement the Mushroom/Fire Flower priority branch, max-tier fallback selection, invoke applyPickupToHero, grant an effect that is absent from the runtime, persist state, or enable revival strengthening in the UI. Original-game comparison and exact-commit CI remain required.

## CI dispatch note

The implementation commit was created through Git's data-object/ref API, which does not emit the GitHub Actions `push` event. The follow-up documentation commit uses the repository contents API so the branch receives a normal push event and the configured CI workflow can validate the complete branch head.

## Source-order verification

The original Pickup constructor calls StatManager.prepareNextUpgrade for ordinary upgrade pickups before the pickup is applied. StatManager.addCharUpgrade then records the obtained upgrade and adds its declared replacement when eligible. The projection follows that ordering between its two tier selections. Mushroom and Fire Flower use their own pickup classes and are handled by the separate getRandomUpgrade priority branch noted above.
