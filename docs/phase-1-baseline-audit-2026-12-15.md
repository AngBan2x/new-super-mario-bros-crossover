# Phase 1 — Baseline audit and stabilization

**Date:** 2026-12-15
**Branch:** `gpt/web-port`
**Initial HEAD:** `d811394acc13ddfedb494d1f5b4f62401d96fdc1`
**Local environment:** Windows 11, Bun 1.4.5, Python 3.15.2, Chromium via Playwright
**Scope:** baseline verification and removal of the clean-checkout test failure. No gameplay behavior was changed.

## Executive result

The working branch was clean and synchronized with `origin/gpt/web-port` at the start of this audit. The local build, type-check, unit suite, asset check and all seven Playwright E2E tests pass.

The exact initial HEAD had a failing GitHub Actions run. The cause was an audio unit test importing a generated, locally ignored music catalog. The test has been changed to use a minimal typed fixture containing the two source-verified warning-cue records. This preserves the resolver assertions without requiring extracted copyrighted music files or the generated runtime catalog to exist in a clean checkout.

The fixture change passes the complete local suite, including with the generated catalog temporarily moved out of its normal path. The fix still needs confirmation by GitHub Actions on the pushed commit; Phase 1 remains open until that check is green.

## Repository state

- Branch: `gpt/web-port`.
- Initial HEAD: `d811394acc13ddfedb494d1f5b4f62401d96fdc1`.
- Initial working tree: clean.
- Initial divergence from `origin/gpt/web-port`: `0 0`.
- Original references under `original/` are ignored by `.gitignore`; no proprietary archive, SWF or extracted media is staged.
- CI workflow: `.github/workflows/ci.yml`; runs install, Vitest, TypeScript, production build, Playwright Chromium and E2E tests.

## Validation ledger

| Check | Result | Evidence / boundary |
|---|---|---|
| `bun run test` before fixture correction | 18 files, 596 tests passed locally | Local generated music catalog existed. |
| `bun run lint` | Passed | `tsc --noEmit`, exit code 0. |
| `bun run build` | Passed | Vite 6.4.6; 1703 modules transformed. |
| `bun run extract:check` | Passed | 573 images, 189 clips, 23 sounds, 3 campaigns verified. |
| `bun run test:e2e` | 7/7 passed | Includes audible GME signal/44.1 kHz, NES and SNES warning transitions, SMB 6-2 pipe round trip, boot, Mario run and Mega Man input smoke coverage. Runtime approximately 3.1 minutes. |
| Exact-HEAD GitHub Actions | Failed | Run [49556385014](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49556385014), commit `d811394acc13ddfedb494d1f5b4f62401d96fdc1`. |
| CI failure root cause | Confirmed | `src/__tests__/audio.test.ts:126` attempted to read missing `public/assets/extracted/music-catalog.json`; `public/assets/` is ignored and the generated music catalog is not committed. 574 tests passed, 5 skipped, one suite failed to load. Remaining CI steps were skipped. |
| Unit suite after fixture correction | Passed | 18 files, 596 tests passed. |
| Clean-catalog independence check | Passed | Temporarily moved the generated `music-catalog.json` out of its path, ran Vitest, restored the file in a `finally` block: 591 passed, 5 skipped, exit code 0. Five skips are retained test skips, not failures. |
| Type-check after fixture correction | Passed | `bun run lint`, exit code 0. |
| Build after fixture correction | Passed | `bun run build`, exit code 0; same bundle-size warning remains. |
| CI after fixture correction | Pending | Must run on the new commit after push. |

### Build warning

The main minified JavaScript chunk is **589.96 kB** (167.62 kB gzip), above Vite's 500 kB advisory threshold. Build succeeds. This is a Phase 7 performance/hardening item unless profiling shows an earlier user-visible impact; do not perform speculative code splitting during baseline stabilization.

### CI configuration observations

- The workflow correctly runs unit tests, type-check, build and Playwright on pushes to `gpt/web-port` and pull requests.
- It does not currently run `bun run extract:check`; asset validation is local-only in the current workflow.
- GitHub Actions emitted a duplicate `vite` dependency warning because `vite` appears in both `dependencies` and `devDependencies`. This is a package-manifest hygiene item; it did not cause the CI failure.
- The CI failure occurred before type-check, build or Playwright, so no green result can be inferred for those CI steps on the initial HEAD.

## Corrective change made

### Audio unit-test fixture

File: `src/__tests__/audio.test.ts`

- Removed the test's dependency on the generated `public/assets/extracted/music-catalog.json`.
- Added a small typed `OriginalMusicCatalog` fixture for:
  - NES `GameSuperMarioBros / SngSecondsLeft`, track 9, NSF bank.
  - SNES `GameSuperMarioBrosSnes / SngTimeUpWarning`, SPC bank.
