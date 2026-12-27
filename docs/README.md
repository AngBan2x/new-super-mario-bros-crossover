# Super Mario Bros. Crossover — Web Port Documentation

Welcome to the engineering documentation for the React / TypeScript / HTML5 Canvas web port of **Super Mario Bros. Crossover v3.1.21** (originally created by Jay Pavlina / Exploding Rabbit).

This folder tracks the design, ActionScript 3 parity audits, bug root causes, and verification suites used to align the web engine with the original Flash implementation.

## Index

1. **[System Architecture](./architecture.md)** — Module breakdown across the Python SWF extractor, TypeScript asset/palette registry, 60Hz deterministic simulation loop, input/gamepad capture, Web Audio synthesizer/buffer mixer, and 512×480 viewport UI.
2. **[AS3 Parity Audit](./as3-parity-audit.md)** — Root-cause analysis of sprite extraction defects, MovieClip layer/subClip visibility bugs, hitbox/collision discrepancies, and outer-page UI clutter, along with the target parity plan.
3. **[Sprites & Hitboxes](./sprites-and-hitboxes.md)** — Exact `SkinMask` UV extraction rules, `CustomMovieClip.removeObjsFromFrames` visibility rules, and Flash `hRect` hitbox synchronization.
4. **[Collision & Physics](./collision-and-physics.md)** — Tile corner rounding, headroom crouch-lock checks, enemy multi-row wall checks, shell physics, and melee/projectile AABB collision.
5. **[Boot Flow & Menus](./menus-and-boot-flow.md)** — `ExplodingRabbitLogo` boot splash, `DisclaimerMessageBox`, `TitleLevel` auto-demo, `StartMenu`, grouped `OptionsMenu`, `NewGameOptionsMenu`, 2×6 `CharacterSelect`, Konami cheat hooks, and `InformativeBlackScreen`.
6. **[Testing Strategy](./testing.md)** — Automated Vitest suite, SWF extractor verification (`--check`), TypeScript checks, and verification matrix.
7. **[Progress Report — 2026-12-01](./progress-report-2026-12-01.md)** — Initial extraction and validation baseline.
8. **[Progress Report — 2026-12-02](./progress-report-2026-12-02.md)** — Camera, movement, depth, Bass, audio, and title banner changes.
9. **[Sophia Playtest Findings — 2026-12-03](./sophia-playtest-findings-2026-12-03.md)** — Original-AS3 comparisons, bug findings, corrections and remaining manual acceptance cases.
10. **[Review Report — 2026-12-04](./review-report-2026-12-04.md)** — Consolidated status, parity gaps, CI evidence boundaries, risks and next priority.
11. **[Sophia AS3 ↔ TypeScript Review — 2026-12-04](./sophia-as3-typescript-review-2026-12-04.md)** — Source-to-port contract matrix, untested behavior gaps, correction evidence and verification limits.
12. **[Comparative Research: 3.1.21 vs 4.0 — 2026-12-04](./research-3.1.21-vs-4.0-2026-12-04.md)** — Binary/build inspection, AS3 source contracts, Unity architecture findings, certainty levels and safe takeaways for the 1:1 port.
13. **[Development Rules](./development-rules.md)** — Mandatory rules for evidence-led implementation, original-game parity, tests, CI, manual validation, repository hygiene and reporting.
14. **[Claude Phase 3 Branch Audit — 2026-12-06](./claude-phase3-audit-2026-12-06.md)** — Static comparison of Claude's Phaser Phase 3 with the current React/Canvas port, original AS3 contracts, transferable parity fixes, test-quality findings and integration recommendation.
15. **[Scenery Animation Parity Audit - 2026-12-10](./scenery-animation-parity-audit-2026-12-10.md)** - Original AS3 timer/creation semantics and confirmed renderer gaps for green bushes and daytime waves.
16. **[Weekly Technical Report — 2026-12-07](./weekly-technical-report-2026-12-07.md)** — Consolidated findings, corrections, verification evidence, open issues and next steps.
17. **[Debug HUD and Frame Stepping](./debug-hud-and-frame-step.md)** - Instrumentation fields, opt-in controls, deterministic stepping behavior, and current limits.
18. **[Green-Spring High-Speed Landing Audit - 2026-12-12](./green-spring-high-speed-landing-audit-2026-12-12.md)** - Video evidence, confirmed tile-collision tunneling cause, fix and regression test.
19. **[Simulation Frame-Delta Parity Audit - 2026-12-12](./simulation-frame-delta-parity-audit-2026-12-12.md)** - Aligns the web simulation's maximum frame delta with the original Level.as 45 ms cap.
20. **[Mario Fireball Ground Contact Audit - 2026-12-12](./mario-fireball-ground-contact-audit-2026-12-12.md)** - Matches diagonal ground-contact axis selection to the original HitTester and preserves floor bounce behavior.
21. **[Link Boomerang Trajectory Audit - 2026-12-12](./link-boomerang-trajectory-audit-2026-12-12.md)** - Partial source-backed correction of yellow boomerang range, friction and return steering; documents remaining magic-boundary and pickup gaps.

