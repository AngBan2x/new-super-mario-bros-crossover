import { describe, expect, it } from 'vitest';
import { getMetalBladeLaunch, getPharaohChargeLevel, resolveMetalBladeContact, getScrewCrusherLaunch, resolvePharaohBalloonEnemyContact, resolveScrewCrusherEnemyContact, resolveFlameBlastGroundContact, shouldFlameBlastExplodeOnGround, shouldFlameBlastHitBlock, shouldMegaManProjectileDeflect } from '../engine/combat';
import { TileData } from '../types';

function tile(kind: TileData['kind'], item?: string): TileData {
  return { kind, item, token: '', mods: {} as TileData['mods'] };
}

describe('Mega Man Flame Blast ground contact', () => {
  it('starts the burst on ordinary non-Brick ground', () => {
    expect(shouldFlameBlastExplodeOnGround(tile('ground'))).toBe(true);
    expect(shouldFlameBlastExplodeOnGround(tile('hard'))).toBe(true);
  });
  it('does not start the burst on an ordinary Brick or used-up block', () => {
    expect(shouldFlameBlastExplodeOnGround(tile('brick'))).toBe(false);
    expect(shouldFlameBlastExplodeOnGround(tile('qblock'))).toBe(false);
  });
  it('starts the burst on either Brick class when it still contains an item', () => {
    expect(shouldFlameBlastExplodeOnGround(tile('brick', 'mushroom'))).toBe(true);
    expect(shouldFlameBlastExplodeOnGround(tile('qblock', 'fireFlower'))).toBe(true);
  });
});

describe('Mega Man Flame Blast surface registration', () => {
  const base = { currentX: 100, currentY: 100, previousX: 100, previousY: 100, width: 20, height: 20, tileLeft: 100, tileTop: 100, tileSize: 32 };
  it('anchors to the floor without rotation', () => expect(resolveFlameBlastGroundContact({ ...base, previousY: 80, currentY: 95 })).toEqual({ x: 100, y: 100, rotationDeg: 0, side: 'bottom' }));
  it('anchors to the ceiling and rotates 180 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousY: 152, currentY: 140 })).toEqual({ x: 100, y: 132, rotationDeg: 180, side: 'top' }));
  it('anchors to the left surface and rotates 90 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousX: 152, currentX: 140 })).toEqual({ x: 132, y: 100, rotationDeg: 90, side: 'left' }));
  it('anchors to the right surface and rotates 270 degrees', () => expect(resolveFlameBlastGroundContact({ ...base, previousX: 80, currentX: 95 })).toEqual({ x: 100, y: 100, rotationDeg: 270, side: 'right' }));
});

describe('Mega Man Flame Blast block contact ledger', () => {
  it('does not re-hit a block while overlap persists', () => {
    expect(shouldFlameBlastHitBlock(['4:7'], '4:7')).toBe(false);
  });
  it('allows a new hit after the projectile has separated from the block', () => {
    expect(shouldFlameBlastHitBlock([], '4:7')).toBe(true);
  });
  it('allows contact with a different block while retaining the current overlap ledger', () => {
    expect(shouldFlameBlastHitBlock(['4:7'], '5:7')).toBe(true);
  });
});


describe('Mega Man Metal Blade source deflection', () => {
  it('uses the source horizontal reversal for nonzero vx', () => {
    expect(resolveMetalBladeContact(450, 200, 220)).toEqual({ vx: -450, vy: -350, stopHit: true });
    expect(resolveMetalBladeContact(-450, 220, 200)).toEqual({ vx: 450, vy: -350, stopHit: true });
  });

  it('chooses a horizontal direction when a vertical blade has zero vx', () => {
    expect(resolveMetalBladeContact(0, 200, 220)).toEqual({ vx: -450, vy: -350, stopHit: true });
    expect(resolveMetalBladeContact(0, 220, 200)).toEqual({ vx: 450, vy: -350, stopHit: true });
  });
});

describe('Mega Man Screw Crusher source trajectory and contact', () => {
  it('uses the original center-relative launch point and ballistic values', () => {
    expect(getScrewCrusherLaunch({ x: 200, y: 300, height: 64, facing: 1 })).toEqual({
      x: 248, y: 268, vx: 150, vy: -562.5, gravityScale: 1.25, damage: 1.75,
    });
    expect(getScrewCrusherLaunch({ x: 200, y: 300, height: 64, facing: -1 })).toEqual({
      x: 152, y: 268, vx: -150, vy: -562.5, gravityScale: 1.25, damage: 1.75,
    });
  });

  it('deflects only when the target rejects the default pierce property', () => {
    expect(shouldMegaManProjectileDeflect(undefined, true)).toBe(true);
    expect(shouldMegaManProjectileDeflect(0, false)).toBe(false);
    expect(shouldMegaManProjectileDeflect(8, false)).toBe(true);
    expect(shouldMegaManProjectileDeflect(8, false, 0, true)).toBe(false);
  });

  it('uses the source horizontal reversal and upward impulse on a deflection', () => {
    expect(resolveScrewCrusherEnemyContact(150)).toEqual({ vx: -150, vy: -350, stopHit: true });
    expect(resolveScrewCrusherEnemyContact(-150)).toEqual({ vx: 150, vy: -350, stopHit: true });
  });
});


describe('Mega Man Metal Blade source launch', () => {
  const player = { x: 200, y: 300, height: 64, facing: 1 as const };

  it('launches horizontally from the hero center at source speed and damage', () => {
    expect(getMetalBladeLaunch(player, { up: false, down: false, horizontal: false })).toEqual({
      x: 200, y: 268, vx: 450, vy: 0, damage: 1.5,
    });
  });

  it('launches vertically when only Up or Down is held', () => {
    expect(getMetalBladeLaunch(player, { up: true, down: false, horizontal: false })).toEqual({
      x: 200, y: 268, vx: 0, vy: -450, damage: 1.5,
    });
    expect(getMetalBladeLaunch(player, { up: false, down: true, horizontal: false })).toEqual({
      x: 200, y: 268, vx: 0, vy: 450, damage: 1.5,
    });
  });

  it('uses the source 0.75 diagonal multiplier and mirrors horizontal facing', () => {
    expect(getMetalBladeLaunch(player, { up: true, down: false, horizontal: true })).toEqual({
      x: 200, y: 268, vx: 337.5, vy: -337.5, damage: 1.5,
    });
    expect(getMetalBladeLaunch({ ...player, facing: -1 }, { up: false, down: false, horizontal: true })).toEqual({
      x: 200, y: 268, vx: -450, vy: 0, damage: 1.5,
    });
  });
});


describe('Mega Man Pharaoh Balloon source timing and deflection', () => {
  it('uses the 100 ms MovieClip cadence and source frame labels', () => {
    expect(getPharaohChargeLevel(0.499)).toBe(0);
    expect(getPharaohChargeLevel(0.5)).toBe(1);
    expect(getPharaohChargeLevel(0.699)).toBe(1);
    expect(getPharaohChargeLevel(0.7)).toBe(1);
    expect(getPharaohChargeLevel(0.799)).toBe(1);
    expect(getPharaohChargeLevel(0.8)).toBe(2);
  });

  it('stops future enemy contacts after deflecting the balloon away from its target', () => {
    expect(resolvePharaohBalloonEnemyContact(100, 140)).toEqual({
      vx: -450, vy: -350, stopHit: true,
    });
    expect(resolvePharaohBalloonEnemyContact(180, 140)).toEqual({
      vx: 450, vy: -350, stopHit: true,
    });
  });
});
