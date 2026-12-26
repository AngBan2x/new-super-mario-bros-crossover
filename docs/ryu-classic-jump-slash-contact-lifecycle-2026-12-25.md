# Ryu Classic Jump Slash contact lifecycle — 2026-12-25

## Original ActionScript contract

Read-only source comparison:

- `src/com/smbc/characters/Ryu.as` starts Jump Slash only while Ryu is in `ST_JUMP`, the selected special weapon is Jump Slash, the action is not already active, and Ninjitsu ammo is sufficient.
- `jumpSlashStart()` starts the existing flip timer if needed, spends five Ninjitsu unless Infinite Jump Slash is active, moves the MovieClip to `FL_JUMP_SLASH_START`, sets the private `jumpSlash` flag, and plays the dedicated source Jump Slash sound.
- `checkFrame()` loops `FL_JUMP_SLASH_END` back to `FL_JUMP_SLASH_START` while the character remains in `ST_JUMP`.
- `hitEnemy()` and `hitGround()` call the inherited `landAttack()` while Jump Slash is active. `Character.landAttack()` uses the shared hit-deduplication and piercing/non-piercing attack path; it does not automatically bounce the character.
- Landing clears Jump Slash. Wall attachment also clears it. The original collision tester owns the exact attackable-object contact rules.

## Port change

The port now represents Jump Slash as an airborne action rather than a 200ms melee pulse:

- Starting Classic Jump Slash spends the source five-point reserve and sets `ryuJumpSlashActive`.
- The action remains active across combat updates while airborne.
- Enemy contact uses Ryu's current hero collision bounds and the existing enemy damage path.
- Enemy contact mirrors `Character.hitIsAllowed()` and its `C_HIT_DCT/L_HIT_DCT`: one hit while overlap persists, with another hit permitted after a separated update and re-entry.
- The renderer advances the actual `jumpSlashStart` through `jumpSlashEnd` SWF label range at the source 45ms animation cadence.
- Brick/ItemBlock tiles are attacked on first overlap, with the previous-update tile ledger preventing repeat hits while contact persists. The port reuses the existing block-hit path: item blocks bounce/reveal and empty bricks break, matching `Brick.hitByAttack()`.
- Non-attackable solid tiles are excluded.
- Landing, wall attachment, or vine attachment clears the active state and both hit ledgers.
- The action no longer applies the ordinary sword hitbox immediately at activation.

## Known limits

The renderer now advances the original `jumpSlashStart`–`jumpSlashEnd` label range at the source 45ms cadence using the extracted clip label table. Tile and enemy contact are still approximated by the player's collision bounds in the combat update; the original collision tester can also contact non-tile `IAttackable` Ground objects that the tile-map port does not represent. Dedicated Jump Slash SFX parity remains open.

## Verification

Regression coverage asserts ammo debit, persistent airborne state, source-cadence visual state, no immediate sword pulse, enemy/tile consecutive-contact de-duplication and re-entry, rejection of non-attackable terrain, ledger reset on activation, and cleanup on landing. CI must pass Vitest, TypeScript, production build and Playwright before this change is considered verified.


## Ground-object coverage audit (2026-12-25)

The original `Ryu.hitGround(Ground, ...)` invokes `landAttack()` only when the contacted Ground also implements `IAttackable`. A repository-wide inspection of the original `src/com/smbc/ground/*.as` classes found `Brick` as the only Ground class declaring `implements IAttackable`; `ItemBlock` inherits from the Brick hierarchy. The base `Ground` class is not attackable. The web port's `brick` and `qblock` tile handling therefore covers the source Ground implementations currently present; adding generic solid-tile or scenery attacks would be incorrect. No separate non-tile IAttackable Ground implementation was found in this source set.


## Classic sword contact frames (2026-12-25)

The original `Ryu` updates its attack hit rectangle only on `ATTACK_FRAMES_DCT` labels. For standard Ryu skins those are `attack-2` / `attack-3`, `fallAttack-2` / `fallAttack-3`, and `crouchAttack-2` / `crouchAttack-3`; the source animation timer advances at 45ms. Its exact hit rectangles are `(16,-50,48,13)` standing, `(16,-38,48,15)` crouching, `(16,-50,75,32)` with Sword Extension, and `(16,-38,79,32)` crouching with Sword Extension. The port now delays regular sword contact until source frames 2–3 and retains contact ledgers across those frames, so a continuously overlapped enemy or item block is not hit once per update. The renderer uses the same 45ms frame clock while this attack is active.

The dedicated Jump Slash remains a separate airborne attack lifecycle and is not routed through the regular sword-frame window.

## Haggle Man sword contact frames (2026-12-26)

`Ryu.setCurrentBmdSkin()` selects a separate `ATTACK_FRAMES_DCT` for source skins 3 and 4 (Haggle Man NES/SNES): standing `attackStart`/`attack-2`, falling `fallAttackStart`/`fallAttack-2`, and crouching `crouchAttackStart`/`crouchAttack-2`. Other Ryu skins use frames 2–3 for each pose. The port now shifts the 45ms contact window to frames 1–2 (zero-based) for skins 3–4 while retaining frames 2–3 for skins 0–2. Hitbox geometry and sword-extension rectangles remain unchanged.

Regression coverage checks both Haggle Man skins across standing, falling, and crouching poses, while the existing standard-skin test continues to assert delayed contact.

## Full six-frame sword animation (2026-12-26)

The original Ryu attack timeline advances six labels at 45ms each: `Start`, `-2`, `-3`, `-4`, `-5`, `End` for standing, falling, and crouching. The port now preserves all six visual poses for 270ms. The source `SKIN_ORDER` and constants show that the curated menu's Shadow of the Ninja entry maps to source skin 10 (Hayate), Haggle Man maps to source skin 3, and Master System maps to source skin 8. Contact timing now checks the resolved source skin, not the curated menu index. The renderer also recognizes the canonical `UPG_swordExtension` pickup ID; this is required to enable `swordWaveStg` on frames 1–3 and the extended `swordStg` blade on frames 4–5. Layer transforms continue to be applied from extracted frame data and mirrored with the parent Ryu facing transform.

## Sword layer transform evidence boundary (2026-12-26)

The renderer applies each extracted bitmap layer's own x, y, scaleX, scaleY, and rotation, then mirrors the complete Ryu clip through its facing transform. This is the correct transform path for both swordStg and swordWaveStg; no sword-specific positional or angular override is warranted by the ActionScript examined so far.

The current gpt/web-port Git tree does not contain public/assets/extracted/sprites-manifest.json or the Ryu BMD sprite sheets (the tracked extracted public assets are audio only). Consequently the original sword layer UVs and per-frame numeric transforms cannot be inspected or pixel-compared from this branch. Exact blade pivot, tip position, and angle comparisons remain unverified until those original extracted graphics are available; no coordinates have been guessed or fabricated.
## Star-power contact parity (2026-12-25)

`Ryu.hitEnemy()` calls `landAttack()` for Jump Slash only while `!starPwr`. When Star power is active it delegates to the base no-op enemy handler, so enemy damage is suppressed. `Ryu.hitGround()` has a separate condition and still calls `landAttack()` for an `IAttackable` Ground during Jump Slash, regardless of Star power. The port now clears the enemy-contact ledger while `starTimer > 0` and resumes damage immediately when it expires, without changing the attackable tile path. Regression coverage verifies both the skipped enemy hit and uninterrupted block contact.