22. **[Mega Man / Bass Weapon Selection and HUD Parity — 2026-12-14](./megaman-bass-weapon-selection-hud-parity-2026-12-14.md)** — Original weapon order, reverse cycling, primary firing, weapon icon, energy-bar frames and remaining parity gaps.
23. **[Weekly Technical Report — 2026-12-14](./weekly-technical-report-2026-12-14.md)** — Consolidated source-backed findings, implemented corrections, test/CI evidence, unresolved parity gaps, and next steps for the week ending December 14.
24. **[Project Phases and User Acceptance](./project-phases-and-acceptance.md)** — Seven-phase roadmap, user's 1:1 parity and development requirements, and mandatory personal-test approval before any release or production deployment.
25. **[Phase 1 Baseline Audit — 2026-12-15](./phase-1-baseline-audit-2026-12-15.md)** — Current-HEAD validation, CI failure root cause, clean-checkout test isolation fix, evidence ledger and prioritized remaining parity backlog.
26. **[Melee Damage Scale Audit — 2026-12-15](./melee-damage-scale-audit-2026-12-15.md)** — Reconciles original AS3 damage/health constants and attack-strength multipliers with the port's normalized HP model; defines the prerequisites for Simon/Ryu melee damage integration.
27. **[Mega Man / Bass Classic Mode Weapon Preferences — 2026-12-17](./megaman-bass-classic-weapon-preferences-2026-12-17.md)** — Adds the source-backed settings model and defaults for Mega Man's Metal Blade and Bass's Water Shield preferences; records migration/persistence behavior and the remaining derived-secondary implementation.
28. **[Mega Man / Bass Classic Mode Controls — 2026-12-17](./megaman-bass-classic-controls-implementation-2026-12-17.md)** — Implements derived secondary attacks, Attack/Special remapping, Bass's immediate Select toggle, Mega Man's 350ms Select/Rush Coil behavior, Charge Kick's secondary toggle, and Super Arm secondary pickup/throw.
27. **[Combat Damage Normalization Plan — 2026-12-15](./combat-damage-normalization-plan-2026-12-15.md)** — Establishes the evidence-backed candidate 1:100 damage unit, source truncation semantics, enemy HP migration table and a staged migration sequence.
28. **[Combat Damage Normalization Implementation — 2026-12-15](./combat-damage-normalization-implementation-2026-12-15.md)** — Adds and tests the source-damage conversion primitive while explicitly deferring runtime health/damage migration until it can be performed atomically.
29. **[Enemy Health Source Matrix — 2026-12-15](./enemy-health-source-matrix-2026-12-15.md)** — Maps original AS3 health by enemy kind, Bowser variant, Koopa thresholds, Crab angry-state behavior and unresolved source cases.
30. **[Combat Attack Damage Source Audit — 2026-12-15](./combat-attack-damage-source-audit-2026-12-15.md)** — Maps original DamageValue constants to implemented attack families, identifies current Link/Simon/Ryu/Samus mismatches, and records Koopa's exact health thresholds and shell timer sequence.
31. **[Koopa Shell Recovery Parity — 2026-12-15](./koopa-shell-recovery-parity-2026-12-15.md)** — Aligns stomped Koopa recovery to the source 4,950 ms total and records the remaining staged animation/score and damage-threshold gaps.

32. **[Charge Kick Ceiling and Small-Gap Audit — 2026-12-19](./charge-kick-ceiling-and-small-gap-audit-2026-12-19.md)** — Compares the source 50px Ground-object clearance scan with the port, records SpringRed participation and its center-X/bottom-Y hitbox conversion, and tracks small-gap reconciliation.
33. **[Charge Kick Small-Gap Reconciliation — 2026-12-19](./charge-kick-small-gap-reconciliation-2026-12-19.md)** — Implements the source two-column support check for Mega Man/Bass slides and preserves SpringRed's queued compression/launch handoff.
34. **[Mega Man / Bass Charge Kick Slide Endpoint Semantics — 2026-12-19](./megaman-bass-charge-kick-slide-endpoint-semantics-2026-12-19.md)** — Matches the original strict endpoint crossing (`nx > slideEndX` / `nx < slideEndX`) and preserves source frame-step overshoot instead of clamping to 125px.
35. **[Mega Man / Bass Charge Kick Slide-Jump Lifecycle — 2026-12-20](./megaman-bass-charge-kick-slide-jump-lifecycle-2026-12-20.md)** — Clears the transient Charge Kick graphic and hit state immediately when the source permits jumping out of `ST_SLIDE`.

36. **[Survival Modern Damage Response — 2026-12-22](./survival-modern-damage-response-2026-12-22.md)** — Source-backed KeepUpgrades, LoseSomeUpgrades and LoseAllUpgrades progression transitions, including Mega Man/Bass's special one-third loss hook and current runtime integration limits.

37. **[Campaign XML Runtime Loading — 2026-12-24](./campaign-xml-runtime-loading-2026-12-24.md)** — Diagnoses the missing generated-public XML response in CI and loads the tracked campaign XML files through Vite asset URLs.
38. **[Ryu Jump Slash Audio Source Recovery — 2026-12-27](./ryu-jump-slash-audio-source-recovery-2026-12-27.md)** — Records the byte-identical NSF bank recovered from the supplied EXE, the ActionScript-to-GME track offset, the native reference render and the new browser GME SFX playback path.
39. **[Simon Stopwatch Enemy Timer Parity — 2026-12-27](./simon-stopwatch-enemy-timer-parity-2026-12-27.md)** — Documents the source-backed timer pause correction and its regression coverage for Simon's 3-second stop-all-enemies effect.
40. **[Ryu Fire Dragon Ball Audio Source Recovery — 2026-12-27](./ryu-fire-dragon-ball-audio-source-recovery-2026-12-27.md)** — Records the original Ninja Gaiden 2 NSF bank, source track 69 / GME index 68, native reference render and secondary-slot playback integration.
41. **[Samus Screw Attack Audio Source Recovery — 2026-12-27](./samus-screw-attack-audio-source-recovery-2026-12-27.md)** — Recovers the original Metroid NSF bank and Screw Attack cue (source track 17 / GME index 16), with tertiary-slot playback integration.
42. **[Mega Man / Bass Weapon-Energy Refill Parity — 2026-12-27](./mega-man-energy-refill-parity-2026-12-27.md)** — Documents source 50ms/4-unit refills, LIFO simultaneous pickups, Energy Balancer tie order and gameplay freeze semantics.

