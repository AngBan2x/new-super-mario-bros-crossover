/**
 * Hoja de paletas (BmdInfo_palette_NNN.png). Port de PaletteSheet.as / Palette.as del original.
 *
 * Disposicion (tipo "main"): columnas = temas, filas = sets (altura 100). Cada columna tiene 3 tipos
 * (mapa, enemigos, interfaz) de 21 px de ancho; la fila y = numero de item (1..99) dentro del set.
 * Un pixel de fila es un color ARGB; el primer color de una fila es el indicador de fila (ver Palette Key):
 * magenta = paleta estandar, amarillo = fila nueva, rojo = fila extendida, verde = flash, turquesa = retardo.
 * Valor 0 (transparente) = fin de fila.
 */
export const COLOR = {
  END: 0,
  NEW_REGULAR: 0xffffff00, // amarillo
  FLASH: 0xff00ff00, // verde
  NEW_ROW: 0xffff0000, // rojo
  STANDARD: 0xffff00ff, // magenta
  FRAME_DELAY: 0xff00ffff, // turquesa
} as const;

export const THEME_TYPE = { MAP: 0, ENEMY: 1, INTERFACE: 2 } as const;
/** Los items de mapa < 40 son de la hoja de tema (suelo, bloques, arbustos...); >= 40 de la hoja de mapa. */
export const ITEM_NUM_MAP_REG_START = 40;

const TYPE_WIDTH = 21, TYPE_COL_WIDTH = 1, THEME_BORDER = 1, SET_HEIGHT = 99, SPACE_BTW_SETS = 1, NUM_ITEMS_PER_SET = 99;
/** Theme types per column: 3 in the main sheets (map, enemy, interface), 1 in character sheets (PaletteSheet.NUM_COL_PER_TYPE_DCT). */
const NUM_THEME_TYPES = 3;

/** Lee el color ARGB (uint32) del pixel (x, y); 0 si esta fuera o transparente. */
export type PixelReader = (x: number, y: number) => number;

export class PaletteSheet {
  readonly numCols: number;
  readonly numRows: number;
  private cache = new Map<string, number[] | null>();
  private readonly px: PixelReader;
  private readonly types: number;

  constructor(px: PixelReader, width: number, height: number, themeTypes: number = NUM_THEME_TYPES) {
    this.px = px;
    this.types = themeTypes;
    const themeWidth = this.types * TYPE_WIDTH + this.types * TYPE_COL_WIDTH + THEME_BORDER * 2;
    this.numCols = Math.round(width / themeWidth);
    this.numRows = Math.round(height / (SET_HEIGHT + SPACE_BTW_SETS));
  }

  private xPos(col: number, themeType: number): number {
    const themeWidth = this.types * TYPE_WIDTH + this.types * TYPE_COL_WIDTH + THEME_BORDER * 2;
    const colOfs = col === 0 ? 1 : col * themeWidth + 1;
    return colOfs + themeType * TYPE_WIDTH + (themeType * TYPE_COL_WIDTH + 1);
  }

  /** Fila de colores de un item en (set=row, tema=col); undefined si esa casilla esta vacia. */
  box(item: number, row: number, col: number, themeType: number = THEME_TYPE.MAP): number[] | undefined {
    if (item < 1 || item > NUM_ITEMS_PER_SET || row < 0 || row >= this.numRows || col < 0 || col >= this.numCols) return undefined;
    const key = `${item},${row},${col},${themeType}`;
    const hit = this.cache.get(key);
    if (hit !== undefined) return hit ?? undefined;
    const x = this.xPos(col, themeType), y = item + (SET_HEIGHT + SPACE_BTW_SETS) * row;
    let c = this.px(x, y);
    let arr: number[] | null = null;
    if (c !== COLOR.END) {
      arr = [];
      let i = 0;
      while (i < TYPE_WIDTH) { arr[i] = c; i++; c = this.px(x + i, y); }
      while (arr.length > 0 && arr[arr.length - 1] === COLOR.END) arr.pop(); // se recortan los fines de fila
    }
    this.cache.set(key, arr);
    return arr ?? undefined;
  }

  /** Character sheets (getInOutPalette, TYPE_CHARACTER): input = column 0 of the skin's row, output = column `col` of that row. */
  inOutCharacter(item: number, row: number, col: number): { rows: number[][] } {
    const rows: number[][] = [];
    const a = this.box(item, row, 0, 0); if (a) rows.push(a);
    const b = this.box(item, row, col, 0); if (b) rows.push(b);
    return { rows };
  }

  /**
   * Par (colores de entrada, colores de salida) de un item (PaletteSheet.getInOutPalette).
   * Items de tema (<40): entrada = (set 0, tema), salida = (set, tema). Resto: entrada = (0, 0), salida = (set, tema).
   * Si falta la entrada, el contenedor de Palette se desplaza: la salida queda como fila 0 (y se ignora al recolorear).
   */
  inOut(item: number, set: number, theme: number, themeType: number = THEME_TYPE.MAP): { rows: number[][] } {
    const rows: number[][] = [];
    if (themeType === THEME_TYPE.MAP && item < ITEM_NUM_MAP_REG_START) {
      const a = this.box(item, 0, theme, themeType); if (a) rows.push(a);
      const b = this.box(item, set, theme, themeType); if (b) rows.push(b);
    } else {
      const a = this.box(item, 0, 0, themeType); if (a) rows.push(a);
      const b = this.box(item, set, theme, themeType); if (b) rows.push(b);
    }
    return { rows };
  }
}

/** Pares (entrada, salida) a reemplazar para un item, o null si el item no se recolorea (recolorItems de GraphicsManager). */
export function replacementsFor(rows: number[][]): { from: number; to: number }[] | null {
  const kind = rows[1]?.[0] ?? 0;
  if (kind !== COLOR.NEW_ROW && kind !== COLOR.NEW_REGULAR) return null; // solo estos tipos recolorean
  const inRow = rows[0]!, outRow = rows[1]!;
  const n = Math.max(inRow.length, outRow.length);
  const out: { from: number; to: number }[] = [];
  for (let j = 1; j < n; j++) out.push({ from: (inRow[j] ?? 0) >>> 0, to: (outRow[j] ?? 0) >>> 0 }); // salida ausente = 0 (transparente), como uint(undefined)
  return out;
}

/**
 * Retardo (en ticks) del frame inicial de un item animado (GraphicsManager.getFrameDelay): la hoja de paletas
 * marca con una fila turquesa, en el set 0, cuantos ticks extra se mantiene el primer frame (bloques `?`, monedas...).
 * Se buscan las filas del set 0 de todos los temas; la cantidad de colores tras el indicador es el retardo. 0 si no hay.
 */
export function frameDelay(pal: PaletteSheet, item: number): number {
  const rows: number[][] = [];
  const std = pal.box(item, 0, 0, THEME_TYPE.MAP);
  if (!std) return 0;
  rows.push(std);
  for (let col = 1; col < pal.numCols; col++) { const a = pal.box(item, 0, col, THEME_TYPE.MAP); if (!a) break; rows.push(a); }
  for (const r of rows) if (r[0] === COLOR.FRAME_DELAY) return r.length - 1;
  return 0;
}
