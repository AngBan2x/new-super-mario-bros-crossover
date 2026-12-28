# Phase 1 — Evidence-backed parity discrepancy ledger

**Date:** 2026-12-15
**Branch:** `gpt/web-port`
**Baseline CI:** [run 49598699822](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49598699822), successful on `bdb5426ae875e3c4d32d8bb0c95047bab808b552`.
**Purpose:** Carry verified open discrepancies into implementation phases without treating old audit notes as current test coverage.

## Priority 1 — Core gameplay / world

| Item | Current evidence and implementation state | Remaining acceptance / next action |
|---|---|---|
| Campaign-mode runtime lifecycle | Standard returns to character select between cleared stages and persists per-character progression snapshots. Random Character reselects on normal next-level transitions and ordinary death/reload. Survival's fallen roster, no-life-loss character death, living-character handoff, revival gate state, one-life revival selection, save/load persistence and roster-exhaustion Game Over are implemented. Browser coverage now exercises living-character handoff and final-roster exhaustion (CI run [51648399436](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/51648399436), successful). See [campaign-mode audit](./campaign-mode-runtime-parity-audit-2026-12-20.md), [Standard carry implementation](./standard-mode-character-carry-implementation-2026-12-20.md), [Survival source audit](./survival-campaign-roster-revival-source-audit-2026-12-20.md) and [Survival runtime integration](./survival-runtime-integration-2026-12-20.md). | Remaining: source-equivalent two-upgrade revival strengthening is not wired into the selection UI/effect dispatcher; expand browser acceptance for world-boundary revival and Standard/Random Character transitions, then perform original-versus-port manual checks. |
| Simon green-spring trajectory and landing | Source-backed Simon stats/direct air control and high-speed crossed-row landing solver are implemented. Deterministic regressions cover Simon's 2000 px/s fall and 50 ms crossing. See [Simon audit](./simon-green-spring-parity-audit-2026-12-11.md) and [high-speed landing audit](./green-spring-high-speed-landing-audit-2026-12-12.md). | Dedicated browser journey for The Lost Levels 2-1 with Simon, same spring/boost/input conditions, followed by original-versus-port manual acceptance. Damage-state recovery is not a complete Simon-specific model. |
| Enemy death lifecycle and drops | Source-backed Link/Samus/Sophia drops and StatManager counters; character-specific Link/Simon/Samus/Bill/Ryu/Mega Man/Bass/Mario/Sophia death clips; SamusGuts debris; Bowser world-specific death and axe/bridge collapse clips. See [enemy death/drop audit](./enemy-death-drop-parity-audit-2026-12-15.md). | Configurable drop-rate offset/debug override, general-purpose property/status/hit-test/color-cycle registries not modeled by the port, and original-media/manual acceptance. Link FLASH_GENERAL palette cycling and BowserAxe map-skin start delay now read their extracted palette sheets; Chromium canvas validation matched 242,501 source-frame pixels with zero mismatches. Full React-game live-play acceptance remains open; see [palette visual runtime validation](./palette-visual-runtime-validation-2026-12-28.md). No generic drop tables are invented for empty source arrays. |
| State/frame-aware secondary hitboxes | `SpriteFrame` now types all three extracted rectangles. Link sword attacks consume source `ARect` vs frame-selected `hRect`/`hRect2` for Bowser, BowserFake, KoopaGreen, KoopaRed and HammerBro. Transform/frame regressions pass. See [hRect2 source-contract audit](./secondary-hitbox-hrect2-audit-2026-12-13.md) and [Link melee integration](./link-melee-sprite-hitbox-integration-2026-12-15.md). | Complete original `checkAtkRect` and hit-test category lifecycle, Koopa/HammerBro state registration, Simon/Ryu melee `aRect`, previous-frame `hRect2` bounds and broader RyuProjectile primary/secondary handling. Simon/Ryu's original ahRect values are code-defined rather than the manifest aRect; see [Simon/Ryu audit](./simon-ryu-melee-hitbox-source-audit-2026-12-15.md). Reconcile the shared source damage/HP scale before porting those attacks. Ryu Windmill Shuriken now uses extracted projectile/enemy rectangles and the 250ms `MIN_HIT_DELAY_TMR` for the five source clips; see [Ryu audit](./ryu-windmill-shuriken-hrect2-parity-2026-12-15.md). Do not widen every projectile or melee AABB. |
| Collision / interaction completeness | Existing deterministic coverage includes tile collision, springs, blocks, projectiles, pipes and pickups; Playwright now verifies an SMB 6-2 real pipe round trip. | Extend acceptance to hazards, enemy lifecycle, damage/death, stage transitions and representative character-specific interactions. |

## Priority 2 — Character / weapon parity

| Item | Current evidence and implementation state | Remaining acceptance / next action |
|---|---|---|
| Mega Man / Bass | Primary weapon selection, reverse cycling, HUD icons/energy bars and per-weapon energy pools are implemented and covered by tests. | Energy Balancer, remaining firing behaviors, original refill freeze semantics and manual HUD/gameplay comparison. |
| Link boomerang | Source-backed trajectory, boundary reversal, eligible pickup capture/follow/delivery and 3-second enemy stop are implemented with deterministic tests. | Browser/manual boomerang journey, Bowser's original hit-object bookkeeping, exact stop-effect start/expiry frame, and visual comparison. |
| Samus / Simon / Ryu ammo | Independent source-backed ammo reserves and weapon costs are partially modeled. | Complete remaining pickup/capacity behavior and character-specific weapon acceptance; retain source evidence per weapon. |
| Bill weapons | Projectile speeds, spread, laser, flare and armor-piercing mappings have partial source-backed corrections. | Remaining weapon-by-weapon browser/manual comparison of cadence, poses, directions, collision, audio and armor interactions. |
| Ryu spring flip | The five-frame spring flip now loops independently of the 400 ms timer, with attack priority and landing cleanup tests. | Dedicated Ryu spring gameplay E2E and original-versus-port cadence comparison. |

