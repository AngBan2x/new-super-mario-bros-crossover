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

## Port status observed on `gpt/web-port`

The renderer currently has explicit frame selection for charge shots, Magma Bazooka, Hard Knuckle, and Pharaoh shots/balloons. The following differences are directly visible in `drawProjectile`:

1. `metal_blade` selects only `metalBladeStart`; it does not advance across the extracted two-frame range.
2. `flame_blast` has no dedicated `MegaManProjectile` clip/label mapping, despite the original 15-frame flame range and separate bullet frame.
3. `screw_crusher` has no dedicated clip/label mapping, despite the original two-frame range.

For cases 2 and 3, the current renderer therefore reaches its generic projectile fallback rather than drawing the named original clip. This is a confirmed visual parity gap, not a statement about missing gameplay collision or damage behavior.

## Timing and behavior deliberately left unresolved

The SWF timeline establishes labels and frame spans, but the labels alone do not prove the runtime timer used by each weapon. Do not infer a 30 fps cadence for Metal Blade, Flame Blast, or Screw Crusher merely because other Mega Man projectile animations use `ANIM_FAST_TMR`. Before implementing animation cadence or contact transitions, inspect the corresponding original ActionScript behavior/timer and the weapon's projectile lifecycle. Keep the default SWF 24 fps distinct from explicit runtime timer overrides.

## Next implementation order

1. Recover the source timer and lifecycle for Metal Blade; animate its two-frame clip only after confirming whether the source advances it.
2. Restore Flame Blast's bullet-to-flame visual transition and 15-frame flame playback using the source timer and transition trigger.
3. Restore Screw Crusher's two-frame clip using its source timer.
4. Add focused tests for frame boundaries, facing, and projectile removal/contact so rendering and combat remain independently verifiable.

No original media payloads are included in this document.