- The identifiers, resource classes, formats, lengths and SHA-256 values were copied from the local generated catalog produced from the original SWF extraction; they are not guessed.
- The tests still exercise `resolveTimeWarningIntroMusic()` and assert the selected game, cue, track, format, slot and available resource metadata.
- The fixture does not package or commit the actual NSF/SPC copyrighted media.
- Local validation passed both with the normal generated catalog and with that catalog temporarily unavailable.

This is a test-isolation correction, not a change to runtime audio behavior.

## Existing parity backlog confirmed by current documentation

The following are documented gaps and must remain open until later code inspection and acceptance demonstrate closure:

### Gameplay / world
- Repeat the user's reported green-spring scenario in The Lost Levels 2-1 with the same conditions and record post-fix behavior. The source-backed Simon movement correction and the high-speed landing regression exist, but the original-versus-port manual acceptance remains pending.
- Complete original `Enemy.die()` lifecycle: statistics, armor/drop rules, status cleanup and source-specific effects.
- Model state/frame-aware `hRect2` and attack rectangles according to original hit-test categories.
- Continue full collision and object-interaction acceptance for blocks, hazards, pipes, pickups and stage transitions.
- Resolve the vertical sprite-offset investigation from registration-point and MovieClip metadata; no global 32 px shift is justified by current evidence.

### Characters / weapons
- Mega Man/Bass: Energy Balancer acquisition, full remaining weapon firing behaviors, original refill freeze semantics and manual HUD/gameplay comparison remain open. The selection/HUD port and energy pools are partially implemented; do not call the full weapon system complete.
- Bill: manual comparison across weapons, poses, directions, cadence, collision and audio remains open; Flare-specific audio was not established by extracted SWF evidence.
- Link: complete side-by-side trajectory/timing and special enemy bookkeeping acceptance despite implemented range/pickup/stop corrections.
- Ryu: map and validate Fire Dragon Ball behavior.
- Mario/Luigi: map and validate the distinct thrown hammer behavior.
- Samus, Simon and Ryu: finish ammo pickup/capacity and remaining character-specific weapon behavior where audits mark it pending.

### Rendering / scenery
- Green bush animation and daytime wave odd/even construction sequencing remain documented renderer discrepancies requiring a shared timer/session model and manual comparison.
- Night/lava wave animation still needs a separate source-to-port comparison.
- Flagpole four-frame sequence has a code correction; shared timer/freeze synchronization still needs manual validation.

### Audio
- Full original-versus-port acoustic comparison is still unavailable.
- Finish sample-position and loop-phase acceptance where worker-level tests do not establish acoustic equivalence.
- Preserve the existing successful browser coverage for 44.1 kHz output, NES/SNES warning sequence, pause/resume and pipe slot transitions; do not overstate it as complete audio parity.

### Acceptance coverage
- The seven current E2E tests are valuable but bounded. They do not yet cover every campaign, level, enemy, character, weapon, boss, gamepad route, death/respawn or win/game-over state.
- The Playwright smoke tests do not establish pixel-perfect rendering or full original gameplay parity.
- Manual comparison against the original remains a required gate for visual, timing-sensitive and acoustic behavior.

## Phase 1 exit checklist

- [x] Confirm branch, initial HEAD, clean tree and remote synchronization.
- [x] Run unit tests, type-check, build and extracted-asset verification.
- [x] Run all current Playwright E2E tests with the original assets locally available.
- [x] Inspect the exact-HEAD GitHub Actions runs and retrieve the failure logs.
- [x] Remove the unit-test dependency on an ignored generated music catalog.
- [x] Prove the unit suite passes when that generated catalog is unavailable.
- [x] Commit and push the test-isolation and explicit E2E asset-prerequisite corrections.
- [x] Confirm GitHub Actions passes on exact HEAD `bdb5426ae875e3c4d32d8bb0c95047bab808b552` (run `49598699822`).
- [x] Keep `extract:check` local-only because a clean hosted checkout intentionally lacks the original source assets; document the requirement and keep the CI boundary explicit.
- [x] Reconcile the high-priority spring, GME slot, hRect2 and Link boomerang audit records; update stale browser-coverage statements and hand remaining known gaps to the [Phase 1 discrepancy ledger](./phase-1-parity-discrepancy-ledger-2026-12-15.md).

## Recommended next action

Finish reconciling the highest-priority gameplay audit records against current code and regression tests. Then close Phase 1 and start Phase 2 with the still-open, evidence-backed gameplay discrepancies. Manual original-versus-port acceptance remains required where noted.
## Follow-up — clean-checkout Playwright asset requirements (2026-12-15)

The CI run on commit `2999989aef17014c4c08a2238dbee581967d9deb` completed but failed in four E2E tests. The unit suite (591 passed, 5 skipped), TypeScript check and production build all passed. The four browser failures were:

