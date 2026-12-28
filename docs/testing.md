# Automated Testing & Verification Strategy

## Test Runner & Commands

| Command | Purpose |
| --- | --- |
| `bun run test` | Runs all TypeScript unit tests in `src/**/*.test.ts` via Vitest + `jsdom`. |
| `bun run lint` | Runs `tsc --noEmit` across the entire TypeScript project. |
| `bun run build` | Builds the production Vite bundle into `dist/`. |
| `bun run extract:check` | Validates local extracted SWF images, sprite manifests, SFX, and campaign XMLs. |

## Test Coverage Plan

1. **Milestone 2 (Baseline)**:
   - `src/__tests__/levelData.test.ts`: SMBC XML `&amp;&amp;` sanitization, stacked `()` cell token parsing, `&&` modifier parsing, difficulty/character-trait filtering, 8-neighbor ground auto-tiling, and XML round-trip serialization.
   - `src/__tests__/catalog.test.ts`: All 10 playable heroes, 17 map skin sets, and AS3 `resolveAreaTheme` overrides.
2. **Milestone 3 (Extractor Parity)**:
   - Python extraction validation verifying zero full-sheet fallback UVs on enemies/items and presence of directly-embedded `DefineSprite` clips (`HammerBro`, `Lakitu`, `BulletBill`, `Bloopa`, `ExplodingRabbitLogo`, etc.).
3. **Milestone 4 (Sprite Layer Visibility & Alignment)**:
   - `src/__tests__/rendererSprites.test.ts`: `CustomMovieClip.removeObjsFromFrames` visibility rules for `Ryu`, `Sophia`, `Bill`, `Mario`, `Link`, `Simon`, and `MegaMan`.
4. **Milestone 5 (Collision, Hitboxes & Combat)**:
   - `src/__tests__/physicsCollision.test.ts`: SWF `hRect` hitbox parity, uncrouch headroom lock, overhead single-block priority + 9px corner rounding, enemy multi-row wall checks, Koopa ledge checks, kicked-shell brick breaking, projectile AABB collisions, and melee brick hits.
5. **Milestone 6 (Boot Flow, Grouped Menus & Cheats)**:
   - `src/__tests__/menusAndFlow.test.ts` *(7 tests)*: 2×6 `CharacterSelectBox` wrapping (`CHAR_SELECT_GRID_ORDER`), Konami code/action sequence cheat unlocking, `Options` navigation return stack, SFX/BGM mute volume computation, `TitleLevel` camera loop, and gameplay cheat hooks (`infiniteTime`, `invincible`, `alwaysBreakBricks`, `infiniteAmmo`).
## CI observation — 2026-12-28 (Windows self-hosted runner)

- **Observed:** auxiliary visual-CI run [#1](https://github.com/AngBan2x/new-super-mario-bros-crossover-visual-ci/actions/runs/52356482279), against game source commit `da3e4909e5b3d7d854467e4ef02cba211e73d552`, completed unit tests, type-check and production build successfully. Playwright reported 10 passed, 4 skipped and 1 failed.
- **Failure:** the first Mega Man/Bass Classic Mode settings test timed out after 30 seconds in its initial `page.goto('/', { waitUntil: 'domcontentloaded' })`. It failed before opening Options or asserting weapon preference behavior. The subsequent settings tests and gameplay/survival browser tests passed.
- **Interpretation:** this run establishes a first-navigation timeout, not a defect in weapon cycling or persistence. A cold Vite module-graph transform on the Windows runner is a plausible explanation, but the trace has not yet confirmed that cause.
- **Mitigation under verification:** the affected test now allows 60 seconds for its initial navigation/test budget. This changes test tolerance only; it does not alter application runtime. Re-run the full browser suite on the new commit before treating the issue as resolved.
