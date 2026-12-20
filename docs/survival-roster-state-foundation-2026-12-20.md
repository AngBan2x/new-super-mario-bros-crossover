# Survival Roster State Foundation — 2026-12-20

## Scope

This change introduces the pure campaign-state foundation for Survival. It does not yet connect the state to the React menu or the gameplay death callback; Survival is therefore not yet considered implemented.

## Source contract applied

The state model follows the original ActionScript contracts already recorded in [the source audit](./survival-campaign-roster-revival-source-audit-2026-12-20.md). `SavedRunData` now also has an optional `survivalState` field, and the storage round-trip test covers roster/gate persistence; App-level save/load wiring is still pending.



- Every enabled character starts fallen, and the new-run revival gate starts open.
- Ordinary death marks only the active character fallen and does not decrement lives.
- Infinite Lives bypasses the fallen transition.
- Ordinary selection exposes living enabled characters only.
- Revival selection exposes fallen characters and living characters that are not fully upgraded.
- A revival selection costs one life; it revives a fallen character or signals that a living character must be strengthened.
- The revival gate is consumed by a selection and must be explicitly opened by a source-backed gate.

The original source's strengthening operation is two calls to `Character.hitRandomUpgrade(charNum, false)`; the TypeScript upgrade selection/application is deliberately not approximated in this foundation.

## Implementation

Added `src/engine/survival.ts` with pure functions for:

- creating the initial fallen roster and enabled-character subset;
- applying character death and Infinite Lives behavior;
- resolving ordinary/revival selection candidates;
- checking roster exhaustion;
- opening revival gates;
- consuming a selection and returning the exact life-cost / revive / strengthen decision.

## Verification

`src/__tests__/survival.test.ts` covers initial roster state, revival cost, ordinary selection, fallen filtering, roster exhaustion, Infinite Lives, gate behavior, strengthening eligibility and fully-upgraded exclusion.

This is a foundation slice only. Pending integration includes gameplay death routing, menu UI, source-equivalent random upgrades, stage/world/warp/continue gates, saved-run persistence and Playwright journeys. No release or deployment is authorized.
