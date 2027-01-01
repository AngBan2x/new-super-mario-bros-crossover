/** Sheets the chosen skins need, as [texture key, file] pairs (BmdInfo.as). */

/** Enemy011 (Lost Levels) is the same bitmap as Enemy000, so it has no file of its own (SymbolClass alias). */
const ENEMY_ALIAS: Record<number, number> = { 11: 0 };

/** Which skin draws each part: the level (map), the hero, the enemies and the interface. Character numbers are not map numbers. */
export interface SkinSet { map: number; char: number; enemy: number; iface: number }

const file = (name: string, n: number): string => `assets/images/BmdInfo_${name}${String(n).padStart(3, '0')}.png`;

export const mapSheet = (n: number): [string, string] => [`src:map${n}`, file('Map', n)];
export const marioSheet = (n: number): [string, string] => [`src:mario${n}`, file('Mario', n)];
const palSheet = (n: number): [string, string] => [`src:pal${n}`, file('palette_', n)];

export function skinFiles(s: SkinSet): [string, string][] {
  const list: [string, string][] = [
    [`src:theme${s.map}`, file('theme_', s.map)], mapSheet(s.map), palSheet(s.map),
    marioSheet(s.char),
    [`src:enemy${s.enemy}`, file('Enemy', ENEMY_ALIAS[s.enemy] ?? s.enemy)], palSheet(s.enemy),
    [`src:iface${s.iface}`, file('Interface', s.iface)], palSheet(s.iface),
  ];
  return [...new Map(list)];
}