- NES GME signal: no non-silent output was observed.
- NES 100-second warning: expected NSF track start was never posted.
- SNES 100-second warning: the warning SPC request was never made.
- SMB 6-2 pipe transition: the Level Select UI did not contain the requested level.

Inspection of the clean-checkout workflow and repository ignore rules confirmed the common cause: `public/assets/` is intentionally ignored and contains the extracted runtime data. The exact local prerequisites were verified on the linked Windows workspace:

- `public/assets/extracted/music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf`
- `public/assets/extracted/music/446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc`
- `public/assets/extracted/campaigns/levelDataSmb.xml`
- `public/assets/extracted/assets-manifest.json`

No application/runtime behavior was changed. The four E2E cases now check their exact prerequisites before browser startup and report an explicit Playwright skip if the local original assets are absent. The smoke tests remain unconditional. The helper and policy are documented in `docs/ci-original-assets.md`.

### Follow-up validation

| Check | Result | Evidence / boundary |
|---|---|---|
| `bun run lint` | Passed | `tsc --noEmit`. |
| `bun run test` | 18 files, 596 passed | All unit tests passed. |
| `bun run build` | Passed | 1703 modules; existing 589.96 kB chunk advisory remains. |
| Full local `bun run test:e2e` with original assets | 7/7 passed | Real NSF/SPC audio, warning transitions, SMB 6-2 pipe round trip and three smoke tests; 3.3 minutes. |
| Simulated clean-checkout E2E | 3 passed, 4 skipped | Temporarily moved only the four prerequisite files, ran the full Playwright suite, and restored every file in a `finally` block. The four asset-dependent tests were reported skipped; boot, Mario and Mega Man smoke tests passed. |
| CI for `bdb5426ae875e3c4d32d8bb0c95047bab808b552` | Passed | Run [49598699822](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49598699822); all workflow steps completed successfully. |

This clean-checkout skip behavior is an explicit test-environment boundary, not evidence that the skipped original-media flows passed in hosted CI. Their successful local 7/7 run is recorded separately. The original extracted assets remain ignored and uncommitted.

## Phase 1 status after follow-up

- [x] Unit-test fixture is independent of the generated music catalog.
- [x] Asset-dependent Playwright tests have explicit exact-file prerequisites and clean-checkout skip reasons.
- [x] Full local E2E passes with the original extracted assets.
- [x] Clean-checkout behavior verified: three smoke tests pass and four asset-dependent tests skip transparently.
- [x] Confirm GitHub Actions run `49598699822` succeeds on exact HEAD.
- [ ] Reconcile remaining parity audit documents against current implementation before Phase 2.

Phase 1 exit criteria are satisfied: local checks are reproducible, clean-checkout E2E behavior is explicit, exact-HEAD CI is green, and the prioritized discrepancy ledger carries the remaining known issues into Phase 2. This closes baseline stabilization; it does not claim that all historical gameplay parity issues are fixed.

### Final CI result for the asset-gating correction

GitHub Actions run [49598699822](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49598699822) completed with **success** on exact commit `bdb5426ae875e3c4d32d8bb0c95047bab808b552`. Every workflow step passed, including the clean-checkout Playwright suite. The run's successful Playwright result means the unconditional smoke tests passed and the four tests whose original extracted prerequisites are unavailable were explicitly skipped by their test guards; it does not claim that the original-media tests executed in hosted CI.

### Targeted parity-audit reconciliation

The following audit claims were checked against current implementation and regression tests:

- **Simon green spring:** `physics.ts` retains the source-specific `launchedFromGreenSpring` movement override; `physicsCollision.test.ts` covers direct air-control velocity and flag cleanup. Source-backed movement/physics corrections are present. Manual identical-condition comparison with the original remains pending.
- **High-speed green-spring landing:** the downward tile solver scans crossed foot rows rather than checking only the final row; the regression test covers Simon at `VY=2000` over a 50 ms update. The specific TLL 2-1 platform landing still requires the user's in-game comparison.
- **Ryu spring flip:** `ryuSpringFlipActive` and `ryuSpringFlipElapsed` remain in the entity/physics/renderer path; tests cover the five-frame loop continuing after the 400 ms timer, clearing on landing, and attack priority. This closes the documented timer-versus-animation defect, not all Ryu animation parity.
- **Secondary `hRect2`:** the audit remains current and open. The current engine search found no runtime `hRect2` collision model or frame/state-aware attack-rectangle system; only asset metadata references remain. No speculative universal hitbox expansion was introduced.

This is a targeted reconciliation of the high-priority spring, GME, hitbox and Link boomerang audits. Older records that still describe unimplemented or manually unaccepted behavior are preserved as open items in the discrepancy ledger; no historical correction is promoted to full parity without current evidence.
