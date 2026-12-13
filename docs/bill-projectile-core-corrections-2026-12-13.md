# Bill Projectile Core Corrections — 2026-12-13

## Scope

This change applies the first source-backed corrections from the Bill weapon audit. It does not claim complete Bill weapon parity.

## Implemented

- `BillBullet.as:64-69,195-202`: projectile base speeds now use the executable original expressions: normal 288, machine gun 315, spread 333, laser 333, flare 211.5 px/s. Each Rapid level adds 10% of the base speed (two levels = 20%).
- `Bill.as:104-107,626-707,834-855`: normal shots are capped at four active player projectiles, machine-gun shots at six, and spread volleys at ten. Spread creates only the number of shots that fit under its cap.
- `Bill.as:701-707`: the source flare limit is six entries, counting each visible flare plus its invisible center. Until the port models center entities, the visible flare limit is three.
- `BillBullet.createLaser()`: firing laser removes existing player projectiles before creating the laser volley. The port preserves enemy-owned projectiles while clearing player-owned ones.
- `BillBullet.as:195-202`: Rapid no longer reduces Bill's attack cooldown; the inspected source applies Rapid to projectile speed, not the machine-gun timer.

## Regression coverage

Focused Vitest selection in Windows PowerShell:
- `bun run test -- src/__tests__/physicsCollision.test.ts -t 'Bill projectile|limits normal|spread shots|flare pairs|laser volley'`
- Result: 9 passed, 227 skipped in `physicsCollision.test.ts`.

## Remaining source-backed differences

- Machine-gun six-shot burst counter and 50 ms reset timer are not implemented yet.
- Laser still uses three immediately visible segments; the original uses four staged segments with 26 px / 18 px rotated spacing and per-segment activation.
- Spread still uses fixed angular offsets; original uses `setSpread` velocity offsets, 0.018 scale growth per update up to 1.6, and the source muzzle offset.
- Flare still lacks the invisible moving center and 32 px / 22 degrees-per-second orbit behavior.
- General projectile `maxAge` values remain and have not been reconciled with original off-screen destruction and 50 ms post-hit cleanup.
- Hitboxes, damage multiplier conversion, all aim directions, and original-vs-port audiovisual comparison remain unverified.

## Acceptance status

Automated focused regressions pass. Full unit, lint, build, and Playwright validation for this change must run before commit. Manual original-vs-port comparison remains pending; do not describe Bill's weapons as parity-complete.
