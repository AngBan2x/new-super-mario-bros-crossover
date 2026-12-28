# Enemy death and ammo-drop parity — 2026-12-15

## Original source contract

Static inspection of the read-only original source establishes the following:

- `Enemy.die()` is idempotent once `cState == ST_DIE`.
- It increments `StatManager.numArmoredEnemiesDefeated` when the enemy accepts `PR_PIERCE_PAS`, and increments `numEnemiesDefeated` outside the title level.
- It removes all status properties, status effects and hit-testable registrations, removes the enemy from the color-cycle manager, and calls `RandomDropGenerator.checkDropItem(player.charNameCaps, this)` only when `dropsItems` is true.
- Base `Enemy.dropsItems` defaults to true. `Bowser.as` sets `dropsItems = false`; this applies to both Bowser and BowserFake.
- `RandomDropGenerator` uses `player.dropRate + GameSettings.itemDropRate.dropRateOffset`; the base character drop rate is 0.25. It first rolls the chance, then selects from the active character's `dropArr`. Its condition rejects only `roll > dropRate`, so the exact boundary is inclusive.
- The only non-empty character `DROP_ARR` declarations found in the original character source are Link, Samus and Sophia. Other character classes inherit the empty default array; they do not have undocumented generic enemy-ammo tables.
- Link's modern mode uses the mixed arrows/bombs array when bow is active (arrows below 0.5, bombs at or above 0.5); without bow it defaults to bombs even before the bomb upgrade. Classic mode prefers bombs when the bomb upgrade is active, otherwise arrows when bow is active, otherwise no drop.
- Samus drops missile ammo in modern mode, and only when the missile upgrade is active in classic mode.
- Sophia's modern mode chooses standard/homing missile ammo evenly; classic mode chooses the enabled family, preferring standard missiles when both are active.

The original also selects character-specific death visuals based on the damage source (Sophia explosion, Mega Man explosion, Link explosion, Simon flame, Samus explosion, Bill explosion, Ryu explosion, or Mario fireball burst), before applying the shared death state and motion. These visuals are a separate parity concern from drop selection.

## Port state before this change

- Sophia's 25% enemy ammo drop logic already existed in `sophiaDrops.ts`.
- Link and Samus regular ammo pickups and collection handlers existed, but enemy deaths did not create those pickups.
- The Sophia helper rejected an exact roll of 0.25, contrary to the source's strict-greater-than rejection.
- The port already applied shared enemy death motion and cleared its represented freeze/stop/hit-flash timers. It did not yet implement the original StatManager counters or all damage-source-specific death clips.

## Implemented in this phase-2 slice

- Added `enemyDrops.ts` to select only the source-backed Link, Samus and Sophia drop tables.
- Wired that selection into both projectile-driven and direct enemy-death paths.
- Implemented Link modern/classic selection and Samus modern/classic eligibility from the original declarations.
- Preserved the original inclusive 25% boundary for Sophia and all new drop paths.
- Suppressed drops for Bowser/BowserFake, matching `dropsItems = false`, and outside active gameplay.
- Reused the existing regular ammo pickup kinds and collection paths. Link ammo drops are marked boomerang-grabbable, as regular `REG_` pickups are in the source.
- Added deterministic tests for probability boundaries, Link's drop table, Samus eligibility, collection, the real `damageEnemy()` path, and Bowser's no-drop exception.

No original AS3 source or extracted assets were modified or committed.

## Validation

- `bun test ./src/__tests__/enemyDrops.test.ts`: 8/8 passed.
- `bun test ./src/__tests__/sophiaDrops.test.ts`: 17/17 passed.
- `bun run test`: 19 files, 604/604 passed.
- `bun run lint`: passed (`tsc --noEmit`).
- `bun run build`: passed; existing Vite main-chunk advisory remains (590.77 kB minified).
- `bun run test:e2e`: 7/7 passed locally with original assets, including audio and SMB 6-2 pipe transitions.
- GitHub Actions [run 49604659680](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49604659680) passed on exact HEAD `0f9deb7fe686838efb566569c8027e3176726869`: 599 unit tests passed, 5 source-asset-dependent unit tests skipped, and Playwright reported 3 smoke tests passed / 4 original-media tests skipped.

## Explicit remaining gaps

