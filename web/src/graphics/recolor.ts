/**
 * Recoloreado de hojas por paleta (port de GraphicsManager.recolorItems).
 * Para cada item se reemplazan, dentro de sus rectangulos, los colores de la fila de entrada por los de la fila de salida
 * (BitmapData.threshold "==" sobre el valor ARGB completo), uno tras otro y en orden.
 */
import mapItems from '../data/mapItems.json' with { type: 'json' };
import { ITEM_NUM_MAP_REG_START, PaletteSheet, THEME_TYPE, replacementsFor } from '../core/paletteSheet.ts';

interface ItemInfo { name: string; recolor: boolean; rects: number[][] }
const ITEMS = mapItems as unknown as Record<string, ItemInfo>;

export type SheetKind = 'theme' | 'map';

/** Pixeles RGBA (orden de bytes de ImageData) -> reemplazo de color ARGB en un rectangulo. */
function replaceInRect(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  rx: number, ry: number, rw: number, rh: number, from: number, to: number): void {
  const fa = from >>> 24, fr = (from >>> 16) & 255, fg = (from >>> 8) & 255, fb = from & 255;
  const ta = to >>> 24, tr = (to >>> 16) & 255, tg = (to >>> 8) & 255, tb = to & 255;
  const d = img.data;
  const x1 = Math.min(img.width, rx + rw), y1 = Math.min(img.height, ry + rh);
  for (let y = Math.max(0, ry); y < y1; y++) {
    for (let x = Math.max(0, rx); x < x1; x++) {
      const i = (y * img.width + x) * 4;
      // Un pixel totalmente transparente equivale a 0x00000000 (en Flash la comparacion es sobre el valor completo).
      const pa = d[i + 3]!;
      const pr = pa === 0 ? 0 : d[i]!, pg = pa === 0 ? 0 : d[i + 1]!, pb = pa === 0 ? 0 : d[i + 2]!;
      if (pa === fa && pr === fr && pg === fg && pb === fb) {
        d[i] = tr; d[i + 1] = tg; d[i + 2] = tb; d[i + 3] = ta;
      }
    }
  }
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
    for (const { from, to } of pairs) for (const r of info.rects) replaceInRect(img, r[0]! + ox, r[1]! + oy, r[2]!, r[3]!, from, to);
    done++;
  }
  return done;
}

/** MarioBase.IND_CI_Mario: palette item and sheet rectangles recolored when the power-up palette changes (GraphicsManager.CHAR_INFO_VEC). */
const MARIO_ITEM = 1;
const MARIO_RECTS: readonly number[][] = [[36, 1, 454, 230], [36, 232, 104, 49], [456, 232, 34, 49]];
/** Palette columns of the character palette sheet (MarioBase.PAL_COL_*). */
export const MARIO_PAL_COL = { normal: 1, fire: 3 } as const;

/** Recolors the Mario sheet (1x) for `skin` with the given palette column (normal / fire flower). Returns false if the palette lacks that column. */
export function recolorMario(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, skin: number, palCol: number): boolean {
  const pairs = replacementsFor(pal.inOutCharacter(MARIO_ITEM, skin, palCol).rows);
  if (!pairs) return false;
  for (const { from, to } of pairs) for (const r of MARIO_RECTS) replaceInRect(img, r[0]!, r[1]!, r[2]!, r[3]!, from, to);
  return true;
}

/** Flash palette rows of the power-up (item 2 of the character sheet, columns 1..n; Character.flash cycles them). */
export function marioFlashRows(pal: PaletteSheet, skin: number): number[][] {
  const rows: number[][] = [];
  for (let col = 1; col < pal.numCols; col++) { const r = pal.box(2, skin, col, 0); if (!r) break; rows.push(r); }
  return rows;
}

/** Recolors the normal Mario sheet with flash step `step` (Character.flash: default colors -> flash row `1 + step`). */
export function recolorMarioFlash(img: { data: Uint8ClampedArray | Uint8Array; width: number; height: number },
  pal: PaletteSheet, skin: number, step: number): boolean {
  const flash = marioFlashRows(pal, skin)[step];
  const inRow = pal.box(MARIO_ITEM, skin, 0, 0);
  if (!flash || !inRow) return false;
  // Character.flash -> setFlashArr: the flash rows may start with a FLASH (green) or NEW_ROW (red) marker; either way colour j of the
  // default row is replaced by colour j of the flash row, so the marker is not validated here (replacementsFor only accepts recolour rows).
  const pairs: { from: number; to: number }[] = [];
  for (let j = 1; j < Math.max(inRow.length, flash.length); j++) pairs.push({ from: (inRow[j] ?? 0) >>> 0, to: (flash[j] ?? 0) >>> 0 });
  for (const { from, to } of pairs) for (const r of MARIO_RECTS) replaceInRect(img, r[0]!, r[1]!, r[2]!, r[3]!, from, to);
  return true;
}
