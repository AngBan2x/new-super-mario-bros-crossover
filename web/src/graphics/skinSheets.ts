/** Sheets each skin needs, as [texture key, file] pairs (BmdInfo.as). */

/** Enemy011 (Lost Levels) is the same bitmap as Enemy000, so it has no file of its own (SymbolClass alias). */
const ENEMY_ALIAS: Record<number, number> = { 11: 0 };

const file = (name: string, n: number): string => `assets/images/BmdInfo_${name}${String(n).padStart(3, '0')}.png`;

export function skinFiles(n: number): [string, string][] {
  return [
    [`src:theme${n}`, file('theme_', n)],
    [`src:map${n}`, file('Map', n)],
    [`src:mario${n}`, file('Mario', n)],
    [`src:pal${n}`, file('palette_', n)],
    [`src:iface${n}`, file('Interface', n)], // menu cursor (the interface skin follows the map skin)
    [`src:enemy${n}`, file('Enemy', ENEMY_ALIAS[n] ?? n)],
  ];
}
