# Mega Man / Bass Classic Mode controls — 2026-12-17

## Original source contract

Read-only ActionScript references:

- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/characters/MegaMan.as`
- `src/com/smbc/characters/Bass.as`
- `src/com/smbc/data/GameSettings.as`
- `src/com/smbc/data/PickupInfo.as`

Confirmed behavior:

- The secondary weapon exists only in Classic Mode and only while the configured `classicWeapon` upgrade is active.
- Primary and secondary attack actions use the physical Attack and Special buttons. `attackButtonsAreSwapped` reverses those assignments.
- Button swapping is unavailable when the configured secondary weapon is Charge Kick.
- Bass toggles the swap immediately on Select press when a swappable secondary weapon exists.
- Mega Man starts a 350ms Select timer. If it expires, the swap toggles when allowed. Releasing Select before expiry requests Rush Coil.
- In Classic Mode, Special activates the configured secondary weapon. When that secondary is Charge Kick, Special toggles its active state instead.
- A Super Arm brick can be thrown by either effective attack action; pickup uses whichever physical button currently maps to Super Arm.

## Port implementation in commit `58628cf`

- Added per-hero state for the persisted swap choice, Mega Man's transient Select timer/latch, and the secondary Charge Kick toggle.
- Preserved swap and Charge Kick state when rebuilding the same character between areas; transient Select timing is reset on rebuild.
- Routed primary and secondary fire through the effective Attack/Special mapping in Classic Mode. Modern Mode retains its existing Special-to-cycle-primary behavior.
- Refactored the projectile firing path to accept an explicit Mega Man/Bass weapon, so secondary firing spends the correct weapon energy and creates the corresponding projectile without changing the selected primary slot.
- Implemented Bass's immediate Select toggle and Mega Man's 350ms hold / quick-release Rush Coil behavior.
- Added the secondary Charge Kick toggle and enabled its existing slide-energy activation path.
- Added Charge Kick contact damage against Brick/ItemBlock ground targets. The source uses `DamageValue.MEGA_MAN_CHARGE_KICK = 350` through `Character.landAttack()` / `IAttackable.hitByAttack()`; the port routes the same source-unit damage through the shared brick handler, preserving Brick break, ItemBlock bounce, Attack Strength scaling, and contact re-hit gating.
- Updated Super Arm pickup and throw handling to accept either effective attack button, including secondary Super Arm and swapped mappings.
- Added deterministic tests for button mapping, secondary projectile/energy, Bass and Mega Man Select behavior, Rush Coil quick release, Charge Kick swap exclusion/toggle/slide cost, hero-rebuild persistence, and Super Arm secondary pickup/throw.

## Verification

On the exact code tree at commit `e341945`:

- Vitest: 781/781 tests passed across 31 files.
- TypeScript type-check (`bun run lint`): passed.
- Production build (`bun run build`): passed.
- Playwright E2E (`bun run test:e2e -- --grep-invert audio`): 5/5 passed, including Mega Man/Bass Classic Weapon preference cycling and persistence across reloads, Attack Strength persistence, application boot, Mario launch, and Mega Man primary weapon selection/attack input.
- `git diff --check`: passed.
- Existing Vite warning remains: the main minified JavaScript chunk is approximately 616 kB.
- GitHub Actions CI passed for code commit `e341945` (run [50061770578](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/50061770578)) and documentation commit `4a826cc` (run [50061870684](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/50061870684)). Both runs completed with `conclusion=success`.

## Remaining limitations

- General Options now exposes independent Mega Man and Bass Classic Weapon selectors and persists changes. The cycle follows the original enum order while skipping unsupported Magma Bazooka; an older saved `magma_bazooka` value is displayed explicitly as `Magma Bazooka (not ported)` until the user chooses a supported option.
- Magma Bazooka remains unavailable because its firing/charge behavior is not ported.
- Charge Kick's Brick/ItemBlock ground-target damage and contact cooldown are now implemented; full original slide movement speed/duration, attack hitbox geometry, and remaining enemy/ground contact edge cases still need manual source comparison.
- No original Flash-versus-port manual comparison was performed in this checkpoint. Automated tests do not constitute manual acceptance.
- No release, tag, or deployment was created.
