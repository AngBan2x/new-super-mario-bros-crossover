# Weekly Technical Report — 2026-12-14

## Scope and evidence standard

This report consolidates the project activity and technical records available on branch `gpt/web-port` for the week ending 2026-12-14. It uses committed audits, regression-test records, repository comparisons, and the latest CI evidence available during this review.

Status labels:
- **Confirmed:** directly supported by inspected original AS3/SWF data, committed code, or recorded test/CI output.
- **Implemented, automated verification recorded:** a correction is present in the port and has passing tests/checks recorded for the stated revision.
- **Hypothesis / proposal:** plausible explanation or suggested work not established by evidence.
- **Pending:** not implemented, not manually accepted, or not verified on the current branch tip.

A passing test or CI run on a named SHA is not evidence that a later HEAD has the same result. No new local test suite or original-game executable was run during preparation of this report.

## Executive summary

The strongest work this week is source-driven parity correction across collision, projectile behavior, enemy interactions, and simulation timing. The branch contains detailed audits for Green Spring high-speed landing, frame-delta parity, Mario fireball ground contact, Link boomerang trajectory/pickup/enemy-stop behavior, Bill weapons, numeric armor-piercing strength, and secondary hitboxes.

Several important fixes have regression coverage, including a swept downward tile-landing correction, Mario fireball contact-axis handling, source-aligned simulation delta cap, Link boomerang pickup/stop behavior, and Bill projectile lifecycle/weapon semantics. The records also document remaining gaps: full original-vs-port manual gameplay acceptance, full Enemy.die lifecycle, state-aware secondary hitboxes, unavailable Bill Flare audio, and further weapon/character parity.

The earlier visual-offset investigation remains unresolved. The renderer review found no common vertical translation in `drawPlayer`, no unbalanced canvas context in `drawClipFrame`, and no justification for applying a global one-tile correction. The extracted MovieClip metadata is consolidated in `public/assets/extracted/sprites-manifest.json`; it is not stored as per-clip JSON files under `public/assets/extracted`.

## Confirmed findings and implemented corrections

### 1. Green Spring high-speed landing

**Confirmed cause:** the downward tile collision solver previously checked only the final foot row after integrating vertical movement. At high fall speed, the player could cross intermediate solid rows in one update and tunnel through a platform.

**Implemented:** the downward solver scans crossed foot rows from the previous Y position through the final position and resolves on the first solid row encountered. A deterministic regression fixture uses Simon launched by a green spring at 2000 px/s with a 50 ms step and a solid tile between the endpoints.

**Verification recorded:** the audit documents the regression case and correction. The user recording showed the failure scenario in The Lost Levels 2-1, area A. Repeating that exact in-game scenario after the fix remains a manual acceptance step; the recording did not expose the exact contact frame.

### 2. Simulation frame-delta parity

**Confirmed source contract:** original `Level.as` clamps the simulation delta to 45 ms (`DT_MAX = .045`). The port previously allowed 50 ms.

**Implemented:** `GameCanvas.tsx` now caps the simulation delta at 0.045 seconds.

**Verification recorded:** 494 tests, TypeScript check, production build, and `git diff --check` passed for the audit revision. Browser comparison under a deliberately stalled frame remains pending. This correction aligns the level-loop cap; it does not prove timing parity for every original subsystem.

### 3. Mario/Luigi fireball ground contact

**Confirmed source contract:** the original uses previous-frame hitbox data and penetration-axis comparison to distinguish a floor impact from a side impact. Only bottom contact bounces; other sides destroy the fireball.

**Implemented:** the port reconstructs previous horizontal position and compares horizontal and vertical penetration for the candidate floor tile. A shallow side entry no longer consumes a floor bounce; a genuine floor landing retains the existing bounce response.

**Verification recorded:** two focused regression cases passed; the full suite recorded 496/496, lint, build, and diff hygiene passed. Browser and original-SWF gameplay comparison remain pending.

### 4. Link boomerang

**Confirmed source contracts:** boomerangs reverse at stage boundaries and on enemy contact; eligible pickups are captured and delivered on return; the original stop effect lasts 3000 ms, does not reduce enemy HP, and does not explicitly zero enemy velocity. Bowser accepts the stop property.

**Implemented:** the port models pickup eligibility/capture/delivery, exclusion of non-grabbable items such as vine and pipe transporters, reversal at all four world-stage boundaries, one-hit enemy tracking, and a three-second enemy stop timer. The stop implementation pauses enemy update logic while allowing animation time to continue.

