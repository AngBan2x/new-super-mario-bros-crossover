import { describe, expect, it, vi } from 'vitest';
import { assets } from '../engine/assets';

describe('Samus Screw Attack palette mapping', () => {
  it('maps Character.defColors to palette-sheet item 4 output columns', () => {
    const registry = assets as any;
    const originalManifest = registry.assetsManifest;
    const palettePixels = vi.spyOn(registry, 'getPalettePixels').mockReturnValue({
      width: 120,
      height: 100,
    });
    const readArgb = vi.spyOn(registry, 'readArgb').mockReturnValue(1);

    registry.assetsManifest = { bmd: { samus_palette: 'test-palette' } };
    try {
      registry.buildCharColorMap('samus', 0, 2, 4, 1, 1);
      expect(readArgb.mock.calls.map(([, x, y]: [unknown, number, number]) => [x, y])).toEqual([
        [26, 1],
        [50, 4],
      ]);
    } finally {
      registry.assetsManifest = originalManifest;
      palettePixels.mockRestore();
      readArgb.mockRestore();
    }
  });
});
