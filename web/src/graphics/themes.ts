/**
 * Temas: la hoja de tema tiene 16 bloques (4x4) de 220x237 px (a 1x). Los frames del atlas apuntan al bloque 1;
 * para otro tema se desplaza el recorte (GraphicsManager.THEME_RECT_VEC en el AS3).
 */
export const THEME = { NORMAL: 1, SNOW: 2, UNDERGROUND: 3, WATER: 4, DUNGEON: 5, PLATFORM: 6, COIN_HEAVEN: 7 } as const;

const RECT_X = [1, 222, 443, 664];
const RECT_Y = [7, 245, 483, 721];

/** Desplazamiento (px a 2x) del bloque del tema n (1..16) respecto al bloque 1. */
export function themeShift(theme: number): { dx: number; dy: number } {
  const i = theme - 1;
  return { dx: (RECT_X[i % 4]! - RECT_X[0]!) * 2, dy: (RECT_Y[Math.floor(i / 4)]! - RECT_Y[0]!) * 2 };
}

/** Tema por defecto segun el tipo de area (Themes.as; los temas por mundo/nivel concretos llegan con la Fase 2C). */
export function themeForAreaType(type: string): number {
  const t = type.toLowerCase();
  if (t.includes('under')) return THEME.UNDERGROUND;
  if (t.includes('water')) return THEME.WATER;
  if (t.includes('castle') || t.includes('dungeon')) return THEME.DUNGEON;
  if (t.includes('snow')) return THEME.SNOW;
  if (t.includes('platform')) return THEME.PLATFORM;
  if (t.includes('coin')) return THEME.COIN_HEAVEN;
  return THEME.NORMAL;
}
