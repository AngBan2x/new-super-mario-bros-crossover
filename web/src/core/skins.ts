/**
 * Skin choices (GameSettings, StatManager). Map skins (theme, map and, unless chosen apart, enemies and interface) and Mario's own
 * skins are numbered separately: map 7 is "invisible", Mario 7 is his SMB2 look.
 */

/** BmdInfo.MAIN_SKIN_ORDER. */
export const MAP_ORDER: readonly number[] = [0, 1, 12, 13, 3, 4, 10, 2, 11, 16, 14, 8, 6, 15, 9, 5, 7];
/** Mario.SKIN_ORDER. */
export const CHAR_ORDER: readonly number[] = [0, 1, 7, 8, 3, 9, 6, 2, 14, 15, 13, 11, 10, 12, 4, 5];
/** GraphicsManager.RANDOM_SKIN_NUM / USE_MAP_SKIN_NUM: the two extra values of the enemy and interface skins. */
export const RANDOM_SKIN = 17, USE_MAP_SKIN = 18;
export const INVISIBLE_SKIN = 7;

type Console = '8' | '16' | 'gb';
export type SkinKind = 'map' | 'char';
export type SkinPreset = 'all' | '8bit' | '16bit' | 'gb' | 'classic' | 'classic16' | 'sharp' | 'atari';

/** LevelDataTranscoder.SKINS_VEC with the labels of MenuBoxItems; index = map skin number. */
const MAP_NAMES = ['SMB NES', 'SMB SNES', 'SML2', 'SMB3 NES', 'SMB3 SNES', 'Demon Returns', 'Blaster Master', 'Invisible', 'Atari', 'Zelda II', 'SMW',
  'SMB: Lost Levels', 'SMB2 NES', 'SMB2 SNES', 'SMB Special', 'Castlevania', 'SMB: ANN'];

/** Console of each sheet and the game it comes from (BmdInfo, Games), indexed by skin number. */
const MAPS: readonly [Console, string][] = [
  ['8', 'Super Mario Bros.'], ['16', 'Super Mario Bros. (SNES)'], ['gb', 'Super Mario Land 2'], ['8', 'Super Mario Bros. 3'], ['16', 'SMB3 (SNES)'], ['8', 'Demon Returns'],
  ['8', 'Blaster Master'], ['8', 'SMB (Invisible)'], ['8', 'SMB (Atari)'], ['8', 'Zelda II'], ['16', 'Super Mario World'], ['8', 'SMB: Lost Levels'],
  ['8', 'Super Mario Bros. 2'], ['16', 'SMB2 (SNES)'], ['8', 'SMB Special'], ['8', 'Castlevania'], ['8', 'SMB: All Night Nippon'],
];
const CHARS: readonly [Console, string, string?][] = [
  ['8', 'Super Mario Bros.'], ['16', 'Super Mario Bros. (SNES)'], ['gb', 'Super Mario Land 2'], ['8', 'Super Mario Bros. 3'], ['8', 'Demon Returns', 'Demon Prince'],
  ['16', 'Super Demon Returns', 'Demon Prince'], ['16', 'Super Mario World'], ['8', 'Super Mario Bros. 2'], ['16', 'SMB2 (SNES)'], ['16', 'SMB3 (SNES)'],
  ['8', 'Super Mario Bros. 2', 'Toad'], ['8', 'Super Mario Bros.'], ['16', 'SMB2 (SNES)', 'Toad'], ['8', 'SMB Special'], ['gb', 'Super Mario Land 2', 'Space Mario'],
  ['8', 'Super Mario 3D World', 'Modern Mario'],
];

export interface SkinChoices {
  charSkin: number; mapSkin: number; randomMapSkin: boolean; enemySkin: number; interfaceSkin: number;
  hiddenMaps: number[]; hiddenChars: number[];
}
export const DEFAULT_SKINS: SkinChoices = {
  charSkin: 0, mapSkin: 0, randomMapSkin: false, enemySkin: USE_MAP_SKIN, interfaceSkin: USE_MAP_SKIN, hiddenMaps: [INVISIBLE_SKIN], hiddenChars: [],
};

export function skinName(n: number): string { return n === RANDOM_SKIN ? 'random' : n === USE_MAP_SKIN ? 'map skin' : MAP_NAMES[n] ?? '?'; }
export function mapSkinInfo(n: number): { game: string } { return { game: MAPS[n]?.[1] ?? '?' }; }
export function charSkinInfo(n: number): { name: string; game: string } { return { name: CHARS[n]?.[2] ?? 'Mario', game: CHARS[n]?.[1] ?? '?' }; }

