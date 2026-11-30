# Automated Testing & Verification Strategy

## Test Runner & Commands

| Command | Purpose |
| --- | --- |
| `npm test` | Runs all TypeScript unit tests in `src/**/*.test.ts` via Vitest + `jsdom`. |
| `npm run lint` | Runs `tsc --noEmit` across the entire TypeScript project. |
| `npm run build` | Builds the production Vite bundle into `dist/`. |
| `npm run extract:check` | Validates local extracted SWF images, sprite manifests, SFX, and campaign XMLs. |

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
5. **Milestone 6 (Boot Flow & Grouped Menus)**:
   - `src/__tests__/menusAndFlow.test.ts`: Boot sequence (`boot_logo -> disclaimer -> title -> start_menu`), grouped `OptionsMenu` categories, `NewGameOptionsMenu`, `CharacterSelect`, `PauseMenu`, and `InformativeBlackScreen`.
