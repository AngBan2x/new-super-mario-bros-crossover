/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { assets } from './assets';
import { DecodedRgbaImage } from './pngDecode';
import {
  applyGameBoyPaletteToBuffer,
  getFontPalettePair,
  PALETTE_TYPE_INTERFACE,
  PaletteColorPair,
  ParsedPaletteSheet,
} from './paletteSheet';

export type BitmapFontKind = 'menu' | 'hud' | 'score';

export const FONT_MENU_TYPE_NORMAL = 0;
export const FONT_MENU_TYPE_SELECTED = 1;
export const FONT_MENU_TYPE_DISABLED = 2;
export const FONT_MENU_TYPE_CREDITS = 3;

export const FONT_HUD_TYPE_NORMAL = 0;
export const FONT_HUD_TYPE_OUTLINE = 1;

export const FONT_SCORE_TYPE_NORMAL = 0;

const SPACE_BTW_LINES = 24;

const MENU_CHARS = [
  ' ', '!', '"', '#', '$', '%', '&', "'", '(', ')', '*', '+', ',', '-',
  '.', '/', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ':', ';',
  '<', '=', '>', '?', '@', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I',
  'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W',
  'X', 'Y', 'Z', '[', '\\', ']', '^', '_', '`', 'a', 'b', 'c', 'd', 'e',
  'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's',
  't', 'u', 'v', 'w', 'x', 'y', 'z', '{', '|', '}',
];

const HUD_CHARS = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B',
  'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N',
  'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  ' ', '*', '-', '.', ':', '!', '?', "'",
];

const SCORE_CHARS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

const CHAR_INDEX_MAPS: Record<BitmapFontKind, Record<string, number>> = {
  menu: (() => {
    const map: Record<string, number> = {};
    MENU_CHARS.forEach((ch, idx) => {
      map[ch] = idx;
    });
    return map;
  })(),
  hud: (() => {
    const map: Record<string, number> = {};
    HUD_CHARS.forEach((ch, idx) => {
      map[ch] = idx;
      const lower = ch.toLowerCase();
      if (lower !== ch) map[lower] = idx;
    });
    return map;
  })(),
  score: (() => {
    const map: Record<string, number> = {};
    SCORE_CHARS.forEach((ch, idx) => {
      map[ch] = idx;
    });
    return map;
  })(),
};

const FONT_CLIP_NAME: Record<BitmapFontKind, string> = {
  menu: 'FontCharMenu',
  hud: 'FontCharHud',
  score: 'FontCharScore',
};

const FONT_ITEM_NUM: Record<BitmapFontKind, number> = {
  menu: 2,
  hud: 3,
  score: 5,
};

interface CachedFontSheet {
  canvas: HTMLCanvasElement;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  mainColor: number;
  secondColor: number;
}

const fontSheetCache = new Map<string, CachedFontSheet>();
const glyphMetricsCache = new Map<string, { boundsX: number; boundsW: number }>();

function applyFontPairToOutputColors(
  pair: PaletteColorPair,
  gameBoyFilter: boolean
): { lut: Map<number, [number, number, number, number]>; mainColor: number; secondColor: number } {
  const outCopy = new Uint8ClampedArray(pair.outColors.length * 4);
  for (let i = 0; i < pair.outColors.length; i++) {
    const c = pair.outColors[i];
    outCopy[i * 4] = (c >> 16) & 255;
    outCopy[i * 4 + 1] = (c >> 8) & 255;
    outCopy[i * 4 + 2] = c & 255;
    outCopy[i * 4 + 3] = (c >>> 24) & 255;
  }
  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(outCopy);
  }

  const lut = new Map<number, [number, number, number, number]>();
  const len = Math.min(pair.inColors.length, pair.outColors.length);
  let mainColor = 0xffffffff;
  let secondColor = 0xffffffff;

  for (let i = 0; i < len; i++) {
    const inCol = pair.inColors[i];
    const r = outCopy[i * 4];
    const g = outCopy[i * 4 + 1];
    const b = outCopy[i * 4 + 2];
    const a = outCopy[i * 4 + 3];
    const outArgb = ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
    if (i === 0) mainColor = outArgb;
    if (i === 1) secondColor = outArgb;
    if (inCol !== 0 && a !== 0) {
      lut.set(inCol & 0xffffff, [r, g, b, a]);
    }
  }
  if (len === 1) secondColor = mainColor;

  return { lut, mainColor, secondColor };
}