## Priority 3 — Rendering / interface

- Green bush and day/night wave construction/animation timing still needs source-to-port visual acceptance; see [scenery audit](./scenery-animation-parity-audit-2026-12-10.md).
- Flagpole frame sequence correction exists; shared timer/freeze synchronization still needs manual comparison.
- Bowser bridge break clip and post-bridge fall/off-screen lifecycle remain visually incomplete.
- Continue sprite anchors, HUD and menu comparisons at the original 512×480 stage. Do not introduce global offsets without registration-point evidence.

## Priority 4 — Audio

- Local full Playwright E2E with original assets passes 7/7, including 44.1 kHz signal, NES/SNES warning sequence and SMB 6-2 GME slot transitions.
- Clean hosted CI intentionally skips four original-media tests because their extracted NSF/SPC/campaign inputs are not committed; see [CI asset boundary](./ci-original-assets.md).
- Direct acoustic comparison with the Flash original, sample/loop phase and mix-level acceptance remain outstanding. Worker sequencing and non-silent PCM do not establish acoustic identity.

## Priority 5 — Full-game acceptance / hardening

- Expand Playwright journeys across campaigns, levels, playable characters, weapons, bosses, death/respawn, win/game-over, gamepad and save behavior.
- The current 7-test local suite is representative smoke/integration coverage, not full-game acceptance.
- The 589.96 kB minified main bundle exceeds Vite's 500 kB advisory threshold; profile before changing chunking.
- Browser compatibility, accessibility, security/privacy and packaging remain Phase 7 work.

## Acceptance vocabulary

- A regression test passing means the encoded behavior is automated-verified, not necessarily manually accepted.
- A Playwright test that is skipped for absent original assets is not a pass for that gameplay/audio behavior.
- Original-versus-port manual acceptance remains pending wherever stated above.
- Release/deployment remains blocked until the user personally tests the candidate and explicitly approves it.

## Follow-up status — 2026-12-27

The original December 15 ledger predates several completed follow-ups. Current status:

| Area | Latest verified state | Remaining acceptance |
|---|---|---|
| Simon Stopwatch | Enemy-owned timers pause while the source-wide stop effect is active; regression suite passed in CI run 52134049051. | Re-run full CI after the latest commits. |
| Simon whip | 115ms source animation cadence, standing/crouching source rectangles, end-frame contact, left/right enemy/block contact, continuous-contact de-duplication and damage cancellation are implemented. | Browser/source visual acceptance and fresh CI. |
| Ryu Jump Slash | Exact Ninja Gaiden NSF bank recovered from the supplied EXE; ActionScript track 42 maps to GME index 41; dedicated GME SFX primary-slot playback implemented. | Browser playback acceptance. |
| Ryu Fire Dragon Ball | Exact Ninja Gaiden 2 NSF bank recovered; source track 69 maps to GME index 68; secondary-slot playback is wired to projectile launch. | Browser playback acceptance. |
| Samus Screw Attack | Exact Metroid NSF bank recovered; source track 17 maps to GME index 16; tertiary-slot playback is wired to source flip-start. Shared 30fps `flashCtr` now persists across Star Power, damage and subsequent flips. | Browser audio/visual acceptance. |
| Survival strengthening | Two-pick strengthening and revival integration are implemented and documented in the December 25 runtime audit. | Continue the character-by-character pickup allowlist and source acceptance checks. |
| Typed ammo reserves | Samus, Simon and Ryu reserves now include source-specific Mushroom/Fire Flower side effects and duplicate-pickup refills. | Generic enemy drop tables and dynamic character/mode-specific drop selection. |
| Mega Man/Bass energy | Separate weapon reserves, primary/secondary priority, Energy Balancer tie order, 50ms/4-unit refill ticks, LIFO pickup queue and source gameplay freeze are implemented. | Browser acceptance and any non-obtainable/unused source weapons. |
| Enemy drops and statistics | Link/Samus/Sophia source drop tables, Bowser no-drop exception, inclusive 25% boundary, Enemy.die StatManager counters, source-specific death visuals and Bowser axe/bridge lifecycle are implemented. | Configurable drop-rate offset/debug override, general-purpose property/status/hit-test/color-cycle registries not modeled by the port, and manual original-media acceptance. Represented enemy status/combat timers and source properties are cleared on death; dead-state gating removes the enemy from runtime hit-test passes. |

GitHub Actions run 52159263651 passed tests, type-check, build and Playwright browser smoke after the character death/Bowser bridge changes. The 2026-12-28 original-palette Chromium canvas audit separately matched all 242,501 compared pixels; it does not replace full-game live-play acceptance. Local PCM reference WAVs for Ryu track 42, Ryu track 69 and Samus track 17 were checked: all decode with FFmpeg and contain non-zero stereo PCM at 44.1kHz. This does not verify audible playback in Chromium through GME. Original NSF/WAV payloads remain uncommitted; extraction remains `npm run audio:extract:exe` followed by `npm run audio:build`.
