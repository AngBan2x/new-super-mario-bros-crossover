import { describe, expect, it } from 'vitest';
import {
  getBowserAxeLoopFrame,
  getLinkEnemyExplosionFlashPaletteColumn,
} from '../engine/renderer';

describe('source palette animation timing', () => {
  it('advances Link enemy explosion through FLASH_GENERAL rows on the 30ms timer', () => {
    const paletteColumns = [2, 3, 4];

    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0)).toBeNull();
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.029)).toBeNull();
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.03)).toBe(3);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.06)).toBe(4);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.09)).toBe(2);
  });

  it('holds BowserAxe on its start frame for the palette-defined extra ticks', () => {
    expect(getBowserAxeLoopFrame(0, 1, 4, 2)).toBe(0);
    expect(getBowserAxeLoopFrame(0.13, 1, 4, 2)).toBe(0);
    expect(getBowserAxeLoopFrame(0.26, 1, 4, 2)).toBe(0);
    expect(getBowserAxeLoopFrame(0.39, 1, 4, 2)).toBe(1);
    expect(getBowserAxeLoopFrame(0.52, 1, 4, 2)).toBe(2);
    expect(getBowserAxeLoopFrame(0.65, 1, 4, 2)).toBe(3);
    expect(getBowserAxeLoopFrame(0.78, 1, 4, 2)).toBe(0);
  });

  it('does not add a palette delay when the source palette has no delay frames', () => {
    expect(getBowserAxeLoopFrame(0.39, 5, 8, 0)).toBe(7);
  });
});