- The original `itemDropRate.dropRateOffset`, `ALWAYS_DROP_ITEMS` debug override and any non-default `player.dropRate` are not represented in the current web settings model; this implementation uses the source default 25%.
- Original enemy-defeat and armored-enemy StatManager counters are now modeled in GameState. The armored counter follows `PR_PIERCE_PAS`; the normal defeat total excludes the title level, and both counters increment only once per death.
- Full original status-property/hit-test cleanup remains open. Character-specific death visuals and Bowser's death/bridge lifecycle have since been ported in the 2026-12-27 follow-up below; their original asset rendering still needs source-media acceptance.
- Automated verification of these drop rules does not replace manual original-versus-port acceptance.


## Follow-up: original enemy defeat statistics — 2026-12-27

The port now initializes `numEnemiesDefeated` and `numArmoredEnemiesDefeated` to zero in GameState. The shared enemy death transition increments the armored counter when the enemy has a positive `pierceResistance` (or the legacy `armored` fallback), then increments the normal defeat total only outside title mode. The transition is guarded against already-dead/squished enemies.

Tests cover normal deaths, `PR_PIERCE_PAS` deaths, repeated damage after death, and the original title-level counter asymmetry.

Implementation commits:
- `8c90253afd753776bd1f80ba38db23ed9c82e9a6` — add StatManager counter fields.
- `8b4717227634ac6d5512e25aaa64dbb7ff375355` — initialize both counters.
- `d089b9ea89c166dc42e4a207fddb844de8fed19c` — count source enemy death transitions.
- `b79a36533f28ea750db31e290208003071f1e63a` — cover normal/armored/title/idempotent counter behavior.

Remaining gaps in this audit are full status-property and hit-test cleanup, all damage-source-specific death clips, Bowser bridge/death lifecycle, and manual original-versus-port acceptance.


## Follow-up: character death visuals and Bowser axe/bridge lifecycle — 2026-12-27

### Original source contracts checked

The source implementation is in:
- [Enemy.die()](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/enemies/Enemy.as)
- [LinkSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/projectiles/LinkSimpleGraphics.as)
- [SimonSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/SimonSimpleGraphics.as)
- [SamusSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/SamusSimpleGraphics.as) and [SamusGuts](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/projectiles/SamusGuts.as)
- [BillSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/BillSimpleGraphics.as)
- [RyuSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/RyuSimpleGraphics.as)
- [MegaManSimpleGraphics](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/MegaManSimpleGraphics.as)
- [StarBurst](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/StarBurst.as)
- [Bowser](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/enemies/Bowser.as), [BowserAxe](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/pickups/BowserAxe.as), and [BowserBridge](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/ground/BowserBridge.as)

The source dispatches death clips from the concrete damage source, then continues the shared Enemy.die() cleanup/motion unless that branch destroys and returns. Bowser explicitly sets `forceDefaultDeath = true`, suppresses drops, and selects `die_${level.worldNum}`; BowserAxe collapses bridge pieces right-to-left at 75ms intervals, and each replacement BowserBridge break clip advances at 50ms. BowserAxe's regular/hit animation timer is 130ms. Bowser sets `stopHit = true` during bridge collapse.

### Port implementation

- Added attack-identity-to-source-clip dispatch:
  - Link: `LinkSimpleGraphics`, 85ms frames, `LinkKillEnemySnd`.
  - Simon: `SimonSimpleGraphics`, 100ms frames.
  - Samus: `SamusSimpleGraphics`, 55ms frames.
  - Bill: `BillSimpleGraphics`, 130ms frames, `BillEnemyExplodeSnd`.
  - Ryu: `RyuSimpleGraphics`, 33.3ms frames, `RyuKillEnemySnd`; the source Ryu path omits the generic kick cue.
  - Mega Man/Bass: their respective `*SimpleGraphics` clip, 32ms frames.
  - Mario Fireball: `StarBurst` at the source's 12px horizontal offset; the ordinary flipped death motion remains active.
  - Sophia continues to use the dedicated `SophiaExplosion` timeline.
- Restored the generic Enemy.die() kick cue alongside the Link/Simon/Samus/Bill/Mega Man/Ryu-independent clips; added the three source-specific Link/Bill/Ryu sound cues to the audio registry.
- Source clip branches that call `source.destroy()` now remove the enemy from the runtime collection after drop/stat accounting. Bowser bypasses character-specific clips, as required by `forceDefaultDeath`.
- Samus's missile, bomb, ice and Screw Attack deaths spawn four `SamusGuts` pieces. Normal beam and Wave Beam deaths do not. The pieces use the source horizontal speed (300px/s), vertical impulse (-200px/s), top/mid gravity (500/350px/s²), 100px travel limit and 30fps animation.
- Bowser normal bridge rendering now uses `GroundTheme:bowserBridge`; each destroyed bridge tile is replaced by the `BowserBridge:breakStart` clip at ground depth, advancing every 50ms. The existing bridge collapse timer still removes one piece every 75ms.
- Bowser's world-specific death label and zero horizontal velocity are applied. Damage is ignored while its axe bridge phase is active, matching the source `stopHit` lock.
- BowserAxe remains visible after activation and loops its four-frame hit clip at 130ms. When no live Bowser exists, axe collection proceeds directly to the walking goal; with Bowser, the player resumes immediately after the final bridge piece, without an extra fixed delay.

