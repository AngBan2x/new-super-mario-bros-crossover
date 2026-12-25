/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import recolorRectsJson from '../data/recolorRects.json';
import { DecodedRgbaImage } from './pngDecode';

export const PALETTE_TYPE_MAP = 0;
export const PALETTE_TYPE_ENEMY = 1;
export const PALETTE_TYPE_INTERFACE = 2;
export const PALETTE_TYPE_CHARACTER = 3;

export const TYPE_WIDTH = 21;
export const TYPE_COL_WIDTH = 1;
export const THEME_BORDER = 1;
export const SET_HEIGHT = 99;
export const SPACE_BTW_SETS = 1;
export const NUM_ITEMS_PER_SET = 99;
export const ITEM_NUM_MAP_REG_START = 40;

export const COLOR_STANDARD_PALETTE = 0xffff00ff; // magenta
export const COLOR_NEW_REGULAR_PALETTE = 0xffffff00; // yellow
export const COLOR_NEW_ROW = 0xffff0000; // red
export const COLOR_NEW_FLASH_PALETTE = 0xff00ff00; // green
export const COLOR_ANIM_FRAME_DELAY = 0xff00ffff; // turquoise

export interface RecolorItemSpec {
  name: string;
  rects: Array<[number, number, number, number]>;
  recolor: boolean;
}

export interface RecolorRectsData {
  themeRects: Record<string, [number, number, number, number]>;
  map: Record<string, RecolorItemSpec>;
  enemy: Record<string, RecolorItemSpec>;
  interface: Record<string, RecolorItemSpec>;
  character: Record<string, Record<string, RecolorItemSpec>>;
}

export const RECOLOR_RECTS = recolorRectsJson as unknown as RecolorRectsData;

export type MainCategory = 'map' | 'theme' | 'enemy' | 'interface';

export interface PaletteColorPair {
  inColors: number[]; // ARGB uint32 (excluding marker at col 0)
  outColors: number[]; // ARGB uint32 (excluding marker at col 0)
  inRowMarker: number;
  outRowMarker: number;
}

export interface ParsedPaletteSheet {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  isMain: boolean;
  numTypesPerTheme: number;
  themeBlockWidth: number;
  numThemes: number;
  numSets: number;
}

function readArgb32(buf: Uint8ClampedArray, width: number, height: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  const i = (y * width + x) * 4;
  const a = buf[i + 3];
  if (a === 0) return 0;
  return ((a << 24) | (buf[i] << 16) | (buf[i + 1] << 8) | buf[i + 2]) >>> 0;
}

/**
 * Parse a `bmd_palette_NNN.png` (main) or `bmd_<char>_palette.png` (character)
 * matching AS3 `PaletteSheet.as` grid layout identically.
 */
export function parsePaletteSheet(
  img: DecodedRgbaImage,
  isMain: boolean
): ParsedPaletteSheet {
  const numTypesPerTheme = isMain ? 3 : 1;
  const themeBlockWidth =
    numTypesPerTheme * TYPE_WIDTH + numTypesPerTheme * TYPE_COL_WIDTH + THEME_BORDER * 2;
  const numThemes = Math.max(1, Math.round(img.width / themeBlockWidth));
  const numSets = Math.max(1, Math.round(img.height / (SET_HEIGHT + SPACE_BTW_SETS)));

  return {
    width: img.width,
    height: img.height,
    data: img.data,
    isMain,
    numTypesPerTheme,
    themeBlockWidth,
    numThemes,
    numSets,
  };
}

/**
 * Exact `PaletteSheet.getXPos(col, themeType)` and `y = itemNum + 100 * row`.
 */
export function getPaletteCellOrigin(
  sheet: ParsedPaletteSheet,
  col: number,
  row: number,
  themeType = 0,
  itemNum = 1
): { x: number; y: number } {
  const usableType = !sheet.isMain || themeType === PALETTE_TYPE_CHARACTER ? 0 : themeType;
  const colOfs = col === 0 ? 1 : col * sheet.themeBlockWidth + 1;
  const typeOfs = usableType * TYPE_WIDTH + (usableType * TYPE_COL_WIDTH + 1);
  return {
    x: colOfs + typeOfs,
    y: itemNum + (SET_HEIGHT + SPACE_BTW_SETS) * row,
  };
}

