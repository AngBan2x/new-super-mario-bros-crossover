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

/** Rows kept above the cell for the marks and their outline. */
export const PAD = 3;

/** Mark pixels for a letter `w` pixels wide, from its first column; `y` is -1 just above the gap over the letter, -2 higher. */
function markPixels(mark: Mark, w: number): [number, number][] {
  if (mark === 'acute') return [[Math.floor(w / 2), -1], [Math.floor(w / 2) + 1, -2]];
  if (mark === 'diaeresis') { const x = Math.floor((w - 4) / 2); return [[x, -1], [x + 3, -1]]; }
  const tw = Math.min(7, Math.max(5, w)), x0 = Math.floor((w - tw) / 2);
  const rows = tw === 5 ? ['.##.#', '#.##.'] : tw === 6 ? ['.##..#', '#..##.'] : ['.##...#', '#..###.'];
  return rows.flatMap((r, i) => [...r].flatMap((c, x): [number, number][] => (c === '#' ? [[x0 + x, i - 2]] : [])));
}

/** Recolor pairs of one text type, its main color and, when the advance also measures it, the second one (ARGB).
 * `darkInk`: the letters are the darkest color of the sheet (SML2 menu font), not the brightest. */
export interface FontColors { pairs: readonly { from: number; to: number }[]; main: number; second?: number | undefined; measureSecond?: boolean; darkInk?: boolean }
export interface Glyph { w: number; h: number; data: Uint8ClampedArray; advance: number }

const argbAt = (d: Uint8ClampedArray | Uint8Array, i: number): number => (d[i + 3] ? ((d[i + 3]! << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0 : 0);
const write = (d: Uint8ClampedArray, i: number, c: number): void => { d[i] = (c >>> 16) & 255; d[i + 1] = (c >>> 8) & 255; d[i + 2] = c & 255; d[i + 3] = c >>> 24; };
const luma = (c: number): number => 0.299 * ((c >>> 16) & 255) + 0.587 * ((c >>> 8) & 255) + 0.114 * (c & 255);
const cellPixels = (sheet: Pixels, cell: Rect): number[] => Array.from({ length: cell.w * cell.h }, (_, i) =>
  argbAt(sheet.data, ((cell.y + Math.floor(i / cell.w)) * sheet.width + cell.x + (i % cell.w)) * 4));

/**
 * How the sheet draws its letters, read from the sheet itself (before recoloring, so it holds for every text type): the
 * letter color, the dark edge color if there is one, and whether that edge surrounds the letters or only shades them.
 */
function fontStyle(sheet: Pixels, kind: FontKind, base: Rect, darkInk: boolean): { ink: number; edge?: number; outline: boolean } {
  const ref = cellPixels(sheet, glyphCell(kind, 'N')!).filter((c) => c !== 0);
  const all = [...ref, ...cellPixels(sheet, base).filter((c) => c !== 0)].sort((a, b) => luma(a) - luma(b));
  if (!all.length) return { ink: 0, outline: false };
  const darkest = all[0]!, ink = darkInk ? darkest : all[all.length - 1]!;
  const edge = darkest !== ink && luma(darkest) < 0.45 * luma(ink) ? darkest : undefined;
  return edge === undefined ? { ink, outline: false } : { ink, edge, outline: (ref[0] ?? all[0]) === edge };
}

export function buildGlyph(sheet: Pixels, kind: FontKind, ch: string, colors: FontColors): Glyph {
  const parts = decompose(ch);
  const cell = glyphCell(kind, parts.base) ?? glyphCell(kind, ' ')!;
  const map = new Map(colors.pairs.map((p) => [p.from >>> 0, p.to >>> 0]));
  const paint = (c: number): number => map.get(c) ?? c;
  const main = colors.main >>> 0, second = colors.second === undefined ? undefined : colors.second >>> 0;
  const w = cell.w, h = cell.h + PAD;
  const raw = new Array<number>(w * PAD).fill(0).concat(cellPixels(sheet, cell)); // sheet colors: they tell letter from edge
  const px = Uint32Array.from(raw, paint);
  // The advance is that of the base glyph: FontChar.calcPos starts the next one after the main-color pixels.
  let hi = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = px[y * w + x]!;
    if (c && (c === main || (colors.measureSecond && c === second))) hi = Math.max(hi, x);
  }
  let advance = hi < 0 ? 10 : (hi + 1) * 2;
  if (parts.base === '"' || parts.base === '*' || parts.base === '-') advance += 2;

  if (parts.flip || parts.mark) {
    const style = fontStyle(sheet, kind, cell, colors.darkInk ?? false);
    const edge = style.edge === undefined ? undefined : paint(style.edge);
    const letter: [number, number][] = [];
    raw.forEach((c, i) => { if (c !== 0 && c !== style.edge) letter.push([i % w, Math.floor(i / w)]); });
    const xs = letter.map(([x]) => x), ys = letter.map(([, y]) => y);
    const lft = Math.min(...xs), rht = Math.max(...xs), top = Math.min(...ys), bot = Math.max(...ys);
    /** Draws the edge of one letter pixel: all around in an outlined font, below and to the right in a shaded one. */
    const rim = (x: number, y: number): void => {
      if (edge === undefined) return;
      for (let dy = style.outline ? -1 : 1; dy <= 1; dy++) for (let dx = style.outline ? -1 : 1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h && !px[ny * w + nx]) px[ny * w + nx] = edge;
      }
    };
    if (parts.flip && letter.length) {
      // ¿ and ¡ are ? and ! turned 180 degrees. They start at column 1, as the letters do, so they do not stick to the next one.
      // Colors stay with their row (some fonts change color from top to bottom), except in the SML2 menu font, whose
      // light stripes are what set the dot of its "!" apart: there they turn with the pixels.
      const color = letter.map(([x, y]) => px[y * w + x]!);
      const rowColor = new Map<number, number>();
      for (const [x, y] of letter) if (!rowColor.has(y)) rowColor.set(y, px[y * w + x]!);
      const turned = letter.map(([x, y]): [number, number] => [rht - x + Math.min(lft, 1), top + bot - y]);
      px.fill(0);
      turned.forEach(([x, y], i) => { px[y * w + x] = colors.darkInk ? color[i]! : rowColor.get(y) ?? paint(style.ink); });
      for (const [x, y] of turned) rim(x, y);
    }
    if (parts.mark && letter.length) {
      const dots = markPixels(parts.mark, rht - lft + 1).map(([x, y]): [number, number] => [lft + x, top - 1 + y])
        .filter(([x, y]) => x >= 0 && x < w && y >= 0);
      for (const [x, y] of dots) px[y * w + x] = paint(style.ink);
      for (const [x, y] of dots) rim(x, y);
    }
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
