# Ryu Jump Slash audio source recovery — 2026-12-27

## Result

**Blocked: the supplied original binaries do not contain a separately extractable `RyuJumpSlashSnd` audio resource.** The source code proves that Jump Slash requests a dedicated cue, but none of the supplied binary builds provides its sample. Do not alias `RyuAttackSnd`, `LinkBoomerangSnd`, or a synthesized effect and label it original.

## Source contract

The supplied original ActionScript 3 `Ryu.as` declares:

- `SN_JUMP_SLASH = SoundNames.SFX_RYU_JUMP_SLASH`
- `jumpSlashStart()` calls `SND_MNGR.playSound(SN_JUMP_SLASH)`

The web port currently calls `soundManager.playSound('ryuSlash')` in `performRyuSlash(state, true)`. That is a known audio parity mismatch; the current synthesized `ryuSlash` fallback is not evidence of the original sample.

## Binary inventory checked

The following user-supplied SWF builds were parsed at the SWF tag level. `DefineSound` tags and exported/symbol-linked sound classes were enumerated; the 2.1.11/offline builds contain the `SFX_RYU_JUMP_SLASH` / `RyuJumpSlashSnd` identifier strings in their ActionScript constant pools, but do not export a corresponding embedded sound class or provide a matching `DefineSound` resource.

| Build | DefineSound tags | Finding |
|---|---:|---|
| Offline executable's embedded SWF (v14) | 13 | IDs 287–299; exported sound classes include Link, Samus, Bill and game UI sounds, not `RyuJumpSlashSnd`. |
| Trilogy 2.1.11 | 12 | Includes Ryu code and Jump Slash identifiers, but no exported `RyuJumpSlashSnd` sound class. |
| Trilogy 1.2.03 | 84 | Contains older `RyuAttackSnd`, `RyuJumpSnd`, damage and throw sounds; no Jump Slash identifier/clip. This is not a valid substitute. |
| Trilogy 3.1.21 | 0 | This build has no Ryu implementation. |

The offline SWF also has 499 `DefineBinaryData` tags; their payloads were checked for common standalone WAV/Ogg/MP3/FLAC signatures. No matching audio file was found. This is not proof that no external/remote asset bank ever existed; it establishes that the provided package is insufficient to recover the exact sample.

## Input fingerprints

SHA-256:

- Offline embedded SWF: `978d4a9b07d5b08256efff194717239339b546007053da0b9b66e973ccd6045c`
- Trilogy 1.2.03 SWF: `dde1b7a8ffb1e1807f1e8fc135a7fd5120b8ca28ef11e2f4e4b5cdc4feae93e9`
- Trilogy 2.1.11 SWF: `c5af145b9774dbc3268bee4c0c91d25fa429cd45c23ffc2c741ca0c214fa03de`
- Trilogy 3.1.21 SWF: `ecf7c70cbf8dfad43c092f247e2b16dff67272bd092d184eb062089c6d9e5163`
- Supplied executable: `9f3ee973f8588443cac937e62f22467706ebdcb12663acce5e31747216c4a9f7`

## Required next input

To finish exact audio parity, obtain one of:

1. The original resource file/bank containing the `RyuJumpSlashSnd` sample; or
2. The matching original runtime/package from which that sound class resolves its audio data.

Once available, map the exact extracted resource key to a dedicated `ryuJumpSlash` cue, verify decoded sample metadata and audible signal in Chromium, and test attack start/end, left/right facing, enemy contact, attackable-ground contact, continuous-contact de-duplication, landing, wall-cling cancellation and damage cancellation. Until then, report the audio item as blocked rather than complete.

## Scope protection

This is an evidence-only blocker record. No Ryu animation matrices, attack hitboxes, contact semantics, or runtime files were changed. No generated copyrighted audio assets were added to the repository.