/**
 * Extract one palette strip `[marker, c1, c2, ...]` from `(col, row, themeType, itemNum)`.
 * Honors `Palette.getNewColorsEnd()` secondary magenta marker in standard rows.
 */
export function readPaletteStrip(
  sheet: ParsedPaletteSheet,
  itemNum: number,
  row: number,
  col: number,
  themeType = 0
): { marker: number; colors: number[]; colorsEnd: number } | null {
  if (col < 0 || col >= sheet.numThemes || row < 0 || row >= sheet.numSets) return null;
  if (itemNum < 0 || itemNum > NUM_ITEMS_PER_SET) return null;

  const { x, y } = getPaletteCellOrigin(sheet, col, row, themeType, itemNum);
  const marker = readArgb32(sheet.data, sheet.width, sheet.height, x, y);
  if (marker === 0) return null;

  const colors: number[] = [];
  let colorsEnd = TYPE_WIDTH - 1;
  for (let i = 1; i < TYPE_WIDTH; i++) {
    const px = readArgb32(sheet.data, sheet.width, sheet.height, x + i, y);
    if (px === 0) {
      colorsEnd = i - 1;
      break;
    }
    if (marker === COLOR_STANDARD_PALETTE && px === COLOR_STANDARD_PALETTE) {
      colorsEnd = i - 1;
      break;
    }
    colors.push(px);
  }
  return { marker, colors, colorsEnd };
}

/**
 * Exact AS3 `PaletteSheet.getMapThemePalette(itemNum, setNum, themeNum)` (`1 <= itemNum < 40`):
 * source strip is `(col=themeNum, row=0)`, target strip is `(col=themeNum, row=setNum)`.
 */
export function getMapThemePalettePair(
  sheet: ParsedPaletteSheet,
  itemNum: number,
  setNum: number,
  themeNum: number
): PaletteColorPair | null {
  if (itemNum < 1 || itemNum >= ITEM_NUM_MAP_REG_START) return null;
  if (setNum <= 1 && themeNum <= 0) return null;

  const src = readPaletteStrip(sheet, itemNum, 0, themeNum, PALETTE_TYPE_MAP);
  const dst = readPaletteStrip(sheet, itemNum, setNum, themeNum, PALETTE_TYPE_MAP);
  if (!src || !dst) return null;
  if (dst.marker !== COLOR_NEW_ROW && dst.marker !== COLOR_NEW_REGULAR_PALETTE) {
    return null;
  }
  return {
    inColors: src.colors.slice(0, src.colorsEnd),
    outColors: dst.colors,
    inRowMarker: src.marker,
    outRowMarker: dst.marker,
  };
}

/**
 * Exact AS3 `PaletteSheet.getInOutPalette(itemNum, setNum, themeNum, themeType)`:
 * For main sheets (excluding map theme items < 40), source strip is `(col=0, row=0)`.
 * For character sheets, source strip is `(col=0, row=skinNum)` and target is `(col=variantCol, row=skinNum)`.
 */
export function getInOutPalettePair(
  sheet: ParsedPaletteSheet,
  itemNum: number,
  row: number,
  col: number,
  themeType = 0
): PaletteColorPair | null {
  if (sheet.isMain && themeType === PALETTE_TYPE_MAP && itemNum < ITEM_NUM_MAP_REG_START) {
    return getMapThemePalettePair(sheet, itemNum, row, col);
  }

  const srcRow = sheet.isMain ? 0 : row;
  const src = readPaletteStrip(sheet, itemNum, srcRow, 0, themeType);
  const dst = readPaletteStrip(sheet, itemNum, row, col, themeType);
  if (!src || !dst) return null;
  if (
    dst.marker !== COLOR_NEW_ROW &&
    dst.marker !== COLOR_NEW_REGULAR_PALETTE &&
    dst.marker !== COLOR_NEW_FLASH_PALETTE
  ) {
    return null;
  }

  return {
    inColors: src.colors.slice(0, src.colorsEnd),
    outColors: dst.colors,
    inRowMarker: src.marker,
    outRowMarker: dst.marker,
  };
}

