# Secondary Hitbox (`hRect2`) Audit ? 2026-12-13

## Conclusion

`hRect2` is **not** a second generic projectile hurtbox. It is a source-authored secondary collision rectangle consulted by `HitTester.multipleHRectHitTest()` after the ordinary animated-object test. Its behavior depends on the interacting object and the enemy's current animation frame/state. Do not union it with the primary enemy AABB or automatically apply it to Bill projectiles.

## Source evidence (read-only AS3)

- `src/com/smbc/data/HitTester.as:64-68`: invokes the secondary-rectangle path only when an AnimatedObject has `hRect2`, and not for Ground.
- `HitTester.as:78-116`: when the other object is a Character with `checkAtkRect`, compares the character's attack rectangle (`ahTop/ahBot/ahLft/ahRht`) to `hRect2` and calls `landAttack()` for `IAttackable`. Otherwise it checks overlap with the other object's primary hit rectangle and invokes neutral contact handling. KoopaGreen has an explicit early return after the Character attack-rectangle branch.
- `HitTester.as:193-220`: `checkLastHitPoints()` can resolve the previous-frame bounds of `hRect2`, so this path participates in swept/previous-position collision handling, not just static overlap.
- `src/com/smbc/main/AnimatedObject.as:163-168, 326-333`: discovers `SecondaryHRect` separately and updates its hit points each frame using object position and horizontal scale.
- `src/com/smbc/data/HitRectangle.as:17-24`: distinguishes secondary rectangles from primary and attack rectangles.
- `src/com/smbc/enemies/KoopaGreen.as:264-279, 398-430`: entering shell removes `HT_CHARACTER` unless already kicked; kicking the shell restores `HT_CHARACTER`. Shell behavior is controlled by state and hit-test registration, not by treating `hRect2` as a universal projectile target.
- `src/com/smbc/enemies/HammerBro.as:85-96, 160-169`: a flying Hammer Bro removes `HT_ENEMY` from its hit-testable categories and restores it after landing.

## Extracted SWF frame metadata

The extracted `public/assets/extracted/sprites-manifest.json` records these frame-specific secondary rectangles:

| Clip | Initial frames | Later frames |
|---|---|---|
| `KoopaGreen` | `[-4, -48, 18, 20]` | `[2, -27, 14, 19]` from frame 4 |
| `KoopaRed` | `[-4, -47, 18, 19]` | `[2, -27, 14, 19]` from frame 4 |
| `HammerBro` | `[4, -48, 16, 20]` | Same across its 5 extracted frames |

Koopa's secondary rectangle changes substantially when the animation reaches its later shell frames. The port's enemy model currently stores one generic width/height and a shell height; it does not retain the source frame's `hRect2` bounds or the original per-object hit-test category registration.

## Port implications

- Do not enlarge Bill projectile collision boxes using `hRect2`: source Bill projectiles use their primary `hRect` and the generic AnimatedObject collision route; `hRect2` is a separate post-check with conditional behavior.
- The port currently resolves Link sword and Simon whip contacts against the enemy's generic AABB in `src/engine/combat.ts`. Reproducing source `checkAtkRect`/`landAttack` semantics requires explicit character attack rectangles and frame/state-aware enemy secondary rectangles; adding only `hRect2` to every melee AABB would not be faithful.
- Koopa shell collision eligibility must follow its `HT_CHARACTER` registration/state, including the distinction between stationary shell and kicked shell. A rectangle-only change would miss that behavior.
- Hammer Bro's flying/landed hit-test category transition is another state rule; the secondary rectangle does not by itself prove that every weapon can hit it while flying.

## Decision

No gameplay code changed in this audit. The source establishes the meaning and conditional use of `hRect2`, but a safe implementation needs a broader source-backed model of attack rectangles and hit-test category registration. Avoiding a speculative hitbox change preserves the current known behavior until that model is implemented.

## Next investigation

Trace the exact `HT_ENEMY`/`HT_CHARACTER` category registration and `Character.checkAtkRect` producers for Link, Simon, Bill, and the other playable characters. Then design state/frame-aware attack collision data and tests. Separately finish the `PR_PIERCE_PAS` threshold audit for armored enemies.