## Mandatory engineering rules

The complete and authoritative rules for this branch are in **[development-rules.md](./development-rules.md)**. They take precedence over informal workflow suggestions in older notes.

At minimum:

- **Original behavior is the source of truth:** inspect the relevant AS3 implementation and document the reference before changing gameplay semantics.
- **Parity before expansion:** fix known discrepancies before adding features; never claim 1:1 parity without automated and manual acceptance evidence.
- **Small, evidence-led changes:** fix root causes with focused diffs; avoid speculative abstractions and unrelated refactors.
- **Regression-first:** add deterministic regression tests for reproducible bugs and run `bun run test`, `bun run lint`, and `bun run build` before integration.
- **CI must match the exact commit:** a green run on an earlier SHA does not validate the current HEAD.
- **Manual validation remains mandatory where appropriate:** rendering, animation timing, audio, controls and full gameplay flows must be compared in-browser against the original.
- **Protect assets and references:** do not commit extracted copyrighted assets, secrets, or modify canonical source/reference files without explicit authorization.
- **Report evidence honestly:** distinguish inspected code, recorded CI results, local execution and unverified/manual work.

- **[Playwright E2E](./playwright-e2e.md)** - Browser automation setup, execution, and current smoke-test coverage.
- **[Link Boomerang Pickup and Boundary Parity](./link-boomerang-pickup-parity-audit-2026-12-13.md)** - Captured pickup eligibility, attachment, delivery, stage-boundary reversal, and regression evidence.
- **[Link Boomerang Enemy Stop Audit](./link-boomerang-enemy-stop-audit-2026-12-13.md)** - Source-backed 3-second stop effect, Bowser susceptibility, no-damage behavior, and regression coverage.
- **[Bill Weapon Parity Audit](./bill-weapons-parity-audit-2026-12-13.md)** - Source-to-port comparison of Bill's bullet speeds, spread, laser, flare, machine-gun cadence, projectile caps, and remaining verification gaps.
- **[Bill Projectile Core Corrections](./bill-projectile-core-corrections-2026-12-13.md)** - First source-backed corrections for projectile speeds, Rapid scaling, player projectile limits, partial spread volleys, and laser projectile clearing.
- **[Bill Enemy Hitbox and Armor Audit](./bill-enemy-hitbox-and-armor-audit-2026-12-13.md)** - Compares SWF enemy `hRect` metadata with port dimensions and corrects Bill weapon armor-piercing/fire property mismatches.
- **[Projectile Armor-Piercing Strength Audit](./projectile-pierce-strength-audit-2026-12-13.md)** - Maps original numeric piercing strengths and enemy resistance thresholds, including non-projectile defeat semantics and enemy-specific stomp behavior.
- **[Secondary Hitbox (`hRect2`) Audit](./secondary-hitbox-hrect2-audit-2026-12-13.md)** - Documents the original conditional secondary-rectangle collision path, Koopa shell hit-test states, and why `hRect2` must not be added indiscriminately to projectile hitboxes.
- **[Link Independent Ammo Reserves - 2026-12-14](./link-ammo-reserve-parity-audit-2026-12-14.md)** - Source-backed split bomb/arrow reserves, initial values, per-shot costs, carry-over and regular pickup/drop integration.
- **[Samus, Simon and Ryu Ammo Reserves - 2026-12-14](./simon-ryu-samus-ammo-reserve-parity-audit-2026-12-14.md)** - Source-backed starting resources, classic defaults, weapon depletion costs, carry-over and Mushroom/Fire Flower reserve side effects.
- **[Mega Man / Bass Weapon Energy — 2026-12-14](./megaman-bass-energy-implementation-2026-12-14.md)** — Independent per-weapon reserves, source firing costs, 50 ms/4-unit refill ticks, LIFO queued pickups and source gameplay freeze; HUD parity remains a separate task.
- **[Mega Man / Bass Super Arm Source Audit — 2026-12-16](./megaman-bass-super-arm-source-audit-2026-12-16.md)** — Documents the original Super Arm block eligibility, carry/throw/debris lifecycle, source damage and energy costs; records the dedicated remappable `special` input foundation and remaining classic-mode integration gates.
- **[Mega Man / Bass Super Arm Carry Foundation — 2026-12-16](./megaman-bass-super-arm-carry-implementation-2026-12-16.md)** — Implements and tests empty-Brick pickup eligibility, tile removal, carried state and pose-derived rendering.
- **[Mega Man / Bass Super Arm Throw and Impact Foundation — 2026-12-17](./megaman-bass-super-arm-throw-implementation-2026-12-17.md)** — Adds Super Arm unlock/primary selection, 8-energy throw, source projectile trajectory/damage, one-time four-piece debris transition and viewport cleanup; documents remaining classic-mode and manual acceptance gates.