/**
 * Exact AS3 `PaletteSheet.getPaletteFromRow(itemNum, row, themeType, true)` used by bitmap fonts:
 * compares column 0 (standard colors) against column `colIdx` (`type + 1`) on the same row.
 */
export function getFontPalettePair(
  sheet: ParsedPaletteSheet,
  itemNum: number,
  row: number,
  colIdx: number,
  themeType = PALETTE_TYPE_INTERFACE
): PaletteColorPair | null {
  if (colIdx <= 0) return null;
  const srcRow = themeType === PALETTE_TYPE_CHARACTER || !sheet.isMain ? row : 0;
  const src = readPaletteStrip(sheet, itemNum, srcRow, 0, themeType);
  const dst = readPaletteStrip(sheet, itemNum, row, colIdx, themeType);
  if (!src || !dst) return null;
  return {
    inColors: src.colors.slice(0, src.colorsEnd),
    outColors: dst.colors,
    inRowMarker: src.marker,
    outRowMarker: dst.marker,
  };
}

/**
 * Port of AS3 `GraphicsManager.getFrameDelay(palette)`:
 * reads row-0 turquoise (`0xff00ffff`) delay marker columns for animated HUD/tile items.
 */
export function readAnimStartFrameDelay(
  sheet: ParsedPaletteSheet | null,
  itemNum: number,
  themeType = PALETTE_TYPE_INTERFACE
): number {
  if (!sheet) return 0;
  for (let col = 0; col < sheet.numThemes; col++) {
    const strip = readPaletteStrip(sheet, itemNum, 0, col, themeType);
    if (strip && strip.marker === COLOR_ANIM_FRAME_DELAY) {
      return Math.max(0, strip.colorsEnd);
    }
  }
  return 0;
}

/**
 * Sample AS3 `GraphicsManager.MESSAGE_BOX_BG_COLOR_PNT = (219, 84)` from an `InterfaceNNN` sheet.
 */
export function readInterfaceBgColor(img: DecodedRgbaImage | null, interfaceSkin: number, gameBoyFilter = false): string {
  if (interfaceSkin === 7) return 'rgba(0,0,0,0)';
  if (!img) return '#c84c0c';
  const argb = readArgb32(img.data, img.width, img.height, 219, 84);
  if (argb === 0) return 'rgba(0,0,0,0)';
  let r = (argb >> 16) & 255;
  let g = (argb >> 8) & 255;
  let b = argb & 255;
  if (gameBoyFilter) {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 64) {
      r = 0x1f; g = 0x1f; b = 0x1f;
    } else if (lum < 128) {
      r = 0x4d; g = 0x53; b = 0x3c;
    } else if (lum < 192) {
      r = 0x8b; g = 0x95; b = 0x6d;
    } else {
      r = 0xc4; g = 0xcf; b = 0xa1;
    }
  }
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Apply AS3 `GraphicsManager.drawItems(TYPE_THEME)` copyPixels followed by
 * `recolorItems` on items `1..39` using `getMapThemePalettePair`.
 * Copies the active `themeRects[themeNum]` region cleanly into `themeRects["1"]` (`[1,7,220,237]`)
 * so UV coordinates in `GroundTheme`, `SceneryTheme`, `Platform`, `BowserBridge` work at 1:1 without UV shifting.
 */
