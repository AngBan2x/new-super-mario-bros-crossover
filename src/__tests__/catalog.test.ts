import { describe, expect, it } from 'vitest';
import { CHAR_META, CHAR_ORDER, MAP_SKIN_SETS, resolveAreaTheme, resolveSourceSkinNum } from '../data/catalog';

describe('catalog & theme resolution', () => {
  it('registers all 10 playable SMBC heroes in order', () => {
    expect(CHAR_ORDER).toHaveLength(10);
    for (const id of CHAR_ORDER) {
      expect(CHAR_META[id]).toBeDefined();
      expect(CHAR_META[id].defaultSkins.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('maps curated Link menu skins to original AS3 BMD indices without changing saved menu values', () => {
    expect(CHAR_META.link.defaultSkins.map(skin => [skin.skinNum, skin.sourceSkinNum])).toEqual([
      [0, 0], [1, 15], [2, 2], [3, 1], [4, 7],
      [5, 17], [6, 9], [7, 8], [8, 3], [9, 11],
    ]);
    expect(resolveSourceSkinNum('link', 1)).toBe(15);
    expect(resolveSourceSkinNum('link', 4)).toBe(7);
    expect(resolveSourceSkinNum('link', 5)).toBe(17);
    expect(resolveSourceSkinNum('mario', 1)).toBe(1);
  });

  it('exposes all 17 AS3 map skin sets', () => {
    expect(MAP_SKIN_SETS).toHaveLength(17);
  });

  it('resolves AS3 Themes.determineTheme overrides and background colors', () => {
    expect(resolveAreaTheme('1-1', 'a', 'normal')).toEqual({
      themeNum: 1,
      setNum: 1,
      bgColor: '#5c94fc',
    });
    expect(resolveAreaTheme('1-2', 'a', 'underGround')).toEqual({
      themeNum: 3,
      setNum: 1,
      bgColor: '#000000',
    });
    expect(resolveAreaTheme('2-2', 'a', 'water')).toEqual({
      themeNum: 4,
      setNum: 1,
      bgColor: '#2038ec',
    });
    expect(resolveAreaTheme('3-1', 'a', 'normal')).toEqual({
      themeNum: 2,
      setNum: 1,
      bgColor: '#000000',
    });
    expect(resolveAreaTheme('2-1', 'a', 'normal')).toEqual({
      themeNum: 1,
      setNum: 3,
      bgColor: '#5c94fc',
    });
  });
});
