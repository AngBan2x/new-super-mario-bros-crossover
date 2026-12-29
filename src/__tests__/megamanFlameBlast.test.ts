import { describe, expect, it } from 'vitest';
import { resolveFlameBlastGroundContact, shouldFlameBlastExplodeOnGround, shouldFlameBlastHitBlock } from '../engine/combat';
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