**Verification recorded:** the pickup audit records 501 full-suite tests plus type-check/build and one Playwright startup smoke test. The enemy-stop audit records 227 tests in the focused physics file. The trajectory audit describes a partial correction to yellow boomerang range, friction, and return steering.

**Pending:** side-by-side visual/timing comparison, Bowser's special original hit-object bookkeeping, and confirmation of exact stop application/expiration frame.

### 5. Bill weapon and projectile corrections

**Confirmed source findings:** original Bill weapon speeds are derived from executable expressions (Normal 288, Machine Gun 315, Spread 333, Laser 333, Flare 211.5 px/s before Rapid bonuses). Rapid increases projectile speed by 10% per level; it does not reduce the machine-gun timer. The source defines distinct projectile caps, a seven-shot machine-gun burst sequence with timer reset delay, a five-shot cap-aware Spread volley, four staged Laser segments, and an orbiting Flare around an invisible center. Bill projectiles use a 6×6 hitbox and source-style offscreen/hit cleanup rather than a generic age expiry. Bill projectiles pass through block tiles.

**Implemented, with regression coverage recorded:** source-aligned speeds and Rapid scaling; weapon projectile limits; machine-gun burst cadence; cap-aware Spread volleys; Laser clearing player-owned projectiles and staged segments; Flare center/orbit behavior; source muzzle offsets by pose/skin; damage normalization; 6×6 projectile hitbox; block pass-through; hit cleanup and end-frame rendering; offscreen lifetime handling.

**Armor correction:** ordinary Bill Normal/Machine Gun/Spread/Laser have numeric piercing strength 0; Flare has strength 6. Resistance 5 enemies reject ordinary shots and accept Flare; FireEnemy resistance 11 rejects all Bill weapons including Flare. The audit also records that sampled enemy primary hitbox dimensions agree with the SWF metadata, so no speculative dimension change was made.

**Verification recorded:** focused Bill regressions include 39 passing cases in the physics test file; a full suite recorded 542 passing tests across 16 files, with lint, build, one E2E startup smoke test, and diff hygiene passing. Later CI for commit `665e408dd32b547140dc009ffd0bc2137a05de18` completed successfully: 557 unit tests passed, 4 skipped, type-check and production build succeeded, and both Playwright browser smoke tests passed. The smoke tests cover application boot/new-game flow, not weapon gameplay. The build retains the existing bundle-size advisory.

**Pending:** original-vs-port manual comparisons of cadence, aim directions, projectile visuals/collision/lifecycle, audio, and full weapon damage behavior. The supplied SWFs did not yield a Bill Flare-specific sound sample; do not substitute the Spread sound. Some original attack classes still need direct mapping, including Ryu Fire Dragon Ball and the separate Mario/Luigi thrown hammer.

### 6. Numeric armor piercing, stomp, star contact, and enemy death

**Confirmed source contracts:** original projectile piercing is numeric, not boolean. Examples include ordinary attacks at 0, selected armor-piercing attacks at 6 or 10, HammerWeapon at 11, and enemy resistance thresholds 5 or 11. Shell and star contact are direct-defeat paths rather than generic numeric piercing. Stompability and stomp outcomes vary by original enemy class.

**Implemented:** numeric `pierceStrength` is propagated through projectile and bomb damage paths for mapped attacks; source-backed stomp allowlisting and enemy-specific outcomes replace a generic stomp damage fallback; star contact and kicked-shell contact use direct defeat and source score sequences. Invincibility cheat handling is separated from star power. The shared death path matches represented motion/flip behavior.

**Verification recorded:** regression coverage includes the 0/6/10/11 versus 5/11 matrix, Sophia missile resistance behavior, Link/Samus bomb propagation, stomp cases, and star/shell semantics. CI on the exact SHA above passed 557 tests (4 skipped), type-check, build, and two browser smoke tests.

**Pending:** full original `Enemy.die()` lifecycle including enemy/armor statistics, generic character drop tables, all status/color-object cleanup side effects, and most damage-source-specific death graphics. Distinct original StarBurst visuals and complete browser gameplay acceptance remain open. Ryu Fire Dragon Ball and the separate Mario/Luigi hammer projectile also remain unmapped.

### 7. Secondary hitbox (`hRect2`)

**Confirmed source finding:** the original secondary rectangle is conditional and depends on hit-test category, object state, and attack-rectangle path. Koopa shell and flying Hammer Bro registration change with state. The extracted manifest records frame-specific secondary rectangles.

**Decision:** no gameplay code changed in this audit. Adding `hRect2` indiscriminately to projectile or melee boxes would not reproduce the original collision routing.

**Pending:** model character attack rectangles, per-frame/state enemy secondary rectangles, and hit-test category registration with focused tests.

