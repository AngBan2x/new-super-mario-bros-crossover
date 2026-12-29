/**
 * Recoloreado de hojas por paleta (port de GraphicsManager.recolorItems).
 * Para cada item se reemplazan, dentro de sus rectangulos, los colores de la fila de entrada por los de la fila de salida
 * (BitmapData.threshold "==" sobre el valor ARGB completo), uno tras otro y en orden.
 */
import mapItems from '../data/mapItems.json' with { type: 'json' };
import enemyItems from '../data/enemyItems.json' with { type: 'json' };
import { ITEM_NUM_MAP_REG_START, PaletteSheet, THEME_TYPE, replacementsFor } from '../core/paletteSheet.ts';

interface ItemInfo { name: string; recolor: boolean; rects: number[][] }
const ITEMS = mapItems as unknown as Record<string, ItemInfo>;

/** INTERFACE_INFO_ARR[FontCharScore]: ten 6x10 cells, one every 7 px. */
export const SCORE_DIGITS = { x: 177, y: 47, w: 69, h: 10, cellW: 6, pitch: 7 };

export type SheetKind = 'theme' | 'map';

/**
 * Pixeles RGBA (orden de bytes de ImageData) -> reemplazo SIMULTANEO de colores ARGB en un rectangulo.
 * GraphicsManager.recolorSingleBitmap llama `bmd.threshold(cloneBmd, ..., "==", in, out)` con la copia ORIGINAL como fuente en cada par:
 * un pixel se compara siempre con su valor previo a la pasada (no hay cascada: si el color de salida de un par es la entrada de otro, no se vuelve a reemplazar)
 * y, si varios pares coinciden con el mismo color de entrada, gana el ultimo.
 */
