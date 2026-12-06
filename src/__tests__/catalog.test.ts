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
      musicType: undefined,
    });
    expect(resolveAreaTheme('1-2', 'a', 'underGround')).toEqual({
      themeNum: 1,
      setNum: 6,
      bgColor: '#000000',
      musicType: undefined,
    });
    expect(resolveAreaTheme('2-2', 'a', 'water')).toEqual({
      themeNum: 4,
      setNum: 1,
      bgColor: '#2038ec',
      musicType: undefined,
    });
    expect(resolveAreaTheme('3-1', 'a', 'normal')).toEqual({
      themeNum: 1,
      setNum: 4,
      bgColor: '#000000',
      musicType: 'MT_DARK_EPIC',
    });
    expect(resolveAreaTheme('4-1', 'a', 'normal')).toEqual({
      themeNum: 2,
      setNum: 1,
      bgColor: '#5c94fc',
      musicType: undefined,
    });
    expect(resolveAreaTheme('5-1', 'a', 'normal')).toEqual({
      themeNum: 1,
      setNum: 3,
      bgColor: '#5c94fc',
      musicType: undefined,
    });
    expect(resolveAreaTheme('8-1', 'a', 'water')).toEqual({
      themeNum: 5,
      setNum: 2,
      bgColor: '#000000',
      musicType: undefined,
    });

    // Pack-specific overrides (Lost Levels & Special) + non-default mapSkin (SNES)
    expect(resolveAreaTheme('9-4', 'a', 'water', 0, 'lostLevels')).toMatchObject({
      themeNum: 7,
      setNum: 2,
    });
    expect(resolveAreaTheme('6-2', 'c', 'underGround', 0, 'special')).toMatchObject({
      themeNum: 1,
      setNum: 7,
    });
    expect(resolveAreaTheme('2-1', 'a', 'normal', 1, 'smb')).toMatchObject({
      themeNum: 1,
      setNum: 3,
    });
    expect(resolveAreaTheme('8-4', 'a', 'castle', 1, 'smb')).toMatchObject({
      themeNum: 5,
      setNum: 3,
    });
  });
});
