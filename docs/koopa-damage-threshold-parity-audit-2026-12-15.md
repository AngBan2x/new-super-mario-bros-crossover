# Koopa Damage-Threshold Parity Audit — 2026-12-15

## Original source contract

Source: `src/com/smbc/enemies/KoopaGreen.as`; `KoopaRed.as` inherits this implementation.

- Walking Koopa health is `HealthValue.KOOPA_WALKING = 600`; flying Koopa health is `HealthValue.KOOPA_FLYING = 900`.
- The shell threshold is 200 source health units.
- `takeDamage` first delegates to `Enemy.takeDamage`, then evaluates transitions only when the Koopa is not dying and is not frozen.
- Threshold order is significant:
  1. If health is at or below 200 while in `ST_FLY` or `ST_WALK`, call `enterShell()`.
  2. Otherwise, if health is at or below 600 while in `ST_FLY`, call `startWalk(scaleX)` and clear the red variant flag.
- Thus a flying Koopa reduced directly to 200 or less enters its shell without first taking the walking transition. At 201–600 it transitions from flying to walking and retains its remaining health. A walking Koopa enters its shell at 200 or less.
- Red Koopa inherits the same health and transitions; its red behavior is a variant, not a separate damage-threshold implementation.
- `enterShell()` clears flying gravity override, enters shell state, disables stomping and character contact, starts the three shell timers, and preserves horizontal velocity only for the bounce path. The timer stages are 3,800 ms, 900 ms and 250 ms.

## Current port gap

The port currently initializes ordinary Koopa enemies on the simplified 1-HP scale and does not apply damage-driven health thresholds in `damageEnemy`. Existing stomp-to-shell behavior and the 4.95-second recovery timer are separate mechanics; they do not implement the source damage thresholds.

The source-backed normalized health candidates are:

| Source state | Source HP | Candidate port HP |
| --- | ---: | ---: |
| Walking Koopa | 600 | 6 |
| Flying Koopa | 900 | 9 |
| Shell transition threshold | 200 | 2 |

These are not safe to implement as isolated Koopa constants while most attack damage values still use a different approximate scale. The source applies integer damage after `DamageValue.dmgMult`; the port must migrate enemy HP, max HP, projectile/melee damage, attack-strength multipliers and damage exceptions as one coordinated contract.

## Required implementation sequence

1. Define source-unit-to-port-unit conversion and preserve the original integer truncation point.
2. Migrate the enemy health matrix, including flying/walking Koopa initial health and state-dependent max-health semantics.
3. Migrate attack damage by attack identity, including Mario fireball and weapon-specific values.
4. Add a single damage-resolution path that applies damage first, then evaluates enemy-specific transitions in source order.
5. Implement Koopa threshold transitions with freeze/death guards and preserve current health when flying transitions to walking.
6. Verify direct flying-to-shell transition at 200 or below, flying-to-walking at 201–600, walking-to-shell at 200 or below, and no transition while frozen.
7. Verify shell timer stages, collision flags, direction, animation and score windows independently of the damage thresholds.

## Acceptance boundary

Do not claim Koopa damage-threshold parity until the coordinated health/damage migration and all threshold regression tests pass. The existing 4.95-second shell timer fix covers only total recovery duration; it does not cover the three timer phases or score/animation windows.
