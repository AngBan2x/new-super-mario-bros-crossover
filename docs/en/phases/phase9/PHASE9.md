# Phase 9. Level collections (Lost Levels and Special)

**Status: planned (not started).** It is numbered 9 so that the existing references to phases 5-8 (audio, UI, characters, modernization) do not have to be renumbered; it can be pulled forward at any time after Phase 4, except for the title-screen selector (9A), which relies on Phase 6.

## Starting point (2026-12-22)
- The original has three `MapPack`s (`data/MapPack.as`): `Smb` (33 levels, 1-1 to 9-1), `LostLevels` (52 levels) and `Special` (32 levels). The data are in `assets/documents/levelData*.xml` and are copied to `web/public/assets/level/`.
- The port only plays `Smb.xml`. There is a **debug shortcut** `?debug&pack=LostLevels` or `&pack=Special` (combinable with `level=` and `col=`), with no real selector or progression between collections.
- `tests/packs.ts` checks that all 117 levels of the three collections load and run for 2 s without errors (it does not check that they look or play right).
- Objects that only appear in the other collections and that the port does not recognise yet: `enemySpiney`, `lakituEndMiddle` (Lost Levels) and `springGreen`; appearance unchecked: `groundMushroomSinLft/Rht`, `standardPlatformStemMid/MidTop/RhtTop`, `sceneryText_*`, `cloudSmall`, `hillBig`.
- Pickups that only exist in these collections and already work: hammer (12), wing (4 of 5) and Exploding Rabbit (1), see L23 of `PHASE4_LOG.md`.

## Plan
- [ ] **9A. Collection selection**: list of collections and of levels per collection (own identifiers and world names), loading the chosen collection, advancing to the next level inside it, last level/ending of each; difficulty and progress saved per collection. The final interface (title screen) comes with Phase 6; meanwhile the pause-menu selector is enough.
- [ ] **9B. New objects**: `enemySpiney` (and its Lakitu egg version), `lakituEndMiddle`, `springGreen`, decorations and platforms with unchecked appearance (see above), reviewing the AS3 source in each case and comparing with the original game.
- [ ] **9C. Rules of each collection**: per-level times, halfway points, `HideOnDifficulties`, the usual items and enemies of Lost Levels (poison mushrooms, hammers, clocks), bosses and endings of each collection; check any rule that `MapInfo`/`LevelID` distinguish by collection.
- [ ] **9D. Verification pass**: play or simulate every level of the collections (at least to the end) and log errors in `PHASE9_LOG.md`; extend `tests/packs.ts` to reach the end of each level where possible.
- [ ] **9E. Music of the collections**: music does not depend on the collection but on the chosen music set (`MusicSets`: by character, by map/level or random) and on the level; here we only have to make sure the tracks of the Lost Levels and Special levels exist and are assigned correctly (with the audio phase).

## Dependencies
Phase 4 (enemies and pickups, done except swimming), Phase 6 (UI and flow: title and final selector), audio phase (music per level). Any pending physics work (swimming for the wing and water levels) affects the levels of these collections.
