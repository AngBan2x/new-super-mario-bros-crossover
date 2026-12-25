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
- Each enemy can be hit once per Jump Slash activation.
- Landing, wall attachment, or vine attachment clears the active state and hit ledger.
- The action no longer applies the ordinary sword hitbox immediately at activation.

## Known limits

The current web runtime does not expose the original MovieClip frame labels as a frame-by-frame gameplay animation contract. This change preserves the active/contact lifecycle but does not claim exact `jumpSlashStart`/end frame timing, dedicated SFX parity, or full attackable-tile hit-tester parity. Those require source sprite-frame and collision-event integration rather than invented timing constants.

## Verification

Regression coverage asserts ammo debit, persistent airborne state, no immediate sword pulse, and cleanup on landing. CI must pass Vitest, TypeScript, production build and Playwright before this change is considered verified.
