# Samus Screw Attack lifecycle audit — 2026-12-22

## Original AS3 contract

Source: `src/com/smbc/characters/Samus.as`, with shared attack handling in `Character.as` and damage constants in `DamageValue.as`.

- `jump()` stores `flipStartPos = ny - 60` only when left or right is held at takeoff; it resets `screwAttackedAlready` for the new jump.
- `checkState()` starts the flip only after the player rises above that threshold while moving upward. The flip ends after descending past the threshold, landing, pressing Up, or entering the shooting pose.
- `flipStart()` starts the Screw Attack only if the upgrade is owned. Its sound is played once per jump, and the replacement-color flash is started unless Star Power is active.
- `flipEnd()` ends the flip and calls `endScrewAttack()`, which restores the normal character colors unless Star Power owns the palette.
- `hitEnemy()` sends eligible contacts through `landAttack()` only while Screw Attack is active and Star Power is not active. Bowser is explicitly excluded. Shared `hitIsAllowed()` prevents duplicate hits in the same collision pass.
- `DamageValue.SAMUS_SCREW_ATTACK` is `int.MAX_VALUE / 4`; the port already maps `samus_screw_attack` to its `instantDefeat` damage policy.

## Current web implementation

- The pickup is wired and the combat path uses the source attack identity; the existing regression verifies a Goomba is defeated and Bowser remains unharmed.
- The current activation gate uses the generic `jumpSpinTimer` (0.6 seconds), initialized at takeoff. This is not equivalent to the source's 60px rise threshold and flip lifecycle.
- The web renderer does not yet reproduce Samus's dedicated Screw Attack replacement-color palette (source palette row 4). The existing timer therefore must not be treated as full visual or lifecycle parity.

## Required follow-up

Implement the flip lifecycle as explicit Samus jump state, including takeoff eligibility, threshold crossing, interruption by Up/shooting, landing/morph-ball/vine exits, once-per-jump sound, and restoration of the Screw Attack palette without overriding Star Power. Keep the existing instant-defeat policy and Bowser exclusion.

No gameplay change is made by this audit. The lifecycle and palette are intentionally not marked complete until their state transitions can be tested against the source contract.


## Follow-up implementation — 2026-12-23

The web port now implements the source 60px takeoff threshold, rising activation and descending/interruption exits; starts the row-4 `paletteScrewAttack` flash only when Screw Attack begins without Star Power; advances the four palette output columns at 30fps (Star Power retains visual precedence); and applies source `DamageValue.SAMUS_SCREW_ATTACK` damage to non-Bowser enemies. Tests cover the flip lifecycle, flash timing/start conditions, palette-column sequence, Goomba/Koopa defeat, Star Power and Bowser exclusion.

Audio recovery is no longer blocked: the supplied EXE contains the original Metroid NSF bank (DefineBinaryData ID 708), and the port now plays source track 17 / GME index 16 through the tertiary emulated-SFX slot when Samus crosses the source flip-start threshold. See [Samus Screw Attack Audio Source Recovery](./samus-screw-attack-audio-source-recovery-2026-12-27.md). Remaining visual issue: the original `flashCtr` is shared with other character flashes and is not reset by `startReplaceColor()`, so the first palette phase can differ if another flash immediately preceded the attack. Browser audio/visual acceptance remains pending.
