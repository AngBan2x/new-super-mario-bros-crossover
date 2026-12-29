import { describe, expect, it } from 'vitest';
import { shouldFlameBlastExplodeOnGround } from '../engine/combat';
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
