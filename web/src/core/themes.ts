/**
 * Tema y set por nivel y por skin (port de Themes.determineTheme y las tablas setUpLevelThemes de cada Game*.as).
 * Los datos se generan con `tools/extract_themes.py` en `src/data/themeTables.json`.
 *
 * ThemeGroup(theme, set): `theme` = columna de la hoja de paletas y bloque (1..16) de la hoja de tema;
 * `set` = fila de la hoja de paletas (variante de color).
 */
import tables from '../data/themeTables.json' with { type: 'json' };

export interface ThemeGroup { theme: number; set: number; name: string }
interface SkinTables { game: string; groups: Record<string, [number, number]>; levels: Record<string, Record<string, string>> }
const SKINS = tables.skins as unknown as Record<string, SkinTables>;

export const NUM_SKINS = Object.keys(SKINS).length;

/** Grupos de tema definidos por el juego de este skin (en orden de definicion), para recorrerlos en depuracion. */
export function themeGroupsOfSkin(skin: number): ThemeGroup[] {
  const t = SKINS[String(skin)];
  if (!t) return [];
  return Object.entries(t.groups).map(([name, [theme, set]]) => ({ name, theme, set }));
}

export function gameOfSkin(skin: number): string { return SKINS[String(skin)]?.game ?? '?'; }

/**
 * Themes.determineTheme: prueba las claves id completo ("1-1a"), mundo+tipo ("1normal") y tipo ("normal"),
 * primero en la tabla del pack de mapas activo y luego en la general.
 */
export function themeFor(skin: number, fullLevel: string, levelType: string, pack = ''): ThemeGroup | null {
  const t = SKINS[String(skin)];
  if (!t) return null;
  const world = /^(\d+)/.exec(fullLevel)?.[1] ?? '';
  const keys = [fullLevel, world + levelType, levelType];
  for (const dct of [pack ? t.levels[pack] : undefined, t.levels['']]) {
    if (!dct) continue;
    for (const k of keys) {
      const g = dct[k];
      const def = g ? t.groups[g] : undefined;
      if (g && def) return { name: g, theme: def[0], set: def[1] };
    }
  }
  return null;
}