- **[Super Arm Classic Mode and Lifecycle Audit — 2026-12-17](./super-arm-classic-mode-and-lifecycle-audit-2026-12-17.md)** — Verifies the original derived-secondary-weapon contract, distinct Mega Man/Bass Select behavior, Charge Kick swap exclusion, and the port's remaining Classic Mode and lifecycle verification gaps.
- **[SWF Music Extractor Integration Audit — 2026-12-14](./swf-music-extractor-integration-audit-2026-12-14.md)** — Consolidates nested-SWF traversal with bounded validation, protects extraction output, and records regression coverage and cleanup findings.
- **[SWF Extraction and ADPCM Audio Verification](./swf-extraction.md)** — Documents the nested 3.1.21 SWF structure, independent FFmpeg sample comparison for all 10 ADPCM effects, declared-vs-decodable tail samples, and the remaining Flash-runtime music-capture limitation.
- **[Win Music and Pause/Resume Parity — 2026-12-14](./win-music-pause-resume-parity-2026-12-14.md)** — Restores original WIN/WIN_CASTLE playlists and preserves the correct track across pause/resume during flagpole and Bowser-axe victory sequences.
- **[Original Music Fade-Start Parity — 2026-12-14](./music-fade-start-parity-audit-2026-12-14.md)** — Applies the original per-song GME fade-start metadata through the existing worker command.

- **[100-Second Warning Music and Playwright Audio Signal — 2026-12-14](./audio-100-second-warning-transition-and-playwright-signal-2026-12-14.md)** — Ports the original warning-cue-before-hurry transition and adds a Chromium Web Audio non-silence assertion.

