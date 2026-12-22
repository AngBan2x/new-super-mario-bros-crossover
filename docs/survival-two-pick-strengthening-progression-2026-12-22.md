# Survival two-pick strengthening progression — 2026-12-22

## Scope

Adds a pure projection for two sequential selections from the character's available upgrade tiers. This is only the tier-selection portion of the original Survival revival-strengthening sequence; it is deliberately not wired to the revival UI and does not apply pickup effects.

## Behavior

For each of up to two tier-based selections, the helper:

1. Selects an unviewed available upgrade using the existing tier selector.
2. Runs the same progression bookkeeping as pickup spawn (prepareSurvivalUpgrade).
3. Records the selected upgrade as obtained (recordSurvivalUpgradeObtained) before making the next selection. With selection context supplied, the same sequence also observes Mushroom/Fire Flower priority and max-tier fallback rules.

That ordering matters: an explicit replacement such as Sophia's Wall Climb → Ceiling Climb can become eligible for the second pick. The helper returns fewer than two picks if no tier candidate remains; it does not invent a max-tier reward.

The selection now accepts the original context inputs (`canGetMushroom`, MarioBase identity, Classic power-up mode and character ID). It applies Mushroom first when not already obtained, then Fire Flower for MarioBase characters or Classic power-up mode, before tier selection. When no tier remains it uses the existing character fallback catalog: Link randomly receives arrow/bomb ammo; Mega Man/Bass receive weapon energy; Samus receives missile ammo; Sophia randomly receives homing-missile/missile ammo; characters without a source fallback return no pickup. Fallback ammo/energy pickups are returned as rewards but are not recorded as permanent upgrades or added to the viewed-upgrade set. These are selection rules only; caller state must still supply the actual character context. When a selected Mushroom or Classic Fire Flower is recorded, the projection also records its statically declared character bonus bundle; runtime-selected weapon IDs must be supplied explicitly in the context.

## Tests

- Two distinct candidates from one tier.
- Replacement eligibility between the first and second selection.
- Exhaustion before a second selection.
- Mushroom and Fire Flower priority across consecutive selections.
- MarioBase/Classic power-up-mode Fire Flower conditions.
- Character-specific max-tier fallback selection and characters with no fallback.
- Max-tier ammo/energy rewards do not mutate permanent upgrade progression.
- Modern Mushroom and Classic Mushroom/Fire Flower bonus bundles are recorded, including caller-resolved runtime weapon IDs.
- Input progress remains immutable.

## Safety boundary

The result now models the source selection order when the caller supplies character context. It still does not invoke applyPickupToHero, grant an effect that is absent from the runtime, persist state, or enable revival strengthening in the UI. Classic character-specific Mushroom/Fire Flower bonus-upgrade bundles are now represented in the progression projection. Loss bundles, effects, persistence and runtime context wiring remain open. Original-game comparison and exact-commit CI remain required.

## CI dispatch note

The implementation commit was created through Git's data-object/ref API, which does not emit the GitHub Actions `push` event. The follow-up documentation commit uses the repository contents API so the branch receives a normal push event and the configured CI workflow can validate the complete branch head.

## Source-order verification

The original Pickup constructor calls StatManager.prepareNextUpgrade for ordinary upgrade pickups before the pickup is applied. StatManager.addCharUpgrade then records the obtained upgrade and adds its declared replacement when eligible. The projection follows that ordering between its two tier selections. Mushroom and Fire Flower use their own pickup classes and are handled by the separate getRandomUpgrade priority branch noted above.


## CI dispatch note

The implementation commit was assembled through Git's data-object/ref API and therefore does not emit a GitHub Actions `push` event. This documentation follow-up is written through the repository contents API to dispatch CI for the updated branch head.


The latest progression correction also verifies that max-tier ammo/energy pickups do not enter the permanent obtained/viewed upgrade state.
