# Mega Man projectile rendering audit — 2026-12-28

## Source identity

This audit uses the original SWF embedded in `supermariobroscrossover.exe`, cross-checked against the offline archive. The source identity is recorded in [the projectile source timeline](./data/megaman-projectile-source-timeline-2026-12-28.json):

- SWF SHA-256: `978d4a9b07d5b08256efff194717239339b546007053da0b9b66e973ccd6045c`
- SWF version: 14
- Movie frame rate: 24 fps
- `MegaManProjectile`: character ID 137, 57 frames.

## Extracted frame labels

Frame numbers below are the original SWF's 1-based frame numbers.

| Weapon / effect | Start label (frame) | End label (frame) | Timeline span |
|---|---:|---:|---:|
| Mega Buster | `megaBusterStart` (1) | `megaBusterEnd` (2) | 2 |
| Bass Buster | `bassBuster` (3) | — | 1 |
| Weak charge | `weakChargeStart` (4) | `weakChargeEnd` (5) | 2 |
| Strong charge | `strongChargeStart` (6) | `strongChargeEnd` (9) | 4 |
| Magma Bazooka | `magmaBazookaStart` (10) | `magmaBazookaEnd` (12) | 3 |
| Charged Magma Bazooka | `magmaBazookaChargeStart` (13) | `magmaBazookaChargeEnd` (15) | 3 |
| Metal Blade | `metalBladeStart` (16) | `metalBladeEnd` (17) | 2 |
| Hard Knuckle appearance | `hardKnuckleAppearStart` (18) | `hardKnuckleAppearEnd` (22) | 5 |
| Hard Knuckle flight | `hardKnuckleStart` (23) | `hardKnuckleEnd` (24) | 2 |
| Flame Blast bullet | `flameBlastBullet` (25) | — | 1 |
| Flame Blast flame | `flameBlastFlameStart` (26) | `flameBlastFlameEnd` (40) | 15 |
| Water Shield | `waterShield` (41) | — | 1 |
| Water Shield explosion | `waterShieldExplosion` (42) | — | 1 |
| Pharaoh Balloon | `pharaohBalloonStart` (43) | `pharaohBalloonEnd` (50) | 8 |
| Pharaoh charge levels | `pharaohChargeLevel2` (47), `pharaohSmall` (51), `pharaohMedium` (52) | — | Static labels |
| Pharaoh large shot | `pharaohBigStart` (53) | `pharaohBigEnd` (54) | 2 |
| Screw Crusher | `screwCrusherStart` (55) | `screwCrusherEnd` (56) | 2 |
| Super Arm | `superArm` (57) | — | 1 |

## Port status verified on `gpt/web-port` — 2026-12-29

The earlier status below has been superseded by the implementation now present in `src/engine/renderer.ts`:

- `metal_blade` uses `getMegaManWeaponProjectileFrame()` to loop the original `metalBladeStart`–`metalBladeEnd` labels.
- `screw_crusher` uses the same helper for `screwCrusherStart`–`screwCrusherEnd`.
- `flame_blast` renders the original `flameBlastBullet` while traveling, then advances the `flameBlastFlameStart`–`flameBlastFlameEnd` burst after the source ground-contact transition.
- The helper uses the original `ANIM_MODERATE_TMR` cadence (75 ms) for Metal Blade and Screw Crusher, and the original `DEL_MIN_FAST` cadence (50 ms) for the Flame Blast burst.
- `src/__tests__/rendererSprites.test.ts` checks the two-frame Metal Blade/Screw Crusher loops, Flame Blast's 15-frame cadence, and fallback labels when extracted clip metadata is unavailable.

These checks establish source-label selection and cadence in the renderer helper. They do not establish pixel-perfect visual equivalence against the original Flash runtime; that remains a separate validation task.

## Timing and behavior evidence

The timer choices are not inferred from the SWF's default 24 fps. They are read from the original ActionScript:
- Metal Blade sets `mainAnimTmr = AnimationTimers.ANIM_MODERATE_TMR`.
- Screw Crusher sets the same moderate timer.
- Flame Blast sets `accurateAnimTmr = new GameLoopTimer(AnimationTimers.DEL_MIN_FAST)` and changes from its bullet label to the flame label range on the source ground-contact condition.

The original `checkFrame()` loops Metal Blade and Screw Crusher to their start labels after their end labels, and destroys Flame Blast after its flame end label.

No original media payloads are included in this document.