### 8. Scenery animation

A source-to-port audit was added for scenery animation timer/creation semantics, including green bushes and daytime waves. It documents confirmed renderer gaps and a parity plan. Treat unimplemented items in that audit as pending unless a later code/test record explicitly closes them.

## Renderer / vertical-offset investigation

**Confirmed from the inspected port code and user-supplied excerpts:**
- All examined `drawPlayer` character branches pass `p.x, p.y` directly to `drawClipFrame`.
- The fallback rectangle uses `p.y - p.height`, consistent with a bottom anchor.
- `drawClipFrame` restores the canvas context and returns its draw result.
- No common vertical adjustment was visible in the inspected `drawPlayer` branches.
- The extracted MovieClip records are in `sprites-manifest.json`; the attempted per-character JSON paths do not exist under `public/assets/extracted`.

**Not established:** the root cause of the perceived one-tile upward visual offset. The extraction and coordinate interpretation still require direct comparison of original symbol registration points, MovieClip layer coordinates, and manifest values.

**Proposal only:** inspect the extractor's MovieClip layer construction and the original Flash symbol registration metadata, then compare several characters and enemies. Do not shift all spawn coordinates, collision boxes, or sprites by 32 px without evidence.

## Test and CI evidence ledger

| Evidence record | Recorded result | Boundary |
|---|---|---|
| Green Spring audit | Regression added for 2000 px/s crossing | Repeat the recorded TLL 2-1 case in-game |
| Frame-delta audit | 494 tests; lint/build/diff check passed | Stalled-frame browser comparison pending |
| Mario fireball audit | 2 focused regressions; 496/496 full suite; lint/build passed | Browser/original comparison pending |
| Link pickup audit | 501 full-suite tests; type-check/build; one E2E startup smoke test | Gameplay visual comparison pending |
| Bill projectile correction audit | 39 focused regressions; 542 full-suite tests; lint/build/E2E smoke passed | E2E is startup only |
| Armor/stomp/death audit CI | 557 tests passed, 4 skipped; type-check/build; 2 Playwright smoke tests passed on SHA `665e408dd32b547140dc009ffd0bc2137a05de18` | Does not validate current branch HEAD or full gameplay parity |

The latest CI run inspected for this report is run [49125512459](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49125512459), conclusion **success**, attached to commit `665e408dd32b547140dc009ffd0bc2137a05de18`. No claim is made here that this is the current branch tip.

## Pending issues and risks

1. Complete and manually reproduce the Green Spring landing case in The Lost Levels 2-1 area A.
2. Determine the visual vertical-offset root cause from registration-point and extractor evidence; avoid global coordinate compensation.
3. Finish Bill manual parity across all aim/posture/skin combinations, cadence, hitboxes, audio, and weapon interactions.
4. Finish Link boomerang side-by-side trajectory, boundary, pickup, and stop-effect acceptance.
5. Complete the original `Enemy.die()` lifecycle and distinct death/starburst effects.
6. Implement state/frame-aware `hRect2` and attack rectangles only after modeling original hit-test categories.
7. Finish remaining numeric piercing mappings and the unmapped Ryu/Mario projectile classes.
8. Complete scenery animation corrections and manual timing checks.
9. Run the full required validation suite on the exact current branch HEAD; the latest CI evidence located here is tied to the named SHA above, not proven to be HEAD.
10. Preserve the explicit safety constraint: inspect original EXE/SWF statically only; never execute either original binary.

## Next steps (recommended order)

1. Re-run `bun run test`, `bun run lint`, `bun run build`, extractor `--check`, and `bun run test:e2e` on the exact current `gpt/web-port` HEAD; record the SHA and results together.
2. Reproduce the Green Spring TLL 2-1 scenario with debug HUD/frame stepping and record the post-fix outcome.
3. Continue the vertical-offset investigation from `scripts/extract_smbc_assets.py` and `public/assets/extracted/sprites-manifest.json`, comparing original symbol registration data with manifest coordinates.
4. Run focused browser/manual acceptance for Bill and Link against the original behavior, then close only the gaps supported by evidence.
5. Complete enemy death/drop/stat semantics and state-aware hit-test modeling.
6. Update each audit's status and the verification ledger when new evidence is obtained; do not upgrade a hypothesis to a confirmed fix without a reproducer and passing regression/acceptance evidence.

## Repository hygiene

Original AS3 source and original binary assets remain reference material only. Do not execute original EXE/SWF files. Do not commit extracted copyrighted assets, secrets, or unrelated generated files. Keep source-to-port findings and verification evidence attached to the specific code revision they validate.
