# Super Arm lifecycle and Classic Mode contract audit — 2026-12-17

## Scope

This checkpoint continues the Super Arm work after commit `994a915`. It records the source-backed Classic Mode contract and adds regression coverage for off-screen projectile cleanup. It does not claim complete Classic Mode parity.

## Original ActionScript contract verified

Sources inspected (read-only):

- `src/com/smbc/characters/base/MegaManBase.as`
- `src/com/smbc/characters/MegaMan.as`
- `src/com/smbc/characters/Bass.as`
- `src/com/smbc/projectiles/MegaManProjectile.as`

Verified behavior in `MegaManBase.as`:

- `secondaryWeapon` returns `classicWeapon` only when `GameSettings.classicMode` is true and that upgrade is active; otherwise it returns `null`.
- `attackButtonsAreSwapped` is always false when there is no secondary weapon or when the secondary weapon is Charge Kick.
- The swap state is persisted through the source sub-weapon setting. Changing it resets an active weapon charge and stops rapid-fire timing.
- This means the secondary weapon is a derived Classic Mode action, not an arbitrary second weapon slot.

Verified character-specific Select behavior:

- Mega Man starts the swap timer on Select press. When the timer expires, it toggles attack-button assignment only if a valid secondary weapon exists and it is not Charge Kick. Releasing Select while the timer is still running cancels that timer and attempts Rush Coil.
- Bass toggles attack-button assignment immediately on Select press, provided its derived secondary weapon exists and is not Charge Kick.
- These paths are different and must not be collapsed into one generic Select handler.

The original character settings choose the classic weapon preference. The source-level preference must be carried through the port's settings snapshot before the secondary action can be selected reliably. The current port's weapon selector cycles its supported primary weapon list; that list must remain distinct from the derived secondary weapon.

## Port status and remaining work

- Current port has `settingsSnapshot.powerupMode` as its Classic/Modern mode representation.
- Current port's `HeroEntity.subWeapon` and `megaManPrimaryEnergyWeapon` represent the selected primary weapon.
- Current Super Arm pickup currently requires the primary energy weapon to be Super Arm and the primary attack input to be held.
- Classic Mode's derived secondary weapon, swapped attack mapping, Mega Man Select hold/release behavior, Bass immediate toggle, and Charge Kick conflict handling are not yet implemented.
- Super Arm pickup must be wired to the effective attack action after primary/secondary mapping is implemented, not merely to a hard-coded physical button.
- The source default preferences (Mega Man: Metal Blade; Bass: Water Shield) must be read from the source settings contract and represented in the port's settings model; do not hard-code a guessed fallback when the relevant setting is absent.

## Super Arm projectile lifecycle

The current `updateProjectiles` implementation deliberately excludes `super_arm_brick` and `super_arm_debris` from generic max-age removal. Both are instead removed when their AABBs leave the viewport. This matches the implemented projectile lifecycle and avoids prematurely expiring debris based on a generic age value.

Regression cases were added to `src/__tests__/superarmimpact.test.ts` for both projectile kinds leaving the viewport with a very large `maxAge`. They still require a successful Vitest run before being considered verified.

## Verification on 2026-12-17

- `npm run lint`: passed.
- `npm run build`: passed; existing large-chunk warning remains (613.17 kB minified JS).
- `git diff --check`: passed.
- Playwright E2E (`npm run test:e2e -- --grep-invert audio`): 4/4 passed (settings persistence, application boot, Mario launch, Mega Man weapon selection/attack input).
- Local Vitest: blocked in the connected Windows/Node 26.14.0 environment. The runner fails during suite registration with `TypeError: Cannot read properties of undefined (reading 'config')` at the first `describe(...)`, including an unchanged pre-existing test (`superArm.test.ts`). The failure occurs before any test body executes. This is an environment-specific local-runner issue, not a failing assertion.
- GitHub Actions CI for exact commit `fc3cf499a3de617b51bf60442f4692ec9d99d89f`: passed (run `49956975104`), including the full test suite, type-check, build and Playwright browser smoke tests. The added off-screen cases therefore passed in CI.
- No browser/manual comparison with the Flash original was performed in this checkpoint.
- No release, deploy, or release tag was created.
