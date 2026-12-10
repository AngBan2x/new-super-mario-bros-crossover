/**
 * Transparent sprite edges. In skins with a flat sky colour the theme / map sheets paint the sky colour (opaque) in the corners of sprites
 * (castle crenels, pipe edges, rounded blocks...), which would hide the backgrounds drawn behind. The original shows the level behind them,
 * so the sky-coloured pixels connected to a sprite's border (4-neighbourhood) become transparent; sky-coloured pixels enclosed by the
 * sprite are kept. Skins 6 and 15 have a black sky, indistinguishable from sprite outlines, and are left as they are.
 */
export const SKY_COLOR_BY_SKIN: Readonly<Record<number, number>> = {
  0: 0x5c94fc, 3: 0x9cfcf0, 5: 0xa0b8f8, 7: 0x5c94fc, 8: 0x7c9cdc, 9: 0x3cbcfc, 11: 0x5c94fc, 14: 0x0000f8, 16: 0x5c94fc,
};

/**
 * The loose-coin frames (CoinMc) of skins 0, 3 and 11 sit on their own opaque key colour in the map sheet (not the sky colour of the
 * theme sheet), so they are cleared with that colour.
 */
export const COIN_KEY_BY_SKIN: Readonly<Record<number, number>> = { 0: 0x2038ec, 3: 0x008000, 11: 0x2038ec };

export interface PixRect { x: number; y: number; w: number; h: number }
interface Img { width: number; height: number; data: Uint8ClampedArray }

/** Clears the exterior sky of every rect (1x sheet pixels) in place. */
export function clearExteriorSky(img: Img, rects: PixRect[], sky: number): void {
  const r = (sky >> 16) & 255, g = (sky >> 8) & 255, b = sky & 255, d = img.data;
  const isSky = (p: number): boolean => d[p + 3] === 255 && d[p] === r && d[p + 1] === g && d[p + 2] === b;
  for (const rc of rects) {
    const x0 = Math.max(0, rc.x), y0 = Math.max(0, rc.y), x1 = Math.min(img.width, rc.x + rc.w), y1 = Math.min(img.height, rc.y + rc.h);
    if (x1 <= x0 || y1 <= y0) continue;
    const stack: number[] = [];
    const push = (x: number, y: number): void => { if (x >= x0 && x < x1 && y >= y0 && y < y1 && isSky((y * img.width + x) * 4)) stack.push(x, y); };
    for (let x = x0; x < x1; x++) { push(x, y0); push(x, y1 - 1); }
    for (let y = y0; y < y1; y++) { push(x0, y); push(x1 - 1, y); }
    while (stack.length) {
      const y = stack.pop()!, x = stack.pop()!, p = (y * img.width + x) * 4;
      if (!isSky(p)) continue;
      d[p] = d[p + 1] = d[p + 2] = d[p + 3] = 0;
      push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
    }
  }
}

/** 1x sheet rects of the frames drawn from `sheetId`, except the `color*` fills (flat sky-coloured scenery that must stay opaque). */
export function skyRects(clips: Record<string, { frames: { label?: string | null; layers: { sheet: number; srcX: number; srcY: number; w: number; h: number }[] }[] }>, sheetId: number): PixRect[] {
  const seen = new Set<string>(), out: PixRect[] = [];
  for (const c of Object.values(clips)) for (const f of c.frames) {
    if (f.label && f.label.startsWith('color')) continue;
    for (const l of f.layers) {
      if (l.sheet !== sheetId) continue;
      const rc = { x: Math.round(l.srcX / 2), y: Math.round(l.srcY / 2), w: Math.round(Math.abs(l.w) / 2), h: Math.round(Math.abs(l.h) / 2) };
      const k = `${rc.x},${rc.y},${rc.w},${rc.h}`;
      if (!seen.has(k)) { seen.add(k); out.push(rc); }
    }
  }
  return out;
}

/**
 * Sky colour of another theme block. Each block of the theme sheet is drawn with its own colours, so the sky of the water theme is not
 * the one of block 1. The border pixels that are sky in block 1 (`sky`, rects at their block-1 position) are read at the same place in the
 * block displaced by (ox, oy) and the most common opaque colour wins. Returns `sky` when nothing is found.
 */
export function blockSkyColor(img: Img, rects: PixRect[], sky: number, ox: number, oy: number): number {
  if (!ox && !oy) return sky;
  const r = (sky >> 16) & 255, g = (sky >> 8) & 255, b = sky & 255, d = img.data, votes = new Map<number, number>();
  const at = (x: number, y: number): number => (y * img.width + x) * 4;
  for (const rc of rects) {
    const pts: [number, number][] = [];
    for (let x = rc.x; x < rc.x + rc.w; x++) pts.push([x, rc.y], [x, rc.y + rc.h - 1]);
    for (let y = rc.y; y < rc.y + rc.h; y++) pts.push([rc.x, y], [rc.x + rc.w - 1, y]);
    for (const [x, y] of pts) {
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      const p = at(x, y);
      if (d[p + 3] !== 255 || d[p] !== r || d[p + 1] !== g || d[p + 2] !== b) continue;
      const sx = x + ox, sy = y + oy;
      if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
      const q = at(sx, sy);
      if (d[q + 3] !== 255) continue;
      const c = (d[q]! << 16) | (d[q + 1]! << 8) | d[q + 2]!;
      votes.set(c, (votes.get(c) ?? 0) + 1);
    }
  }
  let best = sky, n = 0;
  for (const [c, v] of votes) if (v > n) { best = c; n = v; }
  return best;
}

/** 1x sheet rects of the CoinMc frames drawn from `sheetId`. */
export function coinRects(clips: Record<string, { frames: { layers: { sheet: number; srcX: number; srcY: number; w: number; h: number }[] }[] }>, sheetId: number): PixRect[] {
  const c = clips['CoinMc'];
  if (!c) return [];
  const seen = new Set<string>(), out: PixRect[] = [];
  for (const f of c.frames) for (const l of f.layers) {
    if (l.sheet !== sheetId) continue;
    const rc = { x: Math.round(l.srcX / 2), y: Math.round(l.srcY / 2), w: Math.round(Math.abs(l.w) / 2), h: Math.round(Math.abs(l.h) / 2) };
    const k = `${rc.x},${rc.y}`;
    if (!seen.has(k)) { seen.add(k); out.push(rc); }
  }
  return out;
}
