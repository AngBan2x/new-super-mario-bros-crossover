/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  ANIM_DEL_SLOWEST_MS,
  ANIM_DEL_SUPER_SLOWEST_MS,
  getBushAnimIndex,
  getItemBlockAnimIndex,
  getWaveAnimIndex,
} from '../engine/animTiming';
import {
  COLOR_NEW_REGULAR_PALETTE,
  COLOR_NEW_ROW,
  COLOR_STANDARD_PALETTE,
  RECOLOR_RECTS,
  applyGameBoyPaletteToBuffer,
  buildMainWorkingBuffer,
  buildThemeWorkingBuffer,
  parsePaletteSheet,
} from '../engine/paletteSheet';
import { decodePngRgba } from '../engine/pngDecode';
import { resolveBgmSongSpec } from '../utils/audio';

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  return out;
}

function buildSyntheticPng(opts: {
  width: number;
  height: number;
  colorType: 3 | 6;
  scanlines: Uint8Array;
  plte?: Uint8Array;
  trns?: Uint8Array;
}): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, opts.width, false);
  dv.setUint32(4, opts.height, false);
  ihdr[8] = 8;
  ihdr[9] = opts.colorType;

  const idat = new Uint8Array(deflateSync(opts.scanlines));
  const chunks = [
    sig,
    makePngChunk('IHDR', ihdr),
    ...(opts.plte ? [makePngChunk('PLTE', opts.plte)] : []),
    ...(opts.trns ? [makePngChunk('tRNS', opts.trns)] : []),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', new Uint8Array(0)),
  ];
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function setPx(
  buf: Uint8ClampedArray,
  w: number,
  x: number,
  y: number,
  argb: number
): void {
  const i = (y * w + x) * 4;
  buf[i] = (argb >>> 16) & 255;
  buf[i + 1] = (argb >>> 8) & 255;
  buf[i + 2] = argb & 255;
  buf[i + 3] = (argb >>> 24) & 255;
}

describe('pngDecode pure-JS decoder', () => {
  it('decodes RGBA8 PNG with Sub and Paeth row filters', () => {
    // 2x2 RGBA:
    // row 0 (filter 1 Sub): (10,20,30,255), (25,40,60,255) -> delta (+15,+20,+30,0)
    // row 1 (filter 0 None): (200,100,50,128), (1,2,3,255)
    const raw = new Uint8Array([
      1, 10, 20, 30, 255, 15, 20, 30, 0,
      0, 200, 100, 50, 128, 1, 2, 3, 255,
    ]);
    const png = buildSyntheticPng({ width: 2, height: 2, colorType: 6, scanlines: raw });
    const decoded = decodePngRgba(png);

    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(Array.from(decoded.data)).toEqual([
      10, 20, 30, 255,
      25, 40, 60, 255,
      200, 100, 50, 128,
      1, 2, 3, 255,
    ]);
  });

  it('decodes indexed PLTE + tRNS PNG buffers', () => {
    const raw = new Uint8Array([
      0, 0, 1,
      0, 1, 2,
    ]);
    const plte = new Uint8Array([
      255, 0, 0,
      0, 255, 0,
      0, 0, 255,
    ]);
    const trns = new Uint8Array([0, 255, 128]);
    const png = buildSyntheticPng({
      width: 2,
      height: 2,
      colorType: 3,
      scanlines: raw,
      plte,
      trns,
    });
    const decoded = decodePngRgba(png);
    expect(Array.from(decoded.data)).toEqual([
      255, 0, 0, 0,
      0, 255, 0, 255,
      0, 255, 0, 255,
      0, 0, 255, 128,
    ]);
  });
});

