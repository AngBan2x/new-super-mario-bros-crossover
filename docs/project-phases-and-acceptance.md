# Project phases and acceptance gates

## Project objective

Deliver a modern web port that reproduces **Super Mario Bros. Crossover v3.1.21** as faithfully as the available original-game evidence allows. The original AS3 implementation, SWF metadata, extracted manifests and reproducible observations are the behavioral reference. Do not claim global 1:1 parity without the corresponding automated and manual evidence.

## User decisions and observations

These are project-level requirements, not suggestions:

1. The target is a functional 1:1 port of the original game, while using modern web architecture, engineering standards and development practices.
2. Work should be proactive. If the user says to continue and no user action is required, continue with the next justified task rather than pausing for routine confirmation.
3. Record implementation decisions, observations, evidence, tests and remaining limitations in the repository in the appropriate documentation.
4. Keep changes atomic: focused implementation/documentation commits, explicit file staging, review before commit, and push the active branch after validation.
5. Use Playwright for browser validation wherever practical, while recognizing that automated tests do not replace original-versus-port manual acceptance.
6. **Release veto / final acceptance belongs exclusively to the user.** Do not publish a release, tag a final version, deploy to production, or otherwise present the project as released until the user personally tests the candidate and explicitly gives approval. Passing CI, an internal QA assessment, or a prepared build does not constitute that approval.
7. Phase 7 may prepare and validate release candidates and distribution artifacts, but production release/deployment remains blocked until the user's explicit approval.

## Phase plan

| Phase | Scope | Exit criteria | Status |
|---|---|---|---|
| 1. Baseline audit and stabilization | Verify branch/repository state; inspect current audits and known gaps; run unit tests, type-check, build, asset validation and Playwright; inspect exact-HEAD CI; remove environment-dependent test assumptions without committing proprietary assets. | Reproducible local checks; clean-checkout tests; CI green on exact HEAD; prioritized evidence-backed discrepancy ledger; known warnings and manual acceptance gaps documented. | Complete — local validation passes; clean-checkout E2E behavior is explicit; exact-HEAD CI green; open discrepancies handed to the ledger. |
| 2. Core gameplay and world parity | Physics, movement, collision, springs, pipes, blocks, pickups, enemies, damage/death, level transitions and stage progression. | Source-backed contracts and deterministic regressions for each corrected discrepancy; representative browser gameplay tests; manual comparison for visual/timing-sensitive behavior. | In progress — Link/Samus/Sophia enemy ammo drops are source-backed and tested; remaining death stats/visuals, Simon TLL 2-1 spring acceptance, and state/frame-aware hitboxes are next. |
| 3. Character, weapon and ability parity | Complete character-specific movement, attacks, projectiles, ammo/energy, upgrades, damage, special states and HUD contracts. | Each playable character and each implemented weapon has a source-to-port matrix, automated coverage and explicit manual acceptance cases; unsupported mechanics are not misrepresented as complete. | In progress — Ryu Fire Dragon Ball, Mega Man/Bass Pharaoh Balloon and the first Charge Kick slide/damage slice have source-backed implementation and deterministic coverage; Super Arm now has tested empty-Brick pickup and throw creation/cost foundations plus an initial source-parameterized projectile/impact/debris runtime; it is now selectable in the normal primary cycle after its source upgrade pickup. The source Classic Mode contract is implemented for the currently supported secondary weapons: the port resolves the configured unlocked secondary, maps Attack/Special according to the swap state, applies Bass's immediate Select toggle and Mega Man's 350ms hold/quick-release Rush Coil behavior, and wires Charge Kick's secondary toggle/energy-gated slide activation. Super Arm can be picked up and thrown from its effective secondary button, including swapped mapping. The source `megaManWeapon`/`bassWeapon` preferences and defaults are modeled, persisted, and configurable from General Options; the cycle follows the original order including Magma Bazooka. Magma Bazooka now has source-backed normal/charged three-projectile volleys, 2/12 energy costs, 100/300 damage, the 1,450ms full-charge threshold, skin-specific muzzle offsets, exact 30fps sprite loops and defeat-only charged pass-through. Its source SFX payload is absent from the supplied SFX manifest, so no substitute sound was added. Charge Kick's base slide now uses the source 300px/s and 125px distance with endpoint clamping, including water and left-facing movement. Remaining: ceiling-above-slide behavior, source skin-specific slide restrictions and shooting-state guards, exact graphic/hitbox attachment, and original-versus-port manual acceptance for Mega Man/Bass weapons. Current working-tree verification: 796/796 tests, type-check, build and Playwright 5/5 passed. GitHub Actions passed for code commit `e341945` (run `50061770578`) and documentation commit `4a826cc` (run `50061870684`). A dedicated remappable `special` input (source `spcBtn`) is captured for keyboard/gamepad and cycles Mega Man/Bass primary weapons forward outside classic mode; Pharaoh/Charge Kick browser and manual acceptance, Ryu/Charge Kick sound payload recovery, Magma Bazooka manual acceptance and missing source SFX recovery remain pending. |
| 4. Rendering, animation and interface parity | Sprite registration/anchors, frame sequences, hitboxes, scenery animation, HUD, title/demo, menus, transitions, pause and game-over presentation. | Deterministic frame/timer tests where possible and browser comparisons at the original 512×480 stage; no unexplained global visual offsets. | Planned |
| 5. Audio parity | Music resources/catalog, GME behavior, SFX, gains, sample rate, transitions, pause/resume, loop behavior and synchronization. | Resource and worker tests, browser audio signal checks, and source-backed event/sequence comparisons; acoustic differences explicitly recorded where direct original capture is unavailable. | Planned |
| 6. Full-game acceptance | Campaign progression, level coverage, characters, menus, controls, gamepad, special states, saves, browser compatibility and regression matrix. | End-to-end journeys cover the actual supported game flow; all known high-priority discrepancies are fixed or explicitly accepted as limitations; manual comparison evidence is recorded. | Planned |
| 7. Hardening and release-candidate preparation | Performance, bundle size, browser/device compatibility, accessibility basics, security/privacy review, CI reliability, documentation and packaging. | Reproducible candidate artifacts and complete QA evidence. **No public release, final tag or production deployment until the user personally tests the candidate and explicitly approves it.** | Planned — release gate is user-controlled |

## Evidence and status vocabulary

- **Observed:** directly seen in a recording, runtime, source or command output.
- **Confirmed:** supported by the original AS3/SWF contract or repeatable test evidence.
- **Implemented:** code exists; this alone does not imply acceptance.
- **Automated verified:** a named test/check passed on a specific commit.
- **Manual accepted:** the user or a recorded authorized manual comparison confirms the behavior under stated conditions.
- **Pending:** implementation, evidence or acceptance is incomplete.
- **Hypothesis:** plausible but not established; do not implement as fact.

## Mandatory release gate

The release gate is intentionally independent of technical readiness:

- The assistant may build, test, package and present a release candidate.
- The assistant may not publish a release or deploy to production before explicit user approval.
- The user must personally test the candidate.
- Only the user's explicit approval after that test unlocks release/deployment.
- If the user reports discrepancies, return to the relevant implementation phase and repeat validation.

## Branch and source constraints

- Active implementation branch: `gpt/web-port`.
- `claude/web-port-scaffold` and `gemini/web-port` are reference-only.
- Original AS3 under `src/com/` and original binary files are reference material; do not edit or execute the original SWF/EXE. Inspect them statically only.
- Keep original ZIPs, SWFs and extracted copyrighted media local and ignored by Git. Do not add them to commits.
- Follow `development-rules.md` for evidence, regression tests, documentation, Git hygiene and validation.
