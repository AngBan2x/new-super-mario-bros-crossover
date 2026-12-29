/**
 * The original's bitmap fonts. AS3: graphics/fontChars (FontCharHud, FontCharMenu), FontChar.calcPos and text/TextFieldContainer.
 * Glyphs are cells of the interface sheet (1x here, drawn at 2x). Characters the original lacks (Spanish accents, ñ, ü, ¿, ¡)
 * are composed from its glyphs.
 */
export type FontKind = 'hud' | 'menu';
export interface Rect { x: number; y: number; w: number; h: number }
interface Pixels { data: Uint8ClampedArray | Uint8Array; width: number; height: number }

/** FontCharHud.CHAR_VEC (lowercase maps to uppercase). */
const HUD_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ *-.:!?'";
/** FontCharMenu.CHAR_VEC is ASCII 32..125. */
const MENU_FIRST = 32, MENU_LAST = 125;

export function glyphCell(kind: FontKind, ch: string): Rect | null {
  if (kind === 'hud') {
    const i = HUD_CHARS.indexOf(ch.toUpperCase());
    return i < 0 || ch === '' ? null : { x: 127 + (i % 12) * 10, y: 7 + Math.floor(i / 12) * 10, w: 9, h: 9 };
  }
  const code = ch.charCodeAt(0);
  if (code < MENU_FIRST || code > MENU_LAST) return null;
  const i = code - MENU_FIRST;
  return { x: 1 + (i % 14) * 9, y: 7 + Math.floor(i / 14) * 9, w: 8, h: 8 };
}

export type Mark = 'acute' | 'tilde' | 'diaeresis';
export interface Parts { base: string; mark?: Mark; flip?: boolean }
const MARKS: Record<string, Mark> = { '\u0301': 'acute', '\u0303': 'tilde', '\u0308': 'diaeresis' };

export function decompose(ch: string): Parts {
  if (ch === '¿') return { base: '?', flip: true };
  if (ch === '¡') return { base: '!', flip: true };
  const [base, comb] = ch.normalize('NFD');
  const mark = comb ? MARKS[comb] : undefined;
  return mark ? { base: base!, mark } : { base: ch };
}

/** Rows kept above the cell for the marks. */
export const PAD = 2;
/** Mark pixels above the cell. `spread` marks are measured from the letter's first column, so that they sit centered on it. */
const MARK_PIXELS: Record<FontKind, Record<Mark, { spread: boolean; px: [number, number][] }>> = {
  hud: {
    acute: { spread: false, px: [[4, -1], [5, -2]] },
    tilde: { spread: true, px: [[1, -2], [2, -2], [3, -2], [6, -2], [0, -1], [3, -1], [4, -1], [5, -1]] },
    diaeresis: { spread: false, px: [[2, -1], [5, -1]] },
  },
  menu: {
    acute: { spread: false, px: [[3, -1], [4, -2]] },
    tilde: { spread: true, px: [[1, -2], [2, -2], [5, -2], [0, -1], [3, -1], [4, -1]] },
    diaeresis: { spread: false, px: [[2, -1], [4, -1]] },
  },
};

/** Recolor pairs of one text type, its main color and, when the advance also measures it, the second one (ARGB). */
export interface FontColors { pairs: readonly { from: number; to: number }[]; main: number; second?: number | undefined; measureSecond?: boolean }
export interface Glyph { w: number; h: number; data: Uint8ClampedArray; advance: number }

