# Survival two-pick strengthening progression — 2026-12-22

## Scope

Adds a pure projection for the original Survival revival-strengthening sequence: two sequential calls to the upgrade-selection lifecycle. This is deliberately not wired to the revival UI and does not apply pickup effects.

## Behavior

For each of up to two selections, the helper:

1. Selects an unviewed available upgrade using the existing tier selector.
2. Runs the same progression bookkeeping as pickup spawn (prepareSurvivalUpgrade).
3. Records the selected upgrade as obtained (recordSurvivalUpgradeObtained) before making the next selection.

That ordering matters: an explicit replacement such as Sophia's Wall Climb → Ceiling Climb can become eligible for the second pick. The helper returns fewer than two picks if no candidate remains; it does not invent a max-tier reward. Source-backed max-tier fallback selection remains a separate pending integration step.

## Tests

- Two distinct candidates from one tier.
- Replacement eligibility between the first and second selection.
- Exhaustion before a second selection.
- Input progress remains immutable.

## Safety boundary

The result models progression state only. It does not invoke applyPickupToHero, grant an effect that is absent from the runtime, persist state, or enable revival strengthening in the UI. Original-game comparison and exact-commit CI remain required.

## CI dispatch note

The implementation commit was created through Git's data-object/ref API, which does not emit the GitHub Actions `push` event. The follow-up documentation commit uses the repository contents API so the branch receives a normal push event and the configured CI workflow can validate the complete branch head.
