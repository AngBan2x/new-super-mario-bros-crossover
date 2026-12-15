# Simon and Ryu melee hitbox source audit — 2026-12-15

## Why the extracted aRect is not the right source for these characters

The SWF extractor records aRect child geometry, but both original character classes override the attack rectangle (ahRect) in code. Porting the manifest aRect for Simon or Ryu would therefore reproduce the wrong contract.

## Simon whip

Read-only Simon.as establishes:

- checkAtkRect is enabled only when currentFrame is attackEnd or crouchAttackEnd; the earlier attackStart and attack-2 poses do not activate the attack rectangle.
- The active rectangle is selected from HIT_BOX_VEC[whipLevel - 1][standOrCrouch].
- Leather and chain whip use [15,-48,57,14] while standing and [15,-30,57,14] while crouching.
- Flame whip uses [15,-48,87,14] while standing and [15,-30,87,14] while crouching.
- If the player is in a non-normal state, hitDistOver is set to twice the rectangle width; otherwise it is zero.
- attackObjPiercing selects damage 200 (short whip), 275 (morning star) or 400 (flame whip), then applies the shared attack pipeline and Simon-specific hit effects.

The current renderer's Simon attack timer already selects attackStart, attack-2 and attackEnd / crouch equivalents. A faithful collision path must use the same frame selection and only enable the hitbox during the end frame.

## Ryu sword

Read-only Ryu.as establishes:

- checkAtkRect resets to false each state check and is enabled only while cState == ST_ATTACK and the current frame label belongs to ATTACK_FRAMES_DCT.
- The active frame list depends on the selected skin. Standard skins use the attack-2/attack-3, fallAttack-2/fallAttack-3, and crouchAttack-2/crouchAttack-3 frames. HaggleMan skins 3 and 4 additionally include the corresponding *Start frames.
- Without the sword-extension upgrade, the standing rectangle is [16,-50,48,13] and the crouching rectangle is [16,-38,48,15].
- With sword extension, the standing rectangle becomes [16,-50,75,32] and the crouching rectangle [16,-38,79,32]; hitDistOver becomes twice the selected rectangle width.
- attackObjPiercing uses damage 400 for sword attacks and 800 for jump slash.
- Jump slash is a separate state: Ryu routes enemy contact through landAttack() when jump slash is active and star power is not, and also calls landAttack() for attackable ground objects.

The current renderer already selects the relevant attack labels from attackTimer, crouch and airborne state, but the port does not yet have Ryu's source hitbox gating or jump-slash collision path.

## Shared attack de-duplication

Character.hitIsAllowed() uses current-frame and previous-frame hit dictionaries. An object contacted in the immediately preceding update is not attacked again while overlap remains continuous; leaving contact clears the previous-frame entry and permits a later re-entry. This is the same class of rule now implemented for Ryu's windmill shuriken, but it is not yet shared by Simon/Ryu melee.

## Damage-scale reconciliation required before implementation

The original values are not directly interchangeable with the port's current normalized enemy HP values:

- DamageValue.dmgMult is set from GameSettings.attackStrength.strength; Normal is 1, Weak 0.75, Very Weak 0.66, Strong 1.75 and Very Strong 3.
- Original Goomba health is 250; walking Koopa health is 600; normal Bowser health is 2400.
- Original Link sword damage values are 200 / 275 / 400; Simon whip values are 200 / 275 / 400; Ryu sword / jump-slash values are 400 / 800.
- The port currently represents common enemies with much smaller HP values (for example, Goomba is 1) and uses hand-scaled integer damage in its existing Link path.

Therefore, do not copy the original damage constants as raw port damage or invent character-specific integer damage. First reconcile a shared source-to-port health/damage scale across representative enemies and weapons, including attack-strength settings. This also needs to review the existing Link sword damage, not just add Simon/Ryu.

## Current port status and next implementation constraints

- Link's source ARect integration and Ryu Windmill Shuriken's 250 ms secondary-hitbox cooldown are implemented in separate audited slices.
- Simon and Ryu melee attacks still do not use their source-defined ahRect geometry in the port.
- The next implementation should introduce shared previous-frame contact de-duplication, then add Simon's code-defined whip rectangles and Ryu's skin/frame/upgrade-selected sword rectangles. It must preserve Simon's end-frame-only window and Ryu's distinct jump-slash state.
- Reconcile damage normalization before claiming combat parity.
- GitHub Actions [run 49615832529](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49615832529) passed on exact HEAD `06e04868704c4514cb64673b0beee41d23a43beb`: 610 unit tests passed / 5 original-asset tests skipped; hosted Playwright smoke tests 3 passed / 4 original-media tests skipped.
- No original-versus-port manual acceptance has been performed for these character melee paths.
