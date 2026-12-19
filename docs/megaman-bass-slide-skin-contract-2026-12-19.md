# Mega Man / Bass Slide Skin Contract — 2026-12-19

## Scope

This block verifies the skin-dependent gates that affect the Charge Kick/slide state: ordinary slide eligibility, the Charge Kick override, and the collision/pose distinction for dash-jump-capable skins. It does not expand the skin catalog or claim coverage for unmapped legacy menu entries.

## Original source contract

`src/com/smbc/characters/base/MegaManBase.as` establishes these rules:

- Mega Man has `canDashJump` only for `SKIN_ROKKO_CHAN` (source skin 11).
- Bass starts with `canDashJump = true` and `doubleJumpSkill = true`; its Quick Man NES/SNES skins (source skins 7 and 8) override both to `false` and set `skinDisableSlide = true` outside Character Select.
- Mega Man's Rock NES, Rock SNES, Francesca and Doropie skins set `skinDisableSlide = true` (source skins 16, 17, 25 and 26).
- `pressJmpBtn()` permits the slide-disabled skins to slide when Charge Kick has sufficient energy and is selected in the primary slot or as the active secondary slot.

The source `canDashJump` gate is separate from `skinDisableSlide`: it selects the 48px dash-frame hit rectangle and the stronger slide-jump behavior. A skin can have slide disabled without being treated as a dash-jump skin.

## Port coverage

The port resolves curated menu skin values to their original AS3 skin index through `resolveSourceSkinNum()`. `hasMegaManDashJump()` then models the source dash-jump flag, while `updatePlayerPhysics()` independently applies the source slide-disabled skin list and Charge Kick override.

Regression coverage now exercises all six explicitly source-disabled skin cases:

- Mega Man: 16, 17, 25, 26.
- Bass: 7, 8.

For each case, Down+Jump without Charge Kick does not start a slide; with Charge Kick selected and four energy units available, it starts the slide at the source 300px/s speed. Existing hRect tests cover the 27×30 standard slide pose and the 27×48 Rokko-Chan/standard Bass dash pose, and the Quick Man Bass 27×30 pose.

## Verification

Targeted physics collision suite: 392/392 passed. Full Vitest suite: 851/851 across 32 files; `npm run lint` (TypeScript), production build and `git diff --check` passed. Vite reports the existing 625.77 kB main JavaScript chunk above its 500 kB advisory threshold; this block does not change bundling strategy. The local full Playwright run did not complete: the first audio test failed after 31.1s and the next audio timing test continued for 2.9 minutes; I stopped the run rather than treating the unfinished suite as a pass. The failure is outside this skin-test block, but browser verification remains unconfirmed locally. GitHub Actions run `50527841282` passed all CI steps, including tests, type-check, build and browser smoke tests. Manual comparison against Flash remains part of final acceptance.

## Limits

The source rules above are directly grounded in the ActionScript implementation. This block does not resolve additional legacy skin-menu mappings not represented in `CHAR_META.defaultSkins`; those remain a separate catalog audit item.