export function buildThemeWorkingBuffer(
  srcThemeImg: DecodedRgbaImage,
  paletteSheet: ParsedPaletteSheet | null,
  themeNum: number,
  setNum: number,
  gameBoyFilter = false
): DecodedRgbaImage {
  const w = srcThemeImg.width;
  const h = srcThemeImg.height;
  const out = new Uint8ClampedArray(w * h * 4);
  out.set(srcThemeImg.data);

  const dstRect = RECOLOR_RECTS.themeRects['1'] || [1, 7, 220, 237];
  const srcRect = RECOLOR_RECTS.themeRects[String(themeNum)] || dstRect;

  if (themeNum !== 1 && srcRect) {
    const [sx0, sy0, sw, sh] = srcRect;
    const [dx0, dy0, dw, dh] = dstRect;
    const copyW = Math.min(sw, dw, w - sx0, w - dx0);
    const copyH = Math.min(sh, dh, h - sy0, h - dy0);
    for (let ry = 0; ry < copyH; ry++) {
      const sRow = ((sy0 + ry) * w + sx0) * 4;
      const dRow = ((dy0 + ry) * w + dx0) * 4;
      out.set(srcThemeImg.data.subarray(sRow, sRow + copyW * 4), dRow);
    }
  }

  if (paletteSheet) {
    for (let itemNum = 1; itemNum < ITEM_NUM_MAP_REG_START; itemNum++) {
      const spec = RECOLOR_RECTS.map[String(itemNum)];
      if (!spec || !spec.recolor) continue;
      const pair = getMapThemePalettePair(paletteSheet, itemNum, setNum, themeNum);
      if (!pair) continue;
      applyColorPairToRects(out, w, h, pair, spec.rects);
    }
  }

  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(out);
  }

  return { width: w, height: h, data: out };
}

/**
 * Apply AS3 `GraphicsManager.recolorItems()` to `map` (`40..`), `enemy` (`1..`), or `interface` (`1..`)
 * buffers, strictly scoped to each item's `rects` (skipping `recolor === false`).
 */
export function buildMainWorkingBuffer(
  srcImg: DecodedRgbaImage,
  category: 'map' | 'enemy' | 'interface',
  paletteSheet: ParsedPaletteSheet | null,
  themeNum: number,
  setNum: number,
  gameBoyFilter = false
): DecodedRgbaImage {
  const w = srcImg.width;
  const h = srcImg.height;
  const out = new Uint8ClampedArray(w * h * 4);
  out.set(srcImg.data);

  if (paletteSheet) {
    const table = RECOLOR_RECTS[category];
    const themeType =
      category === 'enemy'
        ? PALETTE_TYPE_ENEMY
        : category === 'interface'
          ? PALETTE_TYPE_INTERFACE
          : PALETTE_TYPE_MAP;
    const minItem = category === 'map' ? ITEM_NUM_MAP_REG_START : 1;

    for (const [key, spec] of Object.entries(table)) {
      const itemNum = Number(key);
      if (!Number.isFinite(itemNum) || itemNum < minItem) continue;
      if (!spec.recolor) continue;
      const pair = getInOutPalettePair(paletteSheet, itemNum, setNum, themeNum, themeType);
      if (!pair) continue;
      applyColorPairToRects(out, w, h, pair, spec.rects);
    }
  }

  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(out);
  }

  return { width: w, height: h, data: out };
}

const CHAR_SUIT_ITEMS: Record<string, number[]> = {
  mario: [1, 4],
  luigi: [1, 4],
  link: [1, 6],
  samus: [1, 5],
  megaMan: [1, 6, 7],
  bass: [1, 6, 7],
  simon: [1],
  bill: [1],
  ryu: [1],
  sophia: [1],
};

export interface CharFlashSpec {
  itemNum: number;
  col: number;
}

/**
 * Apply AS3 `GraphicsManager.recolorCharacterSheet()` scoped to `recolorRects.character[charKey]`,
 * plus optional layered `Character.flash()` / `SophiaBullet` palette override over the active suit.
 */