### Regression coverage

Tests now cover the source clip/timing map, Link/Bill/Ryu audio identities, enemy removal for source-destroyed clips, SamusGuts eligibility/physics, Bowser's default death label and horizontal stop, Bowser hit lock, axe behavior with/without a live Bowser, bridge break clips, and immediate goal resumption after the last piece.

### Remaining acceptance

- Original extracted character MovieClip sheets must be present in the runtime manifest to render the new timelines. CI's browser smoke verifies the app build, not visual parity against the original EXE.
- Link's 30ms FLASH_GENERAL palette cycle and BowserAxe's map-palette-defined initial delay are implemented and covered by source-derived tests. Their extracted PNG data was also exercised in a Chromium canvas harness; see `docs/palette-visual-runtime-validation-2026-12-28.md`.
- Full Enemy.die() cleanup of source property/status/hit-test/color-object registries remains only partially represented because the port does not yet have separate registries for those systems.
- Full React-game visual acceptance remains open: the Chromium harness validates the exact source crops, palette substitution and frame selection, but is not a live gameplay capture with the generated asset manifest. Audio playback with the original extracted sound bank also remains unverified.

Implementation commits include:
- `129755f062dfb78d7b02f919aff21834e6277a33` — source attack to character death clip mapping.
- `dc109b0ab1da9ffeb685e10ff1674f4721b47483` — source clip rendering and enemy sprite ownership.
- `f1ad5c7971113f7185fe464c912fe3e01d22396a`, `b754f1e5263827809fb5b51c10ad2a04ed54c417`, `4e62b303ffdb619b306f5e6b182cdbc772dc092e` — original Link/Bill/Ryu kill SFX and source generic-kick layering.
- `621958fc880f4e20578ddea28a732d7a994c8d47`, `5c6785d9d7b8852c3ba4f22bd04cefd39e35ff88`, `d3e95803b19ca644dd1e7965bd2903042a6d8a20` — SamusGuts source debris and physics.
- `9689bccebc2ef071a77151dcfeae0c4acd1d3589`, `9e8cf2fddb0279f292ce9b088b8a007b109e4993`, `97c49a4f7f798f681b51cadd18a5fec131b77c69`, `683dd489b28a466d5379dfc1e628c19e7aa41113` — Bowser axe activation, hit animation and world-specific death.
- `4e43de9ac58f04eced6906943f573dcfb7b10664`, `96e3245634dad6acb24f6b8c2a46624e1c0af129`, `f12a801f3d53444f216c07b956411a590b27d607`, `a9b53999c7e0dcf6ff194678687645311bdbd9cf` — Bowser bridge break clip and ground-depth rendering.

Verification:
- GitHub Actions run `52159263651` passed tests, type-check, build and Playwright browser smoke on the complete code changes through `7827d72e79aab68280369f370bdb617f375f9d14`.
- The smoke test does not load/compare the original extracted character SWF assets or perform a subjective audio check; those remain explicit acceptance items above.

## Follow-up: Link enemy-explosion palette contract — 2026-12-27

A direct read of the original `LinkSimpleGraphics.as` establishes the missing flash behavior more precisely:

- The Link enemy-explosion clip uses an 85ms accurate animation timer.
- It owns a separate 30ms flash timer (`ENEMY_EXP_FLASH_TMR_DEL`).
- It selects palette object `LinkEnemyExplosion` and palette order `PaletteTypes.FLASH_GENERAL`.
- It starts at `enemyExplosionStart`, positions at the source enemy's hitbox midpoint, plays `SFX_LINK_KILL_ENEMY`, and destroys the source enemy immediately.
- The clip destroys itself after `enemyExplosionEnd`.

This confirms that the missing 30ms cycle is a palette-cycle effect attached to the Link death clip, not a global enemy hit-flash timer. The port's generic `hitFlashTimer` is therefore not an acceptable substitute. The port already models the 85ms clip, source-specific sound and source-enemy removal; the remaining implementation must reproduce the `LinkEnemyExplosion` / `FLASH_GENERAL` palette selection and its 30ms cadence using the extracted Link palette data. No palette colors or frame sequence should be inferred without that source data.

