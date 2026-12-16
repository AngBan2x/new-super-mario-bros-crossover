import { describe, expect, it } from 'vitest';
import { CHAR_META, CHAR_ORDER, MAP_SKIN_SETS, resolveAreaTheme } from '../data/catalog';

describe('catalog & theme resolution', () => {
  it('registers all 10 playable SMBC heroes in order', () => {
    expect(CHAR_ORDER).toHaveLength(10);
    for (const id of CHAR_ORDER) {
      expect(CHAR_META[id]).toBeDefined();
      expect(CHAR_META[id].defaultSkins.length).toBeGreaterThanOrEqual(5);
    }
  });

  it('maps curated Link skins to their original AS3 skin indices', () => {
    const sourceSkins = CHAR_META.link.defaultSkins.map(skin => [skin.skinNum, skin.sourceSkinNum]);
    expect(sourceSkins).toEqual([
      [0, 0], [1, 15], [2, 2], [3, 1], [4, 7],
      [5, 17], [6, 9], [7, 8], [8, 3], [9, 11],
    ]);
    expect(CHAR_META.link.defaultSkins.filter(skin => [7, 15, 17].includes(skin.sourceSkinNum ?? -1)))
      .toHaveLength(3);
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
