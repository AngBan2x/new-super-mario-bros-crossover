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
- Simon's whip and Ryu's sword / Jump Slash now use dedicated source-derived contact paths. Simon's follow-up implementation is recorded below; the Ryu path and its directional contact tests were added in later commits.
- Remaining work is manual source-versus-port acceptance, not the basic hitbox wiring.
- Reconcile damage normalization before claiming combat parity.
- GitHub Actions [run 49615832529](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/49615832529) passed on exact HEAD `06e04868704c4514cb64673b0beee41d23a43beb`: 610 unit tests passed / 5 original-asset tests skipped; hosted Playwright smoke tests 3 passed / 4 original-media tests skipped.
- No original-versus-port manual acceptance has been performed for these character melee paths.


## Follow-up implementation — Simon whip source-frame contact (2026-12-27)

A source comparison identified that the earlier Simon melee implementation applied damage immediately on the input frame using a generic 54/74 × 20 rectangle. That did not match `Simon.as`:

- `attackAnimTmr` advances the whip MovieClip every **115 ms**.
- `checkAtkRect` enables the rectangle only on `attackEnd` or `crouchAttackEnd`, after the startup frames.
- The source rectangles are 57 × 14 at local offset (15, -48) standing or (15, -30) crouching; Flame Whip extends the width to 87 while retaining the 14px height.
- `Character.hitIsAllowed()` suppresses consecutive-frame hits against the same target while overlap remains continuous.

The port now queues the attack and resolves contact on the third 115ms source frame, uses the standing/crouching and whip-level rectangles above, and keeps per-enemy/per-tile contact ledgers for the active frame. The attack/cooldown window is aligned to the three-frame 345ms sequence.

Commits:
- `7cbbf8625ae5da63e5ae4e6e2d91ed5e93ee372e` — adds Simon whip frame/contact state to `HeroEntity`.
- `070f0b14dc19e794cb8f2206ab3903c8b6396bf8` — delays Simon contact until the source attack-end frame and applies the source rectangle.
- `513735b6b79fbef66194a73ef6d234d5a7421a32` — adds left/right, startup-window, repeated-contact and crouching Flame Whip regression coverage.
- `c6cd6a1567f3e8a0f4423b31ed91f3ee37fd2cf1` — sets the test fixture to the source Flame Whip tier.
- `6b778096d52a8ffa1d732ebd3845af6c7bfb6e32` — cancels a pending whip contact when Simon takes damage.
- `de8563a4dc5c0add6c50400b2eec24dc0d14fb8d` — adds damage-interruption regression coverage.
- `3694d2728de3068f31fd5d927aa8218f9bf4840f` — updates the legacy Classic control assertion to the source-derived 345ms attack window.
- `c9577b241c18a2292b5741bf5882917b5d4d35f5` — aligns Simon's visible attack/whip subclip frame thresholds with the same 115ms cadence.
- `42af6b595a3ff52d6eeec4cfc0e53cd85da6beb3` — extracts a testable Simon whip frame resolver used by the renderer.
- `1835aef5054dd757c7c588607f39ee4c7fd7ec1c` — verifies standing/crouching frame labels and the three whip subclip stages.
- `1812bc8460947397660ea38f1dc0919c123873f2` — clears Simon's visible attack pose when damage interrupts the whip.
- `04210f4d8794b435b72da6c04e71ef7b634d8c1f` — asserts that damage clears both the pending contact clock and attack pose.

Verification: GitHub Actions run [52134049051](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/52134049051) executed the then-current test suite: 1,120 passed, 5 skipped and one legacy assertion failed because it still expected the old 250ms timer. The new `physicsCollision.test.ts` suite passed all 512 tests in that run. The failing assertion was updated in commit `3694d2728de3068f31fd5d927aa8218f9bf4840f`. The damage-interruption test, renderer frame resolver and its tests were committed afterward and have not yet been executed by CI. No type-check/build/browser-smoke result is available for the latest commits. Visual animation alignment and original-versus-port browser acceptance remain pending.