Source: [original LinkSimpleGraphics.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/projectiles/LinkSimpleGraphics.as), inspected 2026-12-27.

## Implementation follow-up: Link palette, BowserAxe delay and Enemy.die cleanup — 2026-12-27

### LinkSimpleGraphics: original FLASH_GENERAL palette cycle

Implemented in `src/engine/assets.ts` and `src/engine/renderer.ts`:

- The palette source is the extracted `link_palette` sheet, using `Link.IND_CI_LinkEnemyExplosion = 8`; this is not the playable Link palette item.
- The source `PaletteSheet.TYPE_CHARACTER` layout uses 24px columns. The port locates the first `COLOR_NEW_FLASH_PALETTE` marker and includes only following `COLOR_NEW_ROW` continuation rows, matching `Palette.extractPaletteByColorType()`.
- The palette column advances on the clip's own 30ms timer. The first palette update occurs after the first timer tick; the counter wraps over the extracted flash rows exactly as `CustomMovieClip.flash()` does.
- Each frame maps item 8's standard column (column 0) to the extracted flash column, using the original palette colors in the PNG. No replacement colors are hardcoded.
- The selected source and destination palette item/column are passed through the renderer so this recolor is isolated to the Link enemy-explosion asset.
- `link_palette` and numbered map palette sheets are preloaded with the core extracted assets.

Source references:
- [Link.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/characters/Link.as) — palette item 8.
- [CustomMovieClip.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/explodingRabbit/display/CustomMovieClip.as) — `setUpCommonPalettes()`, `flash()`, and 30ms timer handling.
- [PaletteSheet.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/PaletteSheet.as) and [Palette.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/graphics/Palette.as) — palette-column layout and marker extraction.

### BowserAxe: map-palette-defined initial frame delay

Implemented in `src/engine/assets.ts` and `src/engine/renderer.ts`:

- The source obtains the delay from `GraphicsManager.getFrameDelay(axe.getPaletteByRow(0))`.
- `MapInfo.BowserAxe = 60`; the port reads palette item 60 from the selected map palette sheet.
- It finds the `COLOR_ANIM_FRAME_DELAY` marker and counts the following non-transparent palette entries, matching the source's `curCol` loop.
- The resulting count is applied as extra 130ms holds while the axe is on its `start` label. The hit animation retains its existing 130ms cadence and does not receive the initial-start delay.

Source references:
- [MapInfo.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/data/MapInfo.as) — item 60.
- [GraphicsManager.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/managers/GraphicsManager.as) — `getFrameDelay()` and `COLOR_ANIM_FRAME_DELAY`.
- [BowserAxe.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/pickups/BowserAxe.as) — start-frame delay behavior.

### Enemy.die(): cleanup represented by the current runtime model

Implemented in `src/engine/enemies.ts` as `clearEnemyDeathRuntimeState()`, called before default death motion:

- Clears freeze/stop state, hit-flash state, Ryu's hit-delay timer, and enemy AI shoot/jump timers.
- Removes the represented armor, pierce-resistance and fire-immunity properties after armor-defeat statistics have been recorded.
- The terminal `dead` state exits the enemy update loop before collision handling; `damageEnemy()` also rejects dead/squished enemies. Source-specific death clips remove their source enemy from the active enemy collection.
- The port has no separate general-purpose runtime property registry, status-effect registry, hit-test registration collection or color-cycle manager. Their current equivalents are the entity fields and terminal-state collision gate described above. This commit does not fabricate unused registries; if those systems are introduced, they must be connected to this same death cleanup contract.

Source reference: [Enemy.as](https://github.com/JayPavlina/super-mario-bros-crossover/blob/main/src/com/smbc/enemies/Enemy.as) — `die()` ordering: armor statistic, property/status/hit-test removal, color-object removal, then death behavior.

### Verification scope

`src/__tests__/sourcePaletteParity.test.ts` verifies the extracted Link flash-column sequence, skin-specific wrap lengths, BowserAxe's four-tick map-000 delay and represented enemy runtime cleanup. On 2026-12-28, a headless Chromium canvas harness loaded the original extracted PNG sheets and produced zero pixel mismatches across 242,501 compared pixels for Link and BowserAxe source-frame samples. This validates the palette/frame rendering path, not the complete React game's live gameplay; that final acceptance still requires the generated asset manifest to be loaded in the full port.
