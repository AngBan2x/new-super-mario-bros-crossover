# Survival Roster State Foundation — 2026-12-20

## Scope

This document records the original pure state-model slice. Runtime integration has since been completed for initial selection, ordinary death, living-only selection, roster exhaustion, stage/warp gates and saved-run persistence. See [Survival Runtime Integration](./survival-runtime-integration-2026-12-20.md) for the current behavior and remaining limitations.

## State model

Added `src/engine/survival.ts` with pure functions for:

- creating the initial fallen roster and enabled-character subset;
- applying character death and Infinite Lives behavior;
- resolving ordinary/revival selection candidates;
- checking roster exhaustion;
- opening revival gates;
- consuming a selection and returning the exact life-cost / revive / strengthen decision;
- recognizing source-backed world-end revival gates.

The model remains deliberately separate from React and GameCanvas so its lifecycle can be tested deterministically.

## Verification

`src/__tests__/survival.test.ts` covers initial roster state, revival cost, ordinary selection, fallen filtering, roster exhaustion, Infinite Lives, gate behavior, strengthening eligibility and the safety guard that blocks unsupported living-character strengthening.

The source-equivalent two-upgrade strengthening algorithm is still pending. No release or deployment is authorized.