const argbAt = (d: Uint8ClampedArray | Uint8Array, i: number): number => (d[i + 3] ? ((d[i + 3]! << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0 : 0);
const write = (d: Uint8ClampedArray, i: number, c: number): void => { d[i] = (c >>> 16) & 255; d[i + 1] = (c >>> 8) & 255; d[i + 2] = c & 255; d[i + 3] = c >>> 24; };

export function buildGlyph(sheet: Pixels, kind: FontKind, ch: string, colors: FontColors): Glyph {
  const parts = decompose(ch);
  const cell = glyphCell(kind, parts.base) ?? glyphCell(kind, ' ')!;
  const map = new Map(colors.pairs.map((p) => [p.from >>> 0, p.to >>> 0]));
  const main = colors.main >>> 0, second = colors.second === undefined ? undefined : colors.second >>> 0;
  const w = cell.w, h = cell.h + PAD;
  let px = new Uint32Array(w * h);
  for (let y = 0; y < cell.h; y++) for (let x = 0; x < w; x++) {
    const c = argbAt(sheet.data, ((cell.y + y) * sheet.width + cell.x + x) * 4);
    px[(y + PAD) * w + x] = map.get(c) ?? c;
  }
  // The advance is that of the base glyph: FontChar.calcPos starts the next one after the main-color pixels.
  let hi = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = px[y * w + x]!;
    if (c && (c === main || (colors.measureSecond && c === second))) hi = Math.max(hi, x);
  }
  let advance = hi < 0 ? 10 : (hi + 1) * 2;
  if (parts.base === '"' || parts.base === '*' || parts.base === '-') advance += 2;

  // Which color is the letter depends on the palette, not on which one is measured: the shadow falls down and right,
  // so the first opaque pixel is the letter and the last one, if different, its shadow.
  const opaque = [...px].filter((c) => c !== 0);
  const ink = opaque[0] ?? main, last = opaque[opaque.length - 1];
  const shadow = last === undefined || last === ink ? undefined : last;
  const dot = (x: number, y: number): void => {
    px[y * w + x] = ink;
    if (shadow !== undefined && x + 1 < w && y + 1 < h && !px[(y + 1) * w + x + 1]) px[(y + 1) * w + x + 1] = shadow;
  };
  const letter = (): [number, number][] => {
    const on: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x] === ink) on.push([x, y]);
    return on;
  };
  if (parts.flip) {
    // ¿ and ¡ are ? and ! turned 180 degrees. They start at column 1, as the letters do, so they do not stick to the next one.
    const on = letter(), xs = on.map(([x]) => x), ys = on.map(([, y]) => y);
    const lft = Math.min(...xs), rht = Math.max(...xs), top = Math.min(...ys), bot = Math.max(...ys);
    const turned = on.map(([x, y]): [number, number] => [rht - x + Math.min(lft, 1), top + bot - y]);
    px = new Uint32Array(w * h);
    for (const [x, y] of turned) px[y * w + x] = ink;
    for (const [x, y] of turned) dot(x, y);
  }
  if (parts.mark) {
    const mark = MARK_PIXELS[kind][parts.mark];
    const from = mark.spread ? Math.min(...letter().map(([x]) => x)) : 0;
    for (const [x, y] of mark.px) dot(from + x, y + PAD);
  }

  const data = new Uint8ClampedArray(w * h * 4);
  px.forEach((c, i) => write(data, i * 4, c));
  return { w, h, data, advance };
}

/** SPACE_BTW_LINES of FontChar. */
export const LINE_HEIGHT = 24;
export interface Placed { ch: string; x: number; y: number }

/** `maxWidth` wraps as TextFieldContainer does: a character that starts past it takes its whole word to the next line. */
export function layoutText(text: string, advance: (ch: string) => number, maxWidth = Infinity): Placed[] {
  const out: Placed[] = [];
  let x = 0, y = 0, word = 0; // index of the first glyph of the current word
  for (const ch of text.normalize('NFC')) {
    if (ch === '\n') { x = 0; y += LINE_HEIGHT; word = out.length; continue; }
    if (x > maxWidth && ch !== ' ' && word < out.length && out[word]!.x > 0) {
      const dx = out[word]!.x;
      for (const g of out.slice(word)) { g.x -= dx; g.y += LINE_HEIGHT; }
      x -= dx; y += LINE_HEIGHT;
    }
    out.push({ ch, x, y });
    x += advance(ch);
    if (ch === ' ') word = out.length;
  }
  return out;
}

export function textWidth(text: string, advance: (ch: string) => number): number {
  return Math.max(0, ...text.normalize('NFC').split('\n').map((line) => [...line].reduce((n, ch) => n + advance(ch), 0)));
}
