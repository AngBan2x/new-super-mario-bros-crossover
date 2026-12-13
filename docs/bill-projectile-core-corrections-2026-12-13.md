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

## Regression coverage

Focused Vitest selection in Windows PowerShell:
- `bun run test -- src/__tests__/physicsCollision.test.ts -t 'machine-gun|Bill projectile|limits normal|spread shots|flare pairs|laser volley'`
- Focused Bill weapon regressions after Spread changes: 16 passed, 227 skipped in `physicsCollision.test.ts`.
- Full suite after Spread changes: `bun run test -- --reporter=dot` — 519 passed across 16 files.

## Remaining source-backed differences

- Machine-gun burst timing has deterministic regression coverage, but release/re-press timing and cadence under real browser frame scheduling still require original-vs-port manual comparison.
- Laser now creates four segments. The leading segment is active immediately; the three trailing segments use 26 px per active axis for horizontal/vertical aim or 18 px per axis for diagonal aim, remain hidden/non-colliding until reaching the original 6 px activation threshold, and then render and collide independently. Source: `BillBullet.as:75-79,230-263,307-330`. Manual visual comparison and exact original hitbox/lifecycle comparison remain pending.
- Spread now follows the source volley offsets `[0, 1, -1, -2, 2]`, including 60 px cardinal and 50 px diagonal velocity adjustments, per-shot 6 px muzzle shifts, and Flash scale growth of 0.018 per update capped at 1.6. Rendering and projectile collision bounds use the growing scale. The airborne/crouch muzzle registration and per-skin offsets still need a dedicated reconciliation against Bill's `OFS_ARR` before claiming full muzzle parity.
- Flare still lacks the invisible moving center and 32 px / 22 degrees-per-second orbit behavior.
- General projectile `maxAge` values remain and have not been reconciled with original off-screen destruction and 50 ms post-hit cleanup.
- Hitboxes, damage multiplier conversion, all aim directions, and original-vs-port audiovisual comparison remain unverified.

## Acceptance status

Validation on the current working tree after the Spread change: `bun run test -- --reporter=dot` (519 passed across 16 files), `bun run lint` (pass), `bun run build` (pass; known >500 kB chunk warning), `bun run test:e2e` (1 smoke test passed), and `git diff --check` (pass). Manual original-vs-port comparison remains pending; do not describe Bill's weapons as parity-complete.
