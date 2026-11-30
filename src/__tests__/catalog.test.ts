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