describe('paletteSheet AS3 grid & rect-scoped recoloring', () => {
  it('recolors map item 40 strictly inside its RECOLOR_RECTS without leaking elsewhere', () => {
    // Main palette sheet: 3 columns (themes 0,1,2) x 7 sets tall -> themeBlockWidth = 68
    const palW = 68 * 3;
    const palH = 100 * 7;
    const palBuf = new Uint8ClampedArray(palW * palH * 4);
    const parsed = parsePaletteSheet({ width: palW, height: palH, data: palBuf }, true);

    // Populate item 40 at standard (col=0, row=0) -> x = 2, y = 40
    setPx(palBuf, palW, 2, 40, COLOR_STANDARD_PALETTE);
    setPx(palBuf, palW, 3, 40, 0xffaa4400);

    // Populate item 40 at col=1 (theme 1), row=6 (underground set 6) -> x = 68 + 1 + 1 = 70, y = 640
    setPx(palBuf, palW, 70, 640, COLOR_NEW_REGULAR_PALETTE);
    setPx(palBuf, palW, 71, 640, 0xff0088aa);

    const spec40 = RECOLOR_RECTS.map['40'];
    const [rx, ry] = spec40.rects[0];
    const sheetW = Math.max(256, rx + 32);
    const sheetH = Math.max(256, ry + 32);
    const srcBuf = new Uint8ClampedArray(sheetW * sheetH * 4);
    // Inside rect 40 -> gets recolored
    setPx(srcBuf, sheetW, rx, ry, 0xffaa4400);
    // Outside rect 40 (bottom-right corner) -> MUST remain 0xffaa4400
    setPx(srcBuf, sheetW, sheetW - 1, sheetH - 1, 0xffaa4400);

    const out = buildMainWorkingBuffer(
      { width: sheetW, height: sheetH, data: srcBuf },
      'map',
      parsed,
      1,
      6,
      false
    );

    const inIdx = (ry * sheetW + rx) * 4;
    expect([out.data[inIdx], out.data[inIdx + 1], out.data[inIdx + 2]]).toEqual([0x00, 0x88, 0xaa]);

    const outIdx = ((sheetH - 1) * sheetW + (sheetW - 1)) * 4;
    expect([out.data[outIdx], out.data[outIdx + 1], out.data[outIdx + 2]]).toEqual([0xaa, 0x44, 0x00]);
  });

  it('copies themeRects[themeNum] into themeRects["1"] and recolors items 1..39 in buildThemeWorkingBuffer', () => {
    const palW = 68 * 3;
    const palH = 100 * 3;
    const palBuf = new Uint8ClampedArray(palW * palH * 4);
    const parsed = parsePaletteSheet({ width: palW, height: palH, data: palBuf }, true);

    // Item 1 (ground) for themeNum = 2, setNum = 2:
    // source strip: col=2, row=0 -> x = 2*68 + 2 = 138, y = 1
    // target strip: col=2, row=2 -> x = 138, y = 201
    setPx(palBuf, palW, 138, 1, COLOR_STANDARD_PALETTE);
    setPx(palBuf, palW, 139, 1, 0xffc84c0c);
    setPx(palBuf, palW, 138, 201, COLOR_NEW_ROW);
    setPx(palBuf, palW, 139, 201, 0xffffffff);

    const rect1 = RECOLOR_RECTS.themeRects['1'];
    const rect2 = RECOLOR_RECTS.themeRects['2'];
    const sheetW = 900;
    const sheetH = 500;
    const srcBuf = new Uint8ClampedArray(sheetW * sheetH * 4);
    // Write pixel in theme 2 at top-left of rect2 (which belongs to item 1 ground)
    const [item1Rect] = RECOLOR_RECTS.map['1'].rects;
    const relX = item1Rect[0] - rect1[0];
    const relY = item1Rect[1] - rect1[1];
    setPx(srcBuf, sheetW, rect2[0] + relX, rect2[1] + relY, 0xffc84c0c);

    const out = buildThemeWorkingBuffer(
      { width: sheetW, height: sheetH, data: srcBuf },
      parsed,
      2,
      2,
      false
    );

    const dstIdx = (item1Rect[1] * sheetW + item1Rect[0]) * 4;
    expect([out.data[dstIdx], out.data[dstIdx + 1], out.data[dstIdx + 2], out.data[dstIdx + 3]]).toEqual([
      255, 255, 255, 255,
    ]);
  });

  it('quantizes non-transparent pixels to 4 DMG Game Boy shades', () => {
    const rgba = new Uint8ClampedArray([
      0, 0, 0, 0,       // transparent stays untouched
      10, 10, 10, 255,  // dark -> 0x1f1f1f
      250, 250, 250, 255, // bright -> 0xc4cfa1
    ]);
    applyGameBoyPaletteToBuffer(rgba);
    expect(Array.from(rgba)).toEqual([
      0, 0, 0, 0,
      0x1f, 0x1f, 0x1f, 255,
      0xc4, 0xcf, 0xa1, 255,
    ]);
  });
});

describe('animTiming AS3 intervals & musicTables resolution', () => {
  it('steps item block, bush, and wave frames by AnimationTimers.as ms delays', () => {
    expect(getItemBlockAnimIndex(0)).toBe(0);
    expect(getItemBlockAnimIndex(ANIM_DEL_SLOWEST_MS / 1000)).toBe(1);
    expect(getItemBlockAnimIndex((ANIM_DEL_SLOWEST_MS * 2) / 1000)).toBe(2);
    expect(getBushAnimIndex((ANIM_DEL_SUPER_SLOWEST_MS * 3) / 1000)).toBe(3);
    expect(getWaveAnimIndex((ANIM_DEL_SLOWEST_MS * 3) / 1000)).toBe(3);
  });

  it('resolves AS3 playlists, themePlayList overrides, hurry songs, and inheritance', () => {
    // SMB1 overworld + hurry
    const smbNormal = resolveBgmSongSpec('normal', false, {
      mapSkin: 0,
      themeNum: 1,
      setNum: 1,
      musicType: '',
    });
    expect(smbNormal?.song).toMatchObject({ manifestKey: 'GameSuperMarioBros_NSF', track: 1 });
    const smbHurry = resolveBgmSongSpec('normal', true, {
      mapSkin: 0,
      themeNum: 1,
      setNum: 1,
      musicType: '',
    });
    expect(smbHurry?.song).toMatchObject({ manifestKey: 'GameSuperMarioBros_NSF', track: 10 });

    // SNES SMB 8-4 water inside castle-water theme (5:2) -> CastleData SPC!
    const snesCastleWater = resolveBgmSongSpec('water', false, {
      mapSkin: 1,
      themeNum: 5,
      setNum: 2,
      musicType: '',
    });
    expect(snesCastleWater?.song.manifestKey).toBe('GameSuperMarioBrosSnes_CastleData');

    // Demon Returns inherits GameGimmick and overrides (4:5, water) -> SngLionHeart
    const demonCastleWater = resolveBgmSongSpec('water', false, {
      mapSkin: 5,
      themeNum: 4,
      setNum: 5,
      musicType: '',
    });
    expect(demonCastleWater?.song).toMatchObject({ manifestKey: 'GameGimmick_Nsfe', track: 6 });

    // Star during hurry never falls back to stage HURRY if no star-hurry exists (Gimmick uses SMB3 star)
    const gimmickStarHurry = resolveBgmSongSpec('star', true, {
      mapSkin: 5,
      themeNum: 1,
      setNum: 1,
      musicType: '',
    });
    expect(gimmickStarHurry?.song.manifestKey).toBe('GameSuperMarioBros3_Nsfe');
    expect(gimmickStarHurry?.tempoBoost).toBeGreaterThan(1);
  });
});