const hidden = (s: SkinChoices, kind: SkinKind): number[] => (kind === 'map' ? s.hiddenMaps : s.hiddenChars);
const order = (kind: SkinKind): readonly number[] => (kind === 'map' ? MAP_ORDER : CHAR_ORDER);
export const mapEnabled = (s: SkinChoices, n: number): boolean => !s.hiddenMaps.includes(n);
export const charEnabled = (s: SkinChoices, n: number): boolean => !s.hiddenChars.includes(n);
export const enabledSkins = (s: SkinChoices, kind: SkinKind): number[] => order(kind).filter((n) => !hidden(s, kind).includes(n));

/** Shows or hides a skin; false when it is the only one left. */
export function toggleSkin(s: SkinChoices, kind: SkinKind, n: number): boolean {
  const list = hidden(s, kind), i = list.indexOf(n);
  if (i >= 0) list.splice(i, 1);
  else if (enabledSkins(s, kind).length > 1) list.push(n);
  else return false;
  return true;
}

/** StatManager.enable*SkinsOnly. */
export function applyPreset(s: SkinChoices, preset: SkinPreset): void {
  const only = (kind: SkinKind, wanted: (n: number) => boolean) => order(kind).filter((n) => !wanted(n));
  const by = (maps: (n: number) => boolean, chars: (n: number) => boolean) => { s.hiddenMaps = only('map', maps); s.hiddenChars = only('char', chars); };
  const console = (...c: Console[]) => by((n) => c.includes(MAPS[n]![0]), (n) => c.includes(CHARS[n]![0]));
  if (preset === 'all') by((n) => n !== INVISIBLE_SKIN, () => true);
  else if (preset === '8bit') { console('8', 'gb'); if (!s.hiddenMaps.includes(INVISIBLE_SKIN)) s.hiddenMaps.push(INVISIBLE_SKIN); }
  else if (preset === '16bit') console('16');
  else if (preset === 'gb') console('gb');
  else if (preset === 'classic') by((n) => n === 0, (n) => n === 0);
  else if (preset === 'classic16') by((n) => n === 1, (n) => n === 1);
  else if (preset === 'sharp') by((n) => n === 14, (n) => n === 13);
  else by((n) => n === 8, (n) => n === 11);
}

export function randomEnabled(s: SkinChoices, kind: SkinKind, rng: () => number): number {
  const list = enabledSkins(s, kind).filter((n) => kind !== 'map' || n !== INVISIBLE_SKIN);
  return list[Math.floor(rng() * list.length)] ?? 0;
}

/** Value of the enemy / interface skin one step away: the shown skins in menu order, then random, then map skin. */
export function nextSkinSetting(s: SkinChoices, value: number, dir: number): number {
  const all = [...enabledSkins(s, 'map'), RANDOM_SKIN, USE_MAP_SKIN];
  const i = all.indexOf(value);
  return all[(Math.max(0, i) + dir + all.length) % all.length]!;
}

/** The sheet an enemy / interface setting stands for in this level. */
export function resolveSkin(s: SkinChoices, value: number, mapSkin: number, rng: () => number): number {
  return value === USE_MAP_SKIN ? mapSkin : value === RANDOM_SKIN ? randomEnabled(s, 'map', rng) : value;
}

/** Reads saved choices, replacing what makes no sense; a hidden current skin gives way to the first shown one. */
export function validSkins(raw: Partial<Record<keyof SkinChoices, unknown>>): SkinChoices {
  const list = (v: unknown, o: readonly number[], fallback: number[]) => (Array.isArray(v) ? o.filter((n) => v.includes(n)) : [...fallback]);
  const out: SkinChoices = {
    ...structuredClone(DEFAULT_SKINS),
    hiddenMaps: list(raw.hiddenMaps, MAP_ORDER, DEFAULT_SKINS.hiddenMaps), hiddenChars: list(raw.hiddenChars, CHAR_ORDER, []),
    randomMapSkin: raw.randomMapSkin === true,
  };
  if (out.hiddenMaps.length >= MAP_ORDER.length) out.hiddenMaps = [...DEFAULT_SKINS.hiddenMaps];
  if (out.hiddenChars.length >= CHAR_ORDER.length) out.hiddenChars = [];
  const current = (v: unknown, kind: SkinKind) => { const on = enabledSkins(out, kind); return on.includes(v as number) ? (v as number) : on.includes(0) ? 0 : on[0]!; };
  out.charSkin = current(raw.charSkin, 'char'); out.mapSkin = current(raw.mapSkin, 'map');
  for (const k of ['enemySkin', 'interfaceSkin'] as const) {
    const v = raw[k];
    if (v === RANDOM_SKIN || v === USE_MAP_SKIN || out.hiddenMaps.indexOf(v as number) < 0 && MAP_ORDER.includes(v as number)) out[k] = v as number;
  }
  return out;
}