function getFontSheet(
  font: BitmapFontKind,
  type: number,
  effectiveInterfaceSkin: number,
  gameBoyFilter: boolean
): CachedFontSheet | null {
  let activeSkin = effectiveInterfaceSkin;
  let rawImg = assets.getRawInterfacePngSync(activeSkin);
  if (!rawImg) {
    assets.preloadInterfaceSkin(activeSkin);
    if (activeSkin !== 0) {
      rawImg = assets.getRawInterfacePngSync(0);
      if (rawImg) activeSkin = 0;
    }
    if (!rawImg) return null;
  }

  const palSheet: ParsedPaletteSheet | null = assets.getParsedMainPaletteSync(activeSkin);
  const itemNum = FONT_ITEM_NUM[font];
  const pair = palSheet
    ? getFontPalettePair(palSheet, itemNum, 1, type + 1, PALETTE_TYPE_INTERFACE)
    : null;

  const cacheKey = `${font}|t${type}|s${activeSkin}|gb${gameBoyFilter ? 1 : 0}|p${pair ? 1 : 0}`;
  const cached = fontSheetCache.get(cacheKey);
  if (cached) return cached;

  // Font regions sit inside y=0..72 of InterfaceNNN (height <= 72 covers all 3 font strips)
  const cropH = Math.min(rawImg.height, 74);
  const cropW = rawImg.width;
  const out = new Uint8ClampedArray(cropW * cropH * 4);
  out.set(rawImg.data.subarray(0, cropW * cropH * 4));

  let mainColor = 0xfffcfcfc;
  let secondColor = 0xff000000;

  if (pair) {
    const mapped = applyFontPairToOutputColors(pair, gameBoyFilter);
    mainColor = mapped.mainColor;
    secondColor = mapped.secondColor;
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] === 0) continue;
      const rgb = (out[i] << 16) | (out[i + 1] << 8) | out[i + 2];
      const rep = mapped.lut.get(rgb);
      if (rep) {
        out[i] = rep[0];
        out[i + 1] = rep[1];
        out[i + 2] = rep[2];
        out[i + 3] = rep[3];
      }
    }
    if (gameBoyFilter) {
      applyGameBoyPaletteToBuffer(out);
    }
  } else if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(out);
  }

  // Strip 1px #6F3198 (Palette.COLOR_FRAME) grid dividers so sub-pixel scaling
  // can never bleed purple halos around bitmap font glyphs.
  for (let i = 0; i < out.length; i += 4) {
    if (out[i] === 111 && out[i + 1] === 49 && out[i + 2] === 152) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    }
  }

  let canvas: HTMLCanvasElement;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = cropW;
    canvas.height = cropH;
    const cctx = canvas.getContext('2d');
    if (cctx) {
      const imgData = new ImageData(new Uint8ClampedArray(out), cropW, cropH);
      cctx.putImageData(imgData, 0, 0);
    }
  } else {
    canvas = {} as HTMLCanvasElement;
  }

  const entry: CachedFontSheet = {
    canvas,
    rgba: out,
    width: cropW,
    height: cropH,
    mainColor,
    secondColor,
  };
  if (fontSheetCache.size > 64) {
    const first = fontSheetCache.keys().next().value;
    if (first) fontSheetCache.delete(first);
  }
  fontSheetCache.set(cacheKey, entry);
  return entry;
}

function getColorBoundsX(
  sheet: DecodedRgbaImage | CachedFontSheet,
  ux: number,
  uy: number,
  uw: number,
  uh: number,
  targetArgb: number
): { minX: number; maxX: number } | null {
  let minX = uw;
  let maxX = -1;
  const rgba = 'rgba' in sheet ? sheet.rgba : sheet.data;
  const sw = sheet.width;
  const tR = (targetArgb >> 16) & 255;
  const tG = (targetArgb >> 8) & 255;
  const tB = targetArgb & 255;
  const tA = (targetArgb >>> 24) & 255;

  for (let dy = 0; dy < uh; dy++) {
    const rowBase = ((uy + dy) * sw + ux) * 4;
    for (let dx = 0; dx < uw; dx++) {
      const idx = rowBase + dx * 4;
      if (rgba[idx + 3] === tA && rgba[idx] === tR && rgba[idx + 1] === tG && rgba[idx + 2] === tB) {
        if (dx < minX) minX = dx;
        if (dx > maxX) maxX = dx;
      }
    }
  }
  if (maxX < minX) return null;
  return { minX, maxX };
}