export function buildCharWorkingBuffer(
  srcImg: DecodedRgbaImage,
  charKey: string,
  paletteSheet: ParsedPaletteSheet | null,
  skinNum: number,
  variantCol: number,
  itemFilter?: number[],
  gameBoyFilter = false,
  flash?: CharFlashSpec | null
): DecodedRgbaImage {
  const w = srcImg.width;
  const h = srcImg.height;
  const out = new Uint8ClampedArray(w * h * 4);
  out.set(srcImg.data);

  const charSpecs = RECOLOR_RECTS.character[charKey];
  if (paletteSheet && charSpecs && variantCol > 0) {
    const suitItems = itemFilter ?? CHAR_SUIT_ITEMS[charKey];
    for (const [key, spec] of Object.entries(charSpecs)) {
      const itemNum = Number(key);
      if (suitItems && !suitItems.includes(itemNum)) continue;
      if (!spec.recolor) continue;
      const pair = getInOutPalettePair(paletteSheet, itemNum, skinNum, variantCol, PALETTE_TYPE_CHARACTER);
      if (!pair) continue;
      applyColorPairToRects(out, w, h, pair, spec.rects);
    }
  }

  if (paletteSheet && charSpecs && flash && flash.itemNum > 0 && flash.col > 0) {
    if (flash.itemNum === 8 && charSpecs['8']?.recolor) {
      const pair = getInOutPalettePair(paletteSheet, 8, skinNum, flash.col, PALETTE_TYPE_CHARACTER);
      if (pair) {
        applyColorPairToRects(out, w, h, pair, charSpecs['8'].rects);
      }
    } else if (charSpecs['1']?.recolor) {
      const suitCol = variantCol > 0 ? variantCol : 0;
      const srcStrip =
        readPaletteStrip(paletteSheet, 1, skinNum, suitCol, PALETTE_TYPE_CHARACTER) ??
        readPaletteStrip(paletteSheet, 1, skinNum, 0, PALETTE_TYPE_CHARACTER);
      let dstStrip = readPaletteStrip(paletteSheet, flash.itemNum, skinNum, flash.col, PALETTE_TYPE_CHARACTER);
      if ((!dstStrip || dstStrip.colors.length === 0) && flash.itemNum === 3) {
        dstStrip = readPaletteStrip(paletteSheet, 2, skinNum, flash.col, PALETTE_TYPE_CHARACTER);
      }
      if (srcStrip && dstStrip && dstStrip.colors.length > 0) {
        let outColors = dstStrip.colors;
        let outMarker = dstStrip.marker;
        if (dstStrip.colors[0] === COLOR_STANDARD_PALETTE) {
          const stdStrip = readPaletteStrip(paletteSheet, 1, skinNum, 0, PALETTE_TYPE_CHARACTER);
          if (stdStrip && stdStrip.colors.length > 0) {
            outColors = stdStrip.colors.slice(0, stdStrip.colorsEnd);
            outMarker = stdStrip.marker;
          } else {
            outColors = [];
          }
        }
        if (outColors.length > 0) {
          applyColorPairToRects(
            out,
            w,
            h,
            {
              inColors: srcStrip.colors.slice(0, srcStrip.colorsEnd),
              outColors,
              inRowMarker: srcStrip.marker,
              outRowMarker: outMarker,
            },
            charSpecs['1'].rects
          );
        }
      }
    }
  }

  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(out);
  }

  return { width: w, height: h, data: out };
}

/**
 * Recolor pixels strictly within the given rectangles, comparing against a single-pass map.
 */
export function applyColorPairToRects(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  pair: PaletteColorPair,
  rects: Array<[number, number, number, number]>
): void {
  // CustomMovieClip.recolorBmps: col 1 == COLOR_STANDARD_PALETTE (#ff00ff) means keep current colors
  if (pair.outColors.length > 0 && pair.outColors[0] === COLOR_STANDARD_PALETTE) {
    return;
  }
  const lut = new Map<number, [number, number, number]>();
  const len = Math.min(pair.inColors.length, pair.outColors.length);
  for (let i = 0; i < len; i++) {
    const inCol = pair.inColors[i];
    const outCol = pair.outColors[i];
    if (inCol === 0 || outCol === 0 || inCol === outCol) continue;
    lut.set(inCol & 0xffffff, [(outCol >> 16) & 255, (outCol >> 8) & 255, outCol & 255]);
  }
  if (lut.size === 0) return;

  for (const [rx, ry, rw, rh] of rects) {
    const x0 = Math.max(0, rx);
    const y0 = Math.max(0, ry);
    const x1 = Math.min(width, rx + rw);
    const y1 = Math.min(height, ry + rh);
    for (let y = y0; y < y1; y++) {
      let idx = (y * width + x0) * 4;
      for (let x = x0; x < x1; x++) {
        if (rgba[idx + 3] !== 0) {
          const rgb = (rgba[idx] << 16) | (rgba[idx + 1] << 8) | rgba[idx + 2];
          const rep = lut.get(rgb);
          if (rep) {
            rgba[idx] = rep[0];
            rgba[idx + 1] = rep[1];
            rgba[idx + 2] = rep[2];
          }
        }
        idx += 4;
      }
    }
  }
}