function replacePairs(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  rx: number, ry: number, rw: number, rh: number, pairs: readonly { from: number; to: number }[]): void {
  if (!pairs.length) return;
  const map = new Map<number, number>();
  for (const { from, to } of pairs) map.set(from >>> 0, to >>> 0); // last pair wins
  const d = img.data;
  const x1 = Math.min(img.width, rx + rw), y1 = Math.min(img.height, ry + rh);
  for (let y = Math.max(0, ry); y < y1; y++) {
    for (let x = Math.max(0, rx); x < x1; x++) {
      const i = (y * img.width + x) * 4;
      // Un pixel totalmente transparente equivale a 0x00000000 (en Flash la comparacion es sobre el valor completo).
      const pa = d[i + 3]!;
      const key = pa === 0 ? 0 : (((pa << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0);
      const to = map.get(key);
      if (to === undefined) continue;
      d[i] = (to >>> 16) & 255; d[i + 1] = (to >>> 8) & 255; d[i + 2] = to & 255; d[i + 3] = to >>> 24;
    }
  }
}

/** FontCharScore (interface item 5): the digit strip takes the skin's interface palette (TextFieldContainer.recolorCharacters). */
export function recolorScoreDigits(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number }, pairs: readonly { from: number; to: number }[]): void {
  replacePairs(img, SCORE_DIGITS.x, SCORE_DIGITS.y, SCORE_DIGITS.w, SCORE_DIGITS.h, pairs);
}

/**
 * Recolorea `img` (hoja a 1x) con el tema/set indicados.
 * kind 'theme': items 1..39, rectangulos del bloque 1 desplazados al bloque del tema (dx, dy en px a 1x).
 * kind 'map': items >= 40, sin desplazamiento.
 * Devuelve cuantos items se recolorearon.
 */
export function recolorSheet(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, kind: SheetKind, set: number, theme: number, dx = 0, dy = 0): number {
  let done = 0;
  for (const [key, info] of Object.entries(ITEMS)) {
    const item = Number(key);
    if (!info.recolor) continue;
    if (kind === 'theme' ? item >= ITEM_NUM_MAP_REG_START : item < ITEM_NUM_MAP_REG_START) continue;
    const pairs = replacementsFor(pal.inOut(item, set, theme, THEME_TYPE.MAP).rows);
    if (!pairs) continue;
    const ox = kind === 'theme' ? dx : 0, oy = kind === 'theme' ? dy : 0;
    for (const r of info.rects) replacePairs(img, r[0]! + ox, r[1]! + oy, r[2]!, r[3]!, pairs);
    done++;
  }
  return done;
}

/**
 * Recolors the enemy sheet (1x) for a theme/set (GraphicsManager.recolorItems with TYPE_ENEMY: ENEMY_INFO_ARR rectangles, palette column of THEME_TYPE_ENEMY).
 * Returns how many items were recolored.
 */
export function recolorEnemySheet(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, set: number, theme: number): number {
  let done = 0;
  for (const [key, info] of Object.entries(enemyItems as unknown as Record<string, ItemInfo>)) {
    if (!info.recolor) continue;
    const pairs = replacementsFor(pal.inOut(Number(key), set, theme, THEME_TYPE.ENEMY).rows);
    if (!pairs) continue;
    for (const r of info.rects) replacePairs(img, r[0]!, r[1]!, r[2]!, r[3]!, pairs);
    done++;
  }
  return done;
}

/** MarioBase.IND_CI_Mario: palette item and sheet rectangles recolored when the power-up palette changes (GraphicsManager.CHAR_INFO_VEC). */
const MARIO_ITEM = 1;
const MARIO_RECTS: readonly number[][] = [[36, 1, 454, 230], [36, 232, 104, 49], [456, 232, 34, 49]];
/** IND_CI_MarioPortrait: the HUD face, recolored with the same column as Mario (MarioBase.setPowerState). */
export const MARIO_PORTRAIT_RECTS: readonly number[][] = [[6, 2, 24, 24]];
/** Palette columns of the character palette sheet (MarioBase.PAL_COL_*). */
export const MARIO_PAL_COL = { normal: 1, fire: 3 } as const;

/** Recolors the Mario sheet (1x) for `skin` with the given palette column (normal / fire flower). Returns false if the palette lacks that column. */
export function recolorMario(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, skin: number, palCol: number, rects: readonly number[][] = MARIO_RECTS): boolean {
  const pairs = replacementsFor(pal.inOutCharacter(MARIO_ITEM, skin, palCol).rows);
  if (!pairs) return false;
  for (const r of rects) replacePairs(img, r[0]!, r[1]!, r[2]!, r[3]!, pairs);
  return true;
}

/** Character palette sheet items of the flashes: power-up (IND_PALETTE_POWER_UP) and star (IND_PALETTE_STAR). */
export const MARIO_FLASH_ITEM = 2, MARIO_STAR_ITEM = 3;

/** Flash palette rows of the power-up (item 2 of the character sheet, columns 1..n; Character.flash cycles them). */
export function marioFlashRows(pal: PaletteSheet, skin: number, item = MARIO_FLASH_ITEM): number[][] {
  const rows: number[][] = [];
  for (let col = 1; col < pal.numCols; col++) { const r = pal.box(item, skin, col, 0); if (!r) break; rows.push(r); }
  return rows;
}

/**
 * Recolors the normal Mario sheet with flash step `step` (Character.flash). The original recolors twice, each pass against the previous result:
 * defColors row 0 -> row 1 (sheet colours -> the "normal" column of item 1), then that normal row -> flash row `1 + step` (item 2), colour j by index.
 * A flash row whose colour 1 is magenta (COLOR_STANDARD_PALETTE) means "plain colours" (resetColor).
 */
export function recolorMarioFlash(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, skin: number, step: number, item = MARIO_FLASH_ITEM): boolean {
  const flash = marioFlashRows(pal, skin, item)[step];
  const base = pal.box(MARIO_ITEM, skin, 0, 0), normal = pal.box(MARIO_ITEM, skin, MARIO_PAL_COL.normal, 0);
  if (!flash || !base || !normal) return false;
  const pass = (a: number[], b: number[]) => {
    const pairs: { from: number; to: number }[] = [];
    for (let j = 1; j < Math.max(a.length, b.length); j++) pairs.push({ from: (a[j] ?? 0) >>> 0, to: (b[j] ?? 0) >>> 0 });
    // CustomMovieClip.recolorBmps recolors EVERY bitmap of the displayed frame in full (no CHAR_INFO_VEC rectangles, unlike the sheet recolor of
    // MarioBase.setPowerState): the SML2 feather lies outside those rectangles and still alternates with Mario.
    replacePairs(img, 0, 0, img.width, img.height, pairs);
  };
  // resetColor(): the step shows the master sheet exactly as it is for normal power (rectangle recolour to the normal column).
  if ((flash[1] ?? 0) >>> 0 === 0xFFFF00FF) return recolorMario(img, pal, skin, MARIO_PAL_COL.normal);
  pass(base, normal);
  pass(normal, flash);
  return true;
}