function getGlyphTightBounds(
  cachePrefix: string,
  sheet: CachedFontSheet,
  ux: number,
  uy: number,
  uw: number,
  uh: number,
  interfaceSkin: number
): { boundsX: number; boundsW: number } {
  const key = `${cachePrefix}|${ux},${uy},${uw},${uh}`;
  const cached = glyphMetricsCache.get(key);
  if (cached) return cached;

  let b1 = getColorBoundsX(sheet, ux, uy, uw, uh, sheet.mainColor);
  if (interfaceSkin === 4 || interfaceSkin === 6) {
    const b2 = getColorBoundsX(sheet, ux, uy, uw, uh, sheet.secondColor);
    if (b2) {
      b1 = b1
        ? { minX: Math.min(b1.minX, b2.minX), maxX: Math.max(b1.maxX, b2.maxX) }
        : b2;
    }
  }

  let res: { boundsX: number; boundsW: number };
  if (b1) {
    res = { boundsX: b1.minX, boundsW: b1.maxX - b1.minX + 1 };
  } else {
    res = { boundsX: 0, boundsW: 0 };
  }
  glyphMetricsCache.set(key, res);
  return res;
}

export interface PositionedGlyph {
  char: string;
  x: number;
  y: number;
  uv: [number, number, number, number];
  visible: boolean;
}

export interface BitmapTextLayout {
  glyphs: PositionedGlyph[];
  width: number;
  height: number;
  cellHeight: number;
  sheet: CachedFontSheet | null;
}

/**
 * Pure TypeScript port of AS3 `TextFieldContainer.as` + `FontChar.as` proportional layout engine.
 */
export function layoutBitmapText(opts: {
  text: string;
  font: BitmapFontKind;
  type?: number;
  interfaceSkin: number;
  gameBoyFilter?: boolean;
  multiline?: boolean;
  textBlockWidth?: number;
  center?: boolean;
}): BitmapTextLayout {
  const type = opts.type ?? 0;
  const effectiveSkin = opts.interfaceSkin;
  const clip = assets.getClip(FONT_CLIP_NAME[opts.font]);
  const charMap = CHAR_INDEX_MAPS[opts.font];
  const sheet = getFontSheet(opts.font, type, effectiveSkin, Boolean(opts.gameBoyFilter));
  const cellHeight = opts.font === 'menu' ? 16 : opts.font === 'hud' ? 18 : 20;

  if (!clip || clip.frames.length === 0) {
    return { glyphs: [], width: 0, height: cellHeight, cellHeight, sheet };
  }

  const rawText = (opts.text ?? '').replace(/\r\n/g, '\n');
  const glyphs: PositionedGlyph[] = [];
  let curWord: PositionedGlyph[] = [];
  let currentLine = 0;
  let escapeChar = false;
  let prevVisibleGlyph: PositionedGlyph | null = null;
  const sheetKey = `${opts.font}|t${type}|s${effectiveSkin}|gb${opts.gameBoyFilter ? 1 : 0}`;

  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i];

    if (escapeChar) {
      escapeChar = false;
      if (ch === 'n') {
        currentLine += SPACE_BTW_LINES;
        if (curWord.length > 0) {
          const firstX = curWord[0].x;
          for (const g of curWord) {
            g.x -= firstX;
            g.y = currentLine;
          }
        }
      }
      continue;
    }

    if (ch === '\n') {
      curWord = [];
      currentLine += SPACE_BTW_LINES;
      prevVisibleGlyph = null;
      continue;
    }

    if (ch === '\\' && rawText[i + 1] === 'n') {
      curWord = [];
      escapeChar = true;
      continue;
    }

    const mappedIdx = charMap[ch] ?? charMap[' '] ?? 0;
    const frame = clip.frames[Math.max(0, Math.min(clip.frames.length - 1, mappedIdx))];
    const uv: [number, number, number, number] = frame?.layers?.[0]?.uv || [0, 0, 8, 8];

    const glyph: PositionedGlyph = {
      char: ch,
      x: 0,
      y: currentLine,
      uv,
      visible: ch !== ' ',
    };

    if (ch === ' ') {
      curWord = [];
    } else {
      curWord.push(glyph);
    }

    if (prevVisibleGlyph) {
      let lastWidth = 10;
      let xOfs = 0;
      if (sheet && prevVisibleGlyph.char !== ' ') {
        const bounds = getGlyphTightBounds(
          sheetKey,
          sheet,
          prevVisibleGlyph.uv[0],
          prevVisibleGlyph.uv[1],
          prevVisibleGlyph.uv[2],
          prevVisibleGlyph.uv[3],
          effectiveSkin
        );
        lastWidth = bounds.boundsW * 2;
        xOfs = bounds.boundsX * 2;
        if (lastWidth === 0) lastWidth = 10;
      } else if (prevVisibleGlyph.char !== ' ') {
        lastWidth = prevVisibleGlyph.uv[2] * 2 - 4;
      }
      if (prevVisibleGlyph.char === '"' || prevVisibleGlyph.char === '*' || prevVisibleGlyph.char === '-') {
        lastWidth += 2;
      }
      glyph.x = prevVisibleGlyph.x + lastWidth + xOfs;
      if (prevVisibleGlyph.y !== glyph.y) {
        glyph.x = 0;
      }
    }

    if (opts.multiline && opts.textBlockWidth && glyph.x > opts.textBlockWidth) {
      if (ch === ' ' && prevVisibleGlyph) {
        glyph.x = prevVisibleGlyph.x;
      } else if (curWord.length > 0 && curWord[0].x === 0) {
        currentLine += SPACE_BTW_LINES;
        glyph.x = 0;
        glyph.y = currentLine;
        curWord = [glyph];
      } else {
        currentLine += SPACE_BTW_LINES;
        if (curWord.length > 0) {
          const firstX = curWord[0].x;
          for (const g of curWord) {
            g.x -= firstX;
            g.y = currentLine;
          }
        }
      }
    }

    glyphs.push(glyph);
    prevVisibleGlyph = glyph;
  }

  let maxRight = 0;
  let maxY = 0;
  const lineBuckets = new Map<number, PositionedGlyph[]>();
  for (const g of glyphs) {
    const right = g.x + g.uv[2] * 2;
    if (right > maxRight) maxRight = right;
    if (g.y > maxY) maxY = g.y;
    const bucket = lineBuckets.get(g.y);
    if (bucket) bucket.push(g);
    else lineBuckets.set(g.y, [g]);
  }

  if (opts.center && lineBuckets.size > 0) {
    const totalW = maxRight;
    for (const vec of lineBuckets.values()) {
      let xMin = Number.MAX_VALUE;
      let xMax = Number.MIN_VALUE;
      for (const g of vec) {
        if (g.x < xMin) xMin = g.x;
        const gr = g.x + g.uv[2] * 2;
        if (gr > xMax) xMax = gr;
      }
      const dx = xMax - xMin;
      const shift = (totalW - dx) / 2 - xMin;
      for (const g of vec) {
        g.x += shift;
      }
    }
  }

  const height = glyphs.length === 0 ? 0 : maxY + cellHeight;
  return {
    glyphs,
    width: maxRight,
    height,
    cellHeight,
    sheet,
  };
}