/**
 * AS3 `Palette.as` / `GraphicsManager.as` classic DMG Game Boy 4-shade quantization
 * (`LUM_MULT = 63.75` thresholds -> `0x1F1F1F, 0x4D533C, 0x8B956D, 0xC4CFA1`).
 */
export function applyGameBoyPaletteToBuffer(rgba: Uint8ClampedArray): void {
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    if (lum < 64) {
      rgba[i] = 0x1f;
      rgba[i + 1] = 0x1f;
      rgba[i + 2] = 0x1f;
    } else if (lum < 128) {
      rgba[i] = 0x4d;
      rgba[i + 1] = 0x53;
      rgba[i + 2] = 0x3c;
    } else if (lum < 192) {
      rgba[i] = 0x8b;
      rgba[i + 1] = 0x95;
      rgba[i + 2] = 0x6d;
    } else {
      rgba[i] = 0xc4;
      rgba[i + 1] = 0xcf;
      rgba[i + 2] = 0xa1;
    }
  }
}

export const DEFAULT_ICE_PALETTE_RGB: [
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
] = [
  [203, 237, 254],
  [60, 190, 254],
  [32, 56, 238],
  [14, 25, 105],
];

/**
 * Reads AS3 `StatFxFreeze.colorFrozen()` palette (`palNumOvRd = 14`, `GB_PALETTE_OFFSET = -1` -> row 13, `GB_PAL_OBJ1 = 0`).
 */
export function readIcePaletteRgb(
  gbImg: DecodedRgbaImage | null | undefined
): [
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
] {
  if (!gbImg || gbImg.height <= 13 || gbImg.width < 4) {
    return DEFAULT_ICE_PALETTE_RGB;
  }
  const row = 13;
  const out: Array<[number, number, number]> = [];
  for (let col = 0; col < 4; col++) {
    const idx = (row * gbImg.width + col) * 4;
    if (gbImg.data[idx + 3] === 0) return DEFAULT_ICE_PALETTE_RGB;
    out.push([gbImg.data[idx], gbImg.data[idx + 1], gbImg.data[idx + 2]]);
  }
  return out as [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
}

/**
 * Quantizes opaque pixels using AS3 `GraphicsManager.BW_FILTER` luminance (`0.3086, 0.6094, 0.0820`)
 * and `LUM_MULT = 63.75` thresholds into the 4-shade `StatFxFreeze` ice palette (`gb_palettes.png` row 13).
 */
export function applyIcePaletteToBuffer(
  rgba: Uint8ClampedArray,
  gbImg?: DecodedRgbaImage | null,
  gameBoyFilter = false
): void {
  const [c0, c1, c2, c3] = readIcePaletteRgb(gbImg);
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const lum = 0.3086 * rgba[i] + 0.6094 * rgba[i + 1] + 0.082 * rgba[i + 2];
    const col = lum < 63.75 ? c3 : lum < 127.5 ? c2 : lum < 191.25 ? c1 : c0;
    rgba[i] = col[0];
    rgba[i + 1] = col[1];
    rgba[i + 2] = col[2];
  }
  if (gameBoyFilter) {
    applyGameBoyPaletteToBuffer(rgba);
  }
}
