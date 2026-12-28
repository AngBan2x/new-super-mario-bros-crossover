/**
 * Spacing of the score pop-up digits. AS3 source: graphics/fontChars/FontChar.calcPos: each character starts after the
 * main-color pixels of the one before it, so the outlines overlap.
 */
interface Pixels { data: Uint8Array | Uint8ClampedArray; width: number; height: number }

/** Distance (2x px) from a glyph to the next one. `colors` are ARGB; the glyph is the 1x box of the interface sheet. */
export function glyphAdvance(img: Pixels, gx: number, gy: number, gw: number, gh: number, colors: readonly number[]): number {
  let lo = gw, hi = -1;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = ((gy + y) * img.width + gx + x) * 4, d = img.data;
    if (!d[i + 3]) continue;
    const argb = ((d[i + 3]! << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0;
    if (colors.includes(argb)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  }
  return hi < 0 ? 10 : (hi + 1) * 2;
}

/** Cell width of a digit at 2x (6 px on the sheet). */
export const SCORE_CELL = 12;

export function scoreLayout(advances: readonly number[]): { xs: number[]; width: number } {
  const xs: number[] = [];
  let x = 0;
  for (const a of advances) { xs.push(x); x += a; }
  return { xs, width: xs.length ? xs[xs.length - 1]! + SCORE_CELL : 0 };
}
