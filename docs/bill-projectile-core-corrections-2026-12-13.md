# Bill Projectile Core Corrections — 2026-12-13

## Scope

This change applies the first source-backed corrections from the Bill weapon audit. It does not claim complete Bill weapon parity.

## Implemented

- `BillBullet.as:64-69,195-202`: projectile base speeds now use the executable original expressions: normal 288, machine gun 315, spread 333, laser 333, flare 211.5 px/s. Each Rapid level adds 10% of the base speed (two levels = 20%).
- `Bill.as:104-107,626-707,834-855`: normal shots are capped at four active player projectiles, machine-gun shots at six, and spread volleys at ten. Spread creates only the number of shots that fit under its cap.
- `Bill.as:626-635,817-855,917-920`: machine gun fires its initial shot, then six 110 ms timer shots before the next timer tick starts the 50 ms counter-reset delay. The port models that seven-shot sequence and preserves the 110 ms cadence clock across the 50 ms pause; releasing attack resets a partial burst unless the reset delay is already running.
- `Bill.as:701-707`: the source flare limit is six entries, counting each visible flare plus its invisible center. Until the port models center entities, the visible flare limit is three.
- `BillBullet.createLaser()`: firing laser removes existing player projectiles before creating the laser volley. The port preserves enemy-owned projectiles while clearing player-owned ones.
- `BillBullet.as:195-202`: Rapid no longer reduces Bill's attack cooldown; the inspected source applies Rapid to projectile speed, not the machine-gun timer.
- `BillBullet.as:24-63,82-130,343-550` and `Bill.as:1192-1199`: all Bill projectile origins now use the source `OFS_ARR` values for default and Game Boy skins (`skinNum` 2, 5, 12, 13), covering standing, crouching, all eight aim directions, jump and fall poses. `Bill.as:371,444-453,582` establishes the `jumped` state as distinct from the upward-only `jumpRise`; the port now retains `billJumped` until landing so airborne muzzle origins and straight-down shots distinguish a jump from a fall.
- `DamageValue.as:12-16`, `AttackStrength.as:9-13`, `GameSettings.as:131`, and `Enemy.as:565-568`: at the original default `AttackStrength.Normal = 1`, Bill damage values normalize to normal shot 1, laser 1, Flare 2, machine gun 1.25, and Spread 1.25. The port now uses those base values; laser was reduced from 2 to 1 and machine-gun/Spread raised from 1 to 1.25. Other attack-strength settings (0.66, 0.75, 1.75, 3) are not yet represented by a port setting.
- `Projectile.as:34-52,156-180`, `BillBullet.as:46,165,331-342,552-556`, and `Brick.as:172-190`: Bill projectiles use off-screen destruction rather than the port's generic age expiry. A confirmed enemy or block hit enters `FL_END`, stops movement and hit testing, resets scale, and starts the source 50 ms destroy timer. The port now applies Bill-specific viewport bounds, block-hit handling, and a 50 ms frozen cleanup timer. The original `FL_END` visual frame is not yet reproduced; the current projectile sprite remains static during that short cleanup window.

## Regression coverage

Focused Vitest selection in Windows PowerShell:
- `bun run test -- src/__tests__/physicsCollision.test.ts -t 'machine-gun|Bill projectile|limits normal|spread shots|flare pairs|laser volley'`
- Focused Bill weapon regressions after Spread changes: 16 passed, 227 skipped in `physicsCollision.test.ts`.
- Focused flare/Spread regressions: 4 passed, 240 skipped in `physicsCollision.test.ts`.
- Full suite after muzzle, lifecycle, and damage-value changes: `bun run test -- --reporter=dot` — 539 passed across 16 files. Regressions cover enemy/block hit cleanup, age-independent off-screen removal, and the five base Bill damage values.

## Remaining source-backed differences

- Machine-gun burst timing has deterministic regression coverage, but release/re-press timing and cadence under real browser frame scheduling still require original-vs-port manual comparison.
- Laser now creates four segments. The leading segment is active immediately; the three trailing segments use 26 px per active axis for horizontal/vertical aim or 18 px per axis for diagonal aim, remain hidden/non-colliding until reaching the original 6 px activation threshold, and then render and collide independently. Source: `BillBullet.as:75-79,230-263,307-330`. Manual visual comparison and exact original hitbox/lifecycle comparison remain pending.
- Spread now follows the source volley offsets `[0, 1, -1, -2, 2]`, including 60 px cardinal and 50 px diagonal velocity adjustments, per-shot 6 px muzzle shifts, and Flash scale growth of 0.018 per update capped at 1.6. Rendering and projectile collision bounds use the growing scale. Its per-shot muzzle shifts now use the same source `OFS_ARR` registration helper as the other Bill weapons.
- Flare now stores its invisible center position and advances that center linearly while the visible flare orbits at radius 32 px. The source adds `22 * dt` directly to the angle passed to `Math.sin/cos`, so the implemented angular velocity is 22 radians/second (not degrees/second); facing left starts at `-PI/2` and reverses rotation direction. This models the invisible center as metadata on the visible projectile rather than a second entity. Its muzzle now uses the same source-backed posture/skin-specific `OFS_ARR` registration as other Bill weapons. `SoundNames.as:108` defines `SFX_BILL_FLARE` as `BillFlareSnd`, and `BillBullet.as:224` requests it. The supplied 2.1.11 and offline 3.1.21 SWFs export only `BillMachineGunSnd` and `BillNormalShotSnd`; the older 1.2.03 SWF additionally exports `BillSpreadSnd` and `BillShotHitSnd`, but none of the supplied SWFs exports `BillFlareSnd`. The Flare-specific sample is therefore still unavailable; do not substitute the Spread sound.
- Bill projectile `maxAge` expiry has been removed in favor of source-style off-screen bounds; other characters retain their existing lifetime rules. The source `FL_END` visual clip is still not reproduced, and original-vs-port comparison of the exact stage boundary coordinates remains pending.
- Non-default `AttackStrength` tiers are not yet implemented. Projectile hitboxes and original-vs-port audiovisual comparison remain unverified.

## Acceptance status

Validation after the OFS_ARR, projectile-lifecycle, and damage-value updates: `bun run test -- --reporter=dot` (539 passed across 16 files), `bun run lint` (`tsc --noEmit`, pass), `bun run build` (pass; known >500 kB chunk warning), `bun run test:e2e` (1 application-startup smoke test passed), and `git diff --check` (pass). Regression coverage includes both left/right diagonals, standing, crouching, jump/fall muzzle states, all four Game Boy skin indices, Bill's 50 ms post-hit cleanup for enemy and block impacts, off-screen removal without generic age expiry, and all five Bill weapon damage values at default attack strength. Manual original-vs-port comparison remains pending; do not describe Bill's weapons as parity-complete.