export function drawBitmapTextLayout(
  ctx: CanvasRenderingContext2D,
  layout: BitmapTextLayout,
  x: number,
  y: number,
  align: 'left' | 'center' | 'right' = 'left'
): void {
  const drawX =
    align === 'center'
      ? Math.round(x - layout.width / 2)
      : align === 'right'
        ? Math.round(x - layout.width)
        : Math.round(x);
  const drawY = Math.round(y);

  if (!layout.sheet) {
    return;
  }

  ctx.imageSmoothingEnabled = false;
  const srcCanvas = layout.sheet.canvas;
  for (const g of layout.glyphs) {
    if (!g.visible) continue;
    const [ux, uy, uw, uh] = g.uv;
    if (ux + uw > layout.sheet.width || uy + uh > layout.sheet.height) continue;
    ctx.drawImage(
      srcCanvas,
      ux,
      uy,
      uw,
      uh,
      drawX + Math.round(g.x),
      drawY + Math.round(g.y),
      uw * 2,
      uh * 2
    );
  }
}

export function drawBitmapText(
  ctx: CanvasRenderingContext2D,
  opts: {
    text: string;
    x: number;
    y: number;
    font: BitmapFontKind;
    type?: number;
    interfaceSkin: number;
    gameBoyFilter?: boolean;
    multiline?: boolean;
    textBlockWidth?: number;
    center?: boolean;
    align?: 'left' | 'center' | 'right';
  }
): BitmapTextLayout {
  const layout = layoutBitmapText({
    text: opts.text,
    font: opts.font,
    type: opts.type,
    interfaceSkin: opts.interfaceSkin,
    gameBoyFilter: opts.gameBoyFilter,
    multiline: opts.multiline,
    textBlockWidth: opts.textBlockWidth,
    center: opts.center ?? opts.align === 'center',
  });
  drawBitmapTextLayout(ctx, layout, opts.x, opts.y, opts.align ?? 'left');
  return layout;
}
