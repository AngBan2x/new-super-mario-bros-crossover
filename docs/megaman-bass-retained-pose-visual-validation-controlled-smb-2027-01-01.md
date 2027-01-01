# Mega Man / Bass retained-pose visual validation — controlled SMB skins — 2027-01-01

## Purpose

This pass replaces the uncontrolled comparison recorded in the earlier visual-validation note. The earlier run did not normalize the randomly selected map/character skins; its Bass palette and stage-palette discrepancy was therefore not valid evidence of a port regression.

## Controlled selections

Both builds were captured on SMB World 1-1 with the SMB NES map skin and each character's skin index 0.

| Setting | Original Flash | Web port |
|---|---|---|
| Map set / campaign | SMB | SMB campaign |
| Map skin | Index 0; MapSkinMenu title `SUPER MARIO BROS.` | `mapSkin: 0` (`Super Mario Bros. (NES)`) |
| Random map skin | Disabled for the comparison | `randomMapSkin: false` |
| Mega Man skin | Index 0; skin menu title `MEGA MAN` | `perCharSkin.megaman: 0` |
| Bass skin | Index 0; skin menu title `MEGA MAN 10` | `perCharSkin.bass: 0` (`Bass (NES)`, source game Mega Man 10) |

Source cross-checks:
- Original `src/com/smbc/graphics/BmdInfo.as`: `SKIN_NUM_SMB_NES = 0`, `SKIN_NUM_SMB_SPECIAL = 14`.
- Original `src/com/smbc/data/GameSettings.as`: `DEF_MAP_SKIN_NUM = SKIN_NUM_SMB_NES` and `randomMapSkin = false` defaults.
- Original `src/com/smbc/characters/Bass.as`: `SKIN_BASS_NES = 0`, `SKIN_BASS_SNES = 1`.
- Port `src/data/catalog.ts`: map skin 0 is SMB NES; Bass skin 0 is Bass (NES), source game Mega Man 10; Mega Man skin 0 is Mega Man (NES).
- Port `src/App.tsx`: persisted settings are loaded from `smbc_settings_v3`; `randomMapSkin` can replace `mapSkin` when a run starts. The capture explicitly supplied `mapSkin: 0`, `randomMapSkin: false`, and per-character skin indices 0.

## Capture method

Compared the original SWF in Adobe Flash Player 32 with the web port running locally. Each scene was captured at 512×480 stage size. The browser canvas screenshots were normalized from their CSS-scaled 667×625 captures using nearest-neighbor resampling.

For each character:
- Idle: after the level started and the spawn pose settled.
- Walk: Right held for 420 ms.
- Walk-to-jump: Jump pressed for 160 ms while Right remained held.

Original Flash uses its configured jump key (Z); the port uses its configured jump key (X). The action sequence and durations were matched. The comparison sheets and raw captures remain local in ignored `test-results/` and are not committed as game assets:
- `visual-fixed-smb-megaman.png`
- `visual-fixed-smb-bass.png`
- `original-fixed-{megaman,bass}-{idle,walk,walk-jump}.png`
- `web-fixed-{mega man,bass}-{idle,walk,walk-jump}.png`

## Findings

### Mega Man

- With the map and character skin fixed, the idle silhouette, palette, and facing are closely aligned.
- The sampled walk pose is broadly consistent; small position/timing differences remain in the full-scene captures.
- The walk-to-jump pose matches in its broad silhouette, including raised arms and separated legs.
- No obvious retained-pose regression was observed in these three sampled states.

### Bass

- The previous orange/black versus blue/yellow discrepancy disappears when both builds use SMB NES map skin 0 and Bass skin 0.
- The idle silhouette and palette are closely aligned.
- The sampled walk and walk-to-jump silhouettes are also broadly consistent, including the raised-arm airborne pose.
- The earlier Bass skin-mismatch finding is superseded; it was caused by uncontrolled skin selection in the earlier capture, not established evidence of an asset-index bug.

## Remaining limits

- This is a qualitative full-character/full-scene review, not an isolated pixel diff of the `MegaManArm` subclip.
- The map palette now matches at a broad level, but tile rendering details and some placement/timing differences remain visible.
- HUD layout and typography still differ between Flash and web.
- Vine-climb and slide were not sampled on SMB 1-1. They remain unverified in this pass.
- Therefore this pass supports close qualitative pose parity for the sampled states, not a claim of pixel-perfect parity.

## Conclusion and next validation

The controlled comparison confirms that the prior Bass discrepancy was a test-setup error. Mega Man and Bass both show close qualitative pose correspondence for idle, walk, and walk-to-jump with matching SMB NES map and character skin indices. Continue by isolating the arm subclip and validating vine-climb/slide on levels that actually contain those transitions.

## Follow-up verification — 2027-01-01

The follow-up resumed from `gpt/web-port` at `3ae9a49` (`refactor(megaman): remove duplicate arm pose assignment`). The isolated clone was clean and its remote branch pointed to the same commit.

Checks rerun against that commit:

- `bun test src/__tests__/superarmposition.test.ts src/__tests__/superarmcombat.test.ts src/__tests__/superArm.test.ts src/__tests__/classicMegaManControls.test.ts` — 134 passed, 0 failed (494 assertions).
- `bun run lint` — passed (`tsc --noEmit`).
- `bun run build` — passed; Vite emitted the existing advisory that the main minified JS chunk exceeds 500 kB.
- `bun run test:e2e -- e2e/smoke.spec.ts` — 3 passed: application boot, launch a Mario run, and Mega Man weapon selection/attack input.

The local web build was reachable at `http://127.0.0.1:3000` through the isolated browser runner. This confirms browser availability and the smoke path, but it is not a visual arm-frame comparison.

A direct Flash-versus-web capture of `shoot`, `throw`, `standThrow`, and `fist` in both facing directions could not be performed in this pass: the linked-computer desktop capture endpoint returned `PLAN_UPGRADE_REQUIRED` for computer use. The browser runner is headless and does not expose a screenshot of the Flash desktop window. No source geometry or pose values were changed based on an unobserved comparison. Those four arm states and both directions remain explicitly unverified against Flash; the existing controlled idle/walk/walk-jump evidence above is not a substitute.

GitHub Actions lookup for commits `b2e640d` and `3ae9a49` returned no associated push workflow runs, and the combined status endpoint returned no status checks. The local checks above are therefore recorded as local verification, not CI success.
