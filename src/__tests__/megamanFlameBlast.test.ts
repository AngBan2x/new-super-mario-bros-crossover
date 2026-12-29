# Mega Man weapon projectile animation parity — 2026-12-28

## Verified original ActionScript

The repository's original ActionScript sources provide the missing runtime timers and lifecycle; the frame labels alone were insufficient.

Sources inspected:

- `src/com/smbc/projectiles/MegaManProjectile.as`
- `src/com/smbc/data/AnimationTimers.as`
- `src/com/smbc/main/LevObj.as`

### Metal Blade

- `determineShotType()` calls `gotoAndStop(FL_METAL_BLADE_START)`.
- It sets `mainAnimTmr = AnimationTimers.ANIM_MODERATE_TMR`.
- `AnimationTimers.DEL_MODERATE = 75` ms.
- `checkFrame()` loops to `metalBladeStart` when the frame passes `metalBladeEnd`.
- Original animation therefore alternates the two inclusive labeled frames at 75 ms per frame (about 13.33 fps), not 24 or 30 fps.
- It has `PR_PASSTHROUGH_DEFEAT`; its non-piercing contact handler reverses horizontal velocity and applies the source upward deflection rather than treating the animation as a one-hit visual.

### Screw Crusher

- `determineShotType()` starts at `screwCrusherStart` and sets `mainAnimTmr = AnimationTimers.ANIM_MODERATE_TMR`.
- `DEL_MODERATE` is 75 ms.
- `checkFrame()` loops to `screwCrusherStart` after `screwCrusherEnd`.
- Its animation also alternates the two inclusive labeled frames at 75 ms per frame.
- The source applies gravity 1500, uses the dedicated Screw Crusher trajectory setup, and its non-piercing contact handler reverses horizontal velocity and applies `VY_DEFLECT = 350`. These movement/contact constants remain separately tracked from this rendering correction.

### Flame Blast

- Initial state: `flameBlastBullet`, `stopAnim = true`, gravity 1300, horizontal speed 450.
- `accurateAnimTmr = new GameLoopTimer(AnimationTimers.DEL_MIN_FAST)`; `DEL_MIN_FAST = 50` ms.
- `LevObj.initiate()` assigns a `CustomTimer` accurate animation timer as `mainAnimTmr` and routes its ticks through `animate()` and `checkFrame()`.
- On a valid ground contact (`!(ground is Brick) || Brick(ground).item`), `flameBlastExplode()` clears the hit de-duplication dictionaries, stops movement, starts `flameBlastFlameStart`, disables further non-brick/platform ground contacts, and changes damage to `MEGA_MAN_FLAME_BLAST_FLAME`.
- `checkFrame()` destroys the projectile immediately after `flameBlastFlameEnd`.
- The burst spans 15 inclusive frames and uses the continuing 50 ms accurate timer: 750 ms total. It is not a looping animation.
- A non-item Brick contact does not enter `flameBlastExplode()`; an item-bearing Brick does. The runtime checks `TileData.item` for both `brick` and `qblock`, and focused tests cover ordinary ground, ordinary/used blocks, and item-bearing blocks.

## Port changes

Commit `4809c71`:

- Metal Blade now loops its two original labeled frames at 75 ms.
- Screw Crusher now loops its two original labeled frames at 75 ms.
- Flame Blast retains its bullet frame until a qualifying terrain impact, then plays the 15-frame burst at 50 ms and is removed at the source duration.
- Flame Blast's source burst state and elapsed time are explicit projectile fields, keeping rendering independent of generic projectile age.
- Added focused frame-cadence and missing-manifest fallback tests.

## Scope limits

This patch corrects the extracted clip selection and animation cadence. It does not claim complete 1:1 contact parity for the entire weapons: the port's existing projectile speeds, collision registration, surface anchoring, enemy-hit de-duplication, and contact response still require separate source-to-port audits. In particular, the exact Flash behavior for item-block contact and the visual orientation/registration of the Flame Blast burst need runtime comparison.

No proprietary media payloads were added.

describe('Mega Man Flame Blast surface registration', () => {
  const base = { currentX: 100, currentY: 100, previousX: 100, previousY: 100, width: 20, height: 20, tileLeft: 100, tileTop: 100, tileSize: 32 };
  it('anchors to the floor without rotation', () => expect(resolveFlameBlastGroundContact({ ...base, previousY: 80, currentY: 95 })).toEqual({ x: 100, y: 100, rotationDeg: 0, side: 'bottom' }));
  it('anchors to the ceiling and rotates 180 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousY: 152, currentY: 140 })).toEqual({ x: 100, y: 132, rotationDeg: 180, side: 'top' }));
  it('anchors to the left surface and rotates 90 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousX: 152, currentX: 140 })).toEqual({ x: 132, y: 100, rotationDeg: 90, side: 'left' }));
  it('anchors to the right surface and rotates 270 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousX: 80, currentX: 95 })).toEqual({ x: 100, y: 100, rotationDeg: 270, side: 'right' }));
});