- **[100-Second Warning E2E Verification — 2026-12-14](./audio-100-second-warning-e2e-verification-2026-12-14.md)** — Real Chromium/worker assertion for warning cue start, pause/resume continuity, actual `track-ended`, and the subsequent hurry-track request; records remaining SNES and sample-position verification.
- **[SNES SPC Pause/Resume Worker Verification — 2026-12-14](./audio-spc-pause-resume-worker-verification-2026-12-14.md)** — Exercises the exact `SngTimeUpWarning` SPC bank through the real GME worker/WASM, checks paused position stability and resumed PCM, and records the remaining gameplay-level SNES E2E gap.
- **[GME Slot Transition Parity Audit — 2026-12-14](./gme-slot-transition-parity-audit-2026-12-14.md)** — Compares the original main/secondary emulator rules, removes unsupported per-song position restoration, and records the remaining primary-loop-point and gameplay E2E checks.
- **[GME Loop-Point Area Transition Follow-up — 2026-12-15](./gme-loop-point-area-transition-followup-2026-12-15.md)** — Ports the original `newLev`/`startAtLoopPoint` distinction so only same-level area returns resume the main slot.
- **[Pipe GME Slot-Order E2E — 2026-12-15](./gme-loop-point-area-transition-followup-2026-12-15.md#worker-order-regression--2026-12-15)** — Verifies in Chromium a complete SMB 6-2 pipe round trip, worker-slot ordering, and retained primary playback position via `gme_tell()`.
- The same follow-up records the verified vertical/horizontal pipe-entry geometry, 450 ms enter/exit animation, and the remaining acoustic loop-phase limitation.

- **[CI and Locally Extracted Original Assets](./ci-original-assets.md)** — Explains why original-media E2E tests require ignored local extraction, their explicit skip conditions in clean CI, and the full local verification procedure.
- **[Phase 1 Parity Discrepancy Ledger — 2026-12-15](./phase-1-parity-discrepancy-ledger-2026-12-15.md)** — Prioritized evidence-backed open items handed into Phases 2–7, with explicit automated/manual acceptance boundaries.
- **[Enemy Death and Ammo-Drop Parity — 2026-12-15](./enemy-death-drop-parity-audit-2026-12-15.md)** — Original `Enemy.die()` / `RandomDropGenerator` contract, Link/Samus/Sophia drops, character-specific death clips, SamusGuts debris and Bowser axe/bridge lifecycle.
- **[Link Melee Sprite-Hitbox Integration — 2026-12-15](./link-melee-sprite-hitbox-integration-2026-12-15.md)** — Adds frame-transformed Link `ARect` collision against extracted Bowser/Koopa/HammerBro `hRect` and `hRect2`, with tests and explicit remaining parity gaps.
- **[Ryu Windmill Shuriken hRect2 Parity — 2026-12-15](./ryu-windmill-shuriken-hrect2-parity-2026-12-15.md)** — Ports source projectile/enemy hit rectangles, previous-frame contact suppression and the enemy's 250ms Ryu hit-delay timer.
- **[Simon and Ryu Melee Hitbox Source Audit — 2026-12-15](./simon-ryu-melee-hitbox-source-audit-2026-12-15.md)** — Records their code-defined attack rectangles, frame/skin gating, shared hit de-duplication and the damage/HP scale that must be reconciled before implementation.
- **[Melee Damage Scale Audit — 2026-12-15](./melee-damage-scale-audit-2026-12-15.md)** — Verifies source damage values, original enemy health, Koopa thresholds and attack-strength multipliers; blocks arbitrary normalized damage values.

- **[Podoboo / LavaFireBall Source-Parity Audit — 2026-12-15](./podoboo-lava-fireball-source-parity-audit-2026-12-15.md)** — Confirms the original Podoboo is a timer-driven LavaFireBall projectile, not an Enemy, and specifies the source-backed hazard migration while documenting collision uncertainty.

- **[Podoboo / LavaFireBall Implementation — 2026-12-15](./podoboo-lava-fireball-implementation-2026-12-15.md)** — Separates Podoboo from Enemy, implements its timer-driven projectile hazard lifecycle and player contact, and records automated verification plus remaining source/runtime parity limits.

- **[Crab Mario Fireball Reaction — 2026-12-15](./crab-mario-fireball-parity-2026-12-15.md)** — Documents the source-specific first-fireball health override, angry-state transition, freeze exception, typed attack propagation, regression tests and remaining numeric health-scale gap.

- **[Koopa Damage-Threshold Parity Audit — 2026-12-15](./koopa-damage-threshold-parity-audit-2026-12-15.md)** — Records the source-ordered 200/600 health transitions, flying-to-walking behavior, freeze guard and coordinated migration requirements.

- **[Combat Migration Dependency Audit — 2026-12-15](./combat-migration-dependency-audit-2026-12-15.md)** — Audits runtime attack identity, missing AttackStrength configuration, character-dependent Bowser health, shared melee/projectile dispatch, hit lifecycle and the complete migration gates.
- **[Attack Strength Settings — 2026-12-16](./attack-strength-settings-2026-12-16.md)** — Ports the five original Attack Strength choices, default, options control and persistence; the selected multiplier is now applied in enemy damage and brick projectile damage.
- **[Enemy Combat Runtime Migration Audit — 2026-12-16](./enemy-combat-runtime-migration-audit-2026-12-16.md)** — Records the coordinated static/dynamic enemy health and typed damage migration, including AttackStrength, FireEnemy resistance, Koopa/Crab transitions, and regression coverage.
- **[Enemy Runtime HP Normalization Primitive — 2026-12-16](./enemy-runtime-hp-normalization-primitive-2026-12-16.md)** — Adds the neutral runtime-vitals resolver for finite source health, Koopa/Crab transition metadata, and FireEnemy's zero-health special policy; now consumed by static and dynamic enemy creation.
- **[Enemy Health and Damage Runtime Integration — 2026-12-16](./enemy-health-damage-runtime-integration-2026-12-16.md)** — Connects normalized source HP to static/dynamic enemies and typed source damage plus AttackStrength to live combat, including Koopa/Crab transitions and runtime regression coverage.

- **[Typed Attack Identity Foundation — 2026-12-16](./typed-attack-identity-foundation-2026-12-16.md)** — Adds an explicit typed attack identity separate from projectile kind and preserves the existing Crab fireball exception without changing combat numbers.
- **[Mega Man / Bass Secondary Attack Identity — 2026-12-16](./megaman-bass-secondary-attack-identity-2026-12-16.md)** — Extends source-backed typed identities to the currently implemented secondary weapons and records original projectile families still missing from the port.
- **[Mega Man / Bass Pharaoh Balloon Source Audit — 2026-12-16](./megaman-pharaoh-balloon-source-audit-2026-12-16.md)** — Records the original Pharaoh Balloon delayed appearance, charge tiers, follow behavior, release semantics, energy costs, and implementation/test boundary.
- **[Remaining Player Projectile Attack Identities — 2026-12-16](./remaining-player-projectile-attack-identities-2026-12-16.md)** — Adds Bill, Sophia, and Mario/Luigi hammer identities and documents Pit's missing player producer.
- **[Typed Attack Identity Coverage Audit — 2026-12-16](./typed-attack-identity-coverage-audit-2026-12-16.md)** — Consolidates playable attack-family coverage, verifies runtime damage wiring and special collision paths, and records remaining source-only attack gaps.
- **[Combat Damage Port-vs-Source Matrix — 2026-12-16](./combat-damage-port-vs-source-matrix-2026-12-16.md)** — Compares every implemented attack's current port damage with verified AS3 source values, including dynamic variants and direct-defeat policies.
- **[Enemy Health Port-vs-Source Matrix — 2026-12-16](./enemy-health-port-vs-source-matrix-2026-12-16.md)** — Compares every current EnemyKind's source health with live port HP and records Bowser, Koopa, Crab, and FireEnemy special policies.
- **[Brick Damage Source Parity Audit — 2026-12-16](./brick-damage-source-parity-audit-2026-12-16.md)** — Separates projectile brick damage, direct-break, head-hit and item-block policies; documents source integer truncation and the integrated AttackStrength multiplier.

- **[Melee Attack Identity — 2026-12-16](./melee-attack-identity-2026-12-16.md)** — Adds typed identities for Samus Screw Attack, Link sword, Simon whip, and Ryu slash without changing combat values.
- **[Link Projectile Attack Identity — 2026-12-16](./link-projectile-attack-identity-2026-12-16.md)** — Tags Link's boomerang, bomb, arrow, and sword beam with typed identities; no combat values or behavior change.
- **[Simon Projectile Attack Identity — 2026-12-16](./simon-projectile-attack-identity-2026-12-16.md)** — Tags Simon's dagger, axe, cross, and holy-water bottle projectile families without changing combat behavior.
- **[Ryu Projectile Attack Identity — 2026-12-16](./ryu-projectile-attack-identity-2026-12-16.md)** — Tags Ryu's shuriken, windmill shuriken, and fire wheel; records the source fire-dragon-ball attack as a porting gap.
- [Ryu Classic Projectile Launch and Windmill Lifecycle (2026-12-25)](ryu-classic-projectile-throw-parity-2026-12-25.md) — synchronizes all four Ryu throws with the source second frame, charges Ninjitsu at projectile creation, ports individual weapon velocities and the Windmill's spring, owner grace period and enemy hit-delay behavior.
- [Ryu Classic throw-frame launch gap (2026-12-25)](ryu-classic-throw-frame-launch-gap-2026-12-25.md) — records the source second-frame projectile launch contract and verified Shuriken, Windmill Shuriken and Fire Wheel launch physics still missing from the port.
- **[Ryu Fire Dragon Ball Source-to-Port Gap — 2026-12-16](./ryu-fire-dragon-ball-source-to-port-gap-2026-12-16.md)** — Specifies the original 400-damage projectile, numeric piercing 6, defeat-only pass-through, 5-ammo cost, firing animation, and implementation requirements.
- **[Samus Projectile Attack Identity — 2026-12-16](./samus-projectile-attack-identity-2026-12-16.md)** — Distinguishes Samus's missile, morph-ball bomb, normal beam, ice beam, and wave beam projectile families.
- **[Mega Man and Bass Primary Attack Identity — 2026-12-16](./megaman-bass-primary-attack-identity-2026-12-16.md)** — Distinguishes Mega Buster, Bass Buster, and Mega Man's charged shot projectile identities.
- **[Brick Projectile Damage — Attack Strength Integration — 2026-12-16](./brick-projectile-attack-strength-integration-2026-12-16.md)** — Applies the original Attack Strength multiplier and AS3 integer truncation at the shared projectile-to-Brick damage boundary, with regression coverage and explicit non-goals.

- **[Ryu Fire Dragon Ball Runtime Implementation — 2026-12-16](./ryu-fire-dragon-ball-source-to-port-gap-2026-12-16.md)** — Adds the selectable upgrade, typed attack, source damage/ammo cost and defeat-only projectile pass-through; explicitly records remaining animation-frame, backward-climb, sprite-frame and audio parity gaps.

- **[Mega Man / Bass Charge Kick Source-to-Port — 2026-12-16](./megaman-bass-charge-kick-source-to-port-2026-12-16.md)** — Source contract and first implementation slice for Charge Kick pickup, energy cost, slide damage/protection, 80 ms effect animation, audio gap and remaining secondary-slot/ground-object acceptance.

- **[Mega Man / Bass Super Arm Source Audit — 2026-12-16](./megaman-bass-super-arm-source-audit-2026-12-16.md)** — Records the source-backed empty-brick eligibility, primary/secondary grab semantics, carry attachment, 8-energy throw, 8 HP piercing brick projectile and 2.5 HP four-piece debris contract; implementation remains gated on the complete lifecycle.

- **[Mega Man / Bass Magma Bazooka Implementation — 2026-12-17](./megaman-bass-magma-bazooka-implementation-2026-12-17.md)** — Ports the source three-shot normal/charged volleys, 1,450 ms charge, 2/12 energy costs, 100/300 source damage, skin-specific muzzle offsets, exact sprite loops, and defeat-only charged pass-through; documents the missing SFX payload and pending manual acceptance.

- **[Mega Man / Bass Slide Distance and Ceiling-Clearance Parity — 2026-12-17](./megaman-bass-slide-distance-implementation-2026-12-17.md)** — Replaces the 320px/s, 340ms approximation with source 300px/s and 125px movement, honors low-ceiling continuation over solid tiles/platforms, and records 200ms stopWhileShooting movement locks, input-driven reversal/stop behavior, source frame-specific slide/dash hRects and airborne Hard Knuckle startup/stopUpdate parity, Charge Kick's source attachment formula and frames 10–12/80ms timeline; records remaining Ground-object filtering, wall/edge transitions and manual acceptance gaps.
- **[Mega Man / Bass Slide Skin Contract — 2026-12-19](./megaman-bass-slide-skin-contract-2026-12-19.md)** — Verifies source-indexed slide-disabled skins, Charge Kick override eligibility and the distinct dash-jump hitbox/pose gate, with regression coverage for Mega Man and Bass source skins.

- **[Mega Man / Bass Slide Facing Ownership — 2026-12-19](./megaman-bass-slide-facing-ownership-2026-12-19.md)** — Prevents generic directional facing updates from overriding the source-specific slide cancellation and low-ceiling reversal rules; records regression coverage and local Vitest initialization failure.

- **[Mega Man / Bass Slide Wall-Transition Parity — 2026-12-19](./megaman-bass-slide-wall-transition-parity-2026-12-19.md)** — Records the source-to-port audit of low-ceiling wall stops, stopped-slide persistence, opposite-input reversal and ceiling-clear termination; extends regression coverage to both Mega Man and Bass.

- **[Mega Man / Bass Charge Kick Slide Exit Cleanup — 2026-12-20](./megaman-bass-charge-kick-slide-exit-cleanup-2026-12-20.md)** — Audits all transitions out of ST_SLIDE and centralizes immediate slide/Charge Kick transient cleanup for cancellation, wall-stop/ceiling-clear, endpoint, jump and falling exits; records update-order evidence and regressions.

- **[Mega Man / Bass Charge Kick Slide Interruption Lifecycle — 2026-12-20](./megaman-bass-charge-kick-slide-interruption-lifecycle-2026-12-20.md)** — Covers vine attachment, damage, death, pipe-entry and goal transitions that leave ST_SLIDE; documents source state changes, immediate cleanup and regression cases.

- **[Mega Man / Bass Hero Reconstruction Lifecycle — 2026-12-20](./megaman-bass-hero-reconstruction-lifecycle-2026-12-20.md)** — Audits area and checkpoint/death reconstruction, confirms Charge Kick slide transients and carried Super Arm state are not retained while weapon progression/preferences are, and adds Mega Man/Bass regression coverage.

- **[Mega Man / Bass Area-Transition Control Preferences — 2026-12-20](./megaman-bass-area-transition-controls-2026-12-20.md)** — Centralizes same-hero rebuild and area-change state carry, preserving character identity, resources and Mega Man/Bass Classic controls while excluding transient movement/combat state.

- **[Death and Checkpoint Reconstruction Contract — 2026-12-20](./death-and-checkpoint-reconstruction-2026-12-20.md)** — Documents the original death/reload/checkpoint path, distinguishes campaign progression from resettable hero state, and adds a source-backed death carry projection with regression coverage.

- **[Campaign Mode Runtime Parity Audit — 2026-12-20](./campaign-mode-runtime-parity-audit-2026-12-20.md)** — Confirms that Standard, Single Character, Random Character and Survival are menu-exposed but not fully wired into the runtime; documents the original per-level selection and Survival roster contract.

- **[Standard Mode Level-Boundary Character Carry — 2026-12-20](./standard-mode-character-carry-implementation-2026-12-20.md)** — Implements Standard's return to character selection between cleared stages and keeps in-memory progression snapshots per character for campaign switching.

- **[Random Character Death Reselection — 2026-12-20](./random-character-death-reselection-2026-12-20.md)** — Documents the original death/reload selection path and the web port's new random-character handoff with per-character progression carry.

- **[Survival Campaign Roster and Revival Source Audit — 2026-12-20](./survival-campaign-roster-revival-source-audit-2026-12-20.md)** — Documents the original Survival fallen roster, death/life rules, revival mode, one-life cost, strengthening choice and revival gates.

- **[Survival Roster State Foundation — 2026-12-20](./survival-roster-state-foundation-2026-12-20.md)** — Historical foundation for the fallen roster, death/life rules, revival gates and save/load state; two-upgrade strengthening was completed later (see the 2026-12-25 runtime integration).

- **[Survival Upgrade Strengthening Source Audit — 2026-12-20](./survival-upgrade-strengthening-source-audit-2026-12-20.md)** — Records the exact AS3 two-pickup strengthening algorithm, all ten character upgrade tiers, full-upgrade detection, and the TypeScript state/effect gaps blocking faithful revival UI.

- **[Survival Runtime Integration — 2026-12-20](./survival-runtime-integration-2026-12-20.md)** — Connects the Survival roster to new-run selection, deaths, game over, stage/warp revival gates, character filtering, saved-run persistence and the now-enabled two-upgrade strengthening path.
- **[Survival Two-Upgrade Strengthening Runtime — 2026-12-25](./survival-two-upgrade-strengthening-runtime-2026-12-25.md)** — Documents per-character progression state, sequential source selection, real pickup-effect dispatch, save restoration and CI evidence.

- **[Survival Revival Upgrade Progression Audit — 2026-12-20](./survival-revival-upgrade-progression-audit-2026-12-20.md)** — Audits source upgrade selection, Classic/non-Classic fully-upgraded rules, pickup-effect dispatch and the per-character state/persistence required before enabling revival strengthening.

- **[Survival Upgrade Pickup Effect Coverage — 2026-12-20](./survival-upgrade-pickup-effect-coverage-2026-12-20.md)** — Compares all ten characters' active original upgrade tiers against the TypeScript pickup dispatcher and records supported, partial and missing effect paths.

- **[Survival Upgrade Progression Primitives — 2026-12-20](./survival-upgrade-progression-primitives-2026-12-20.md)** — Historical pure TypeScript foundation for source tier selection, viewed filtering, replacement insertion and full-upgrade detection; per-character runtime integration is now documented separately.

- [Survival character upgrade catalog (2026-12-20)](survival-character-upgrade-catalog-2026-12-20.md) — active per-character upgrade tiers and special upgrade declarations transcribed from the original ActionScript classes; no runtime effect parity is implied.

- [Survival pickup-effect coverage follow-up (2026-12-20)](survival-pickup-effect-coverage-followup-2026-12-20.md) — compares each active catalog upgrade with explicit TypeScript pickup cases and Mushroom/Fire Flower bundles; records missing effects that block safe revival strengthening.

- [Survival character upgrade carry verification (2026-12-20)](survival-character-upgrade-carry-verification-2026-12-20.md) — verifies that each character's existing HeroEntity carry preserves upgrades, unlocked weapons, ammunition and viewed-upgrade state through death, reselection, stage reconstruction and saved-run character snapshots.

- [Survival upgrade tier wraparound parity (2026-12-21)](survival-upgrade-tier-wraparound-parity-2026-12-21.md) — documents the source-specific difference between forward and wraparound tier scans and the regression test preserving the original ActionScript behavior.

- [Survival max-tier fallback catalog (2026-12-21)](survival-max-tier-fallback-catalog-2026-12-21.md) — records the original per-character max-tier reward table and deterministic source-ordered fallback selector, now used by Survival strengthening.

- [Survival direct upgrade effect allowlist (2026-12-22)](survival-direct-upgrade-effect-allowlist-2026-12-22.md) — conservatively identifies character-specific upgrade pickups with explicit TypeScript runtime effects; bundle-only and missing effects remain excluded from strengthening.

- [Survival Classic Mode full-upgrade detection (2026-12-22)](survival-classic-mode-full-upgrade-detection-2026-12-22.md) — preserves the original distinction between Classic Mode's Mushroom/Fire Flower requirement and non-Classic available-upgrade exhaustion.

- [Survival two-pick strengthening progression (2026-12-22)](survival-two-pick-strengthening-progression-2026-12-22.md) — models the two sequential source selections and replacement eligibility; gameplay pickup dispatch and UI were connected in the 2026-12-25 runtime integration.
- [Survival Classic power-up bonus bundles (2026-12-22)](survival-classic-powerup-bonus-bundles-2026-12-22.md) — source-declared Modern/Classic Mushroom and Classic Fire Flower bundles wired to gameplay effects; see the Classic preference/damage-loss runtime record.
- [Classic weapon preferences and damage-loss runtime (2026-12-25)](classic-weapon-preferences-and-damage-loss-2026-12-25.md)
- [Ryu Classic Jump Slash contact lifecycle (2026-12-25)](ryu-classic-jump-slash-contact-lifecycle-2026-12-25.md) — ports persistent airborne activation and enemy-contact damage with source-compatible landing/interruption cleanup; MovieClip frame and attackable-tile parity remain explicit limits. — adds Link, Bill, Ryu and Simon weapon preferences, source Classic damage response, per-character upgrade loss, and weapon-state cleanup.
- [Survival complete strengthening selection rules (2026-12-22)](survival-two-pick-strengthening-progression-2026-12-22.md) — includes Mushroom/Fire Flower priority, sequential selection and character-specific max-tier fallback rules; runtime effects and UI integration were completed in the 2026-12-25 runtime integration.
- [Survival Modern damage runtime integration audit (2026-12-22)](./survival-modern-damage-runtime-integration-audit-2026-12-22.md)
- [Survival progression pickup integration audit (2026-12-22)](./survival-progression-pickup-integration-audit-2026-12-22.md) — historical audit of the source-ID/runtime-alias mismatch; direct Survival pickup effects are now wired for the verified allowlist, while live Modern damage-response integration remains pending.

- [Survival direct pickup progression recording (2026-12-22)](survival-pickup-direct-progression-recording-2026-12-22.md) — records verified direct upgrade pickup IDs separately from runtime aliases and carries the obtained snapshot across same-character reconstruction.

- [Survival pickup progression carry (2026-12-22)](survival-pickup-progression-carry-2026-12-22.md) — preserves canonical obtained pickup IDs through death and same-character reconstruction without leaking state across characters.
- [Survival progression initial state source audit (2026-12-22)](survival-progression-initial-state-source-audit-2026-12-22.md) — verifies the original tier-zero/available/viewed initialization and the exact source boundaries for future runtime integration.
- [Survival Sophia reveal availability integration (2026-12-22)](survival-sophia-reveal-availability-integration-2026-12-22.md) — consumes Sophia's source-catalog upgrade candidates when blocks reveal pickups, restores replacement availability after the corresponding pickup is obtained, and carries the state across reloads.
- [Survival Sophia tier wraparound runtime (2026-12-22)](survival-sophia-tier-wraparound-runtime-2026-12-22.md) — mirrors StatManager's immediate tier reset when Sophia's available upgrade pool has been fully revealed.
- [Survival Sophia viewed-upgrade character isolation (2026-12-22)](survival-sophia-viewed-upgrade-character-isolation-2026-12-22.md) — prevents Sophia's viewed upgrade IDs from leaking across character switches while preserving same-character reconstruction.
- [Sophia carry fixture discriminator (2026-12-22)](sophia-carry-fixture-discriminator-2026-12-22.md) — aligns the level reconstruction test fixture with the same-character carry contract after the character-isolation guard.
- [Link and Samus Survival pickup-effect gap (2026-12-22)](link-samus-survival-pickup-effect-gap-2026-12-22.md) — records Link's magic pickups and Samus's mutually exclusive Ice/Wave Beam effects; subsequent commits add Varia Suit/FireBar and Screw Attack palette/damage parity, with the original Screw Attack SFX still unavailable.
- [Link Magic Boomerang and Magic Sword Survival pickup effects (2026-12-22)](link-magic-upgrades-survival-pickup-2026-12-22.md) — wires the existing magic boomerang and sword runtime paths to direct Survival pickups; Red Ring was added in the subsequent Link pickup/palette integration.
- [Simon Survival direct pickup effects (2026-12-24)](survival-pickup-effect-coverage-followup-2026-12-20.md) — restores Simon's starting Dagger, five individual weapon pickup effects, source weapon priority, Whip Level 3, Double/Triple projectile limits and Survival obtained-ID recording.

- [Samus Classic Missile Mode (2026-12-22)](samus-classic-missile-mode-2026-12-22.md) — ports Classic Mode's Special/Select missile-mode toggles and primary missile firing, preserving beam fire when missile mode is off; Screw Attack palette-row presentation is now implemented, with shared flash-phase parity still pending.
- [Samus Classic Mode weapon preference (2026-12-23)](samus-classic-weapon-preference-2026-12-23.md) — adds the source-default Wave Beam preference, Ice/Wave selection, Classic Fire Flower integration and persistence tests.

- [Samus Varia Suit palette and FireBar (2026-12-22)](samus-varia-suit-palette-firebar-2026-12-22.md) — wires Varia Suit pickup, original Power/Varia missile palette columns, and FireBar rotation/contact with Varia-specific immunity.

- [Samus Screw Attack lifecycle audit (2026-12-22)](samus-screw-attack-lifecycle-audit-2026-12-22.md) — records the source flip threshold, activation/interruption lifecycle, one-hit damage contract, Bowser exclusion, recovered original SFX and persistent shared flash clock.

- [Samus Screw Attack flip runtime (2026-12-22)](samus-screw-attack-flip-runtime-2026-12-22.md) — ports the source 60px flip lifecycle, source damage and Star Power precedence; original SFX and shared flash-counter persistence are now integrated.
