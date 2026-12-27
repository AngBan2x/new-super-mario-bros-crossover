import { blockSkyColor, clearExteriorSky, coinRects, COIN_KEY_BY_SKIN, skyRects, SKY_COLOR_BY_SKIN } from '../src/graphics/skySheet.ts';
import { existsSync, readFileSync } from 'node:fs';
import { decodePng } from '../src/core/png.ts';
import { themeShift } from '../src/graphics/themes.ts';
import { ok, done } from './helpers.ts';
// 5x3 sprite: sky corners and an enclosed sky pixel inside a ring of other colour.
const W = 5, H = 3, px = new Uint8ClampedArray(W * H * 4);
const set = (x: number, y: number, c: number, a = 255): void => { const i = (y * W + x) * 4; px[i] = c >> 16; px[i + 1] = (c >> 8) & 255; px[i + 2] = c & 255; px[i + 3] = a; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(x, y, 0xff0000);
const SKY = SKY_COLOR_BY_SKIN[0]!;
set(0, 0, SKY); set(4, 0, SKY); set(1, 0, SKY); set(2, 1, SKY); // (2,1) is enclosed
clearExteriorSky({ width: W, height: H, data: px }, [{ x: 0, y: 0, w: W, h: H }], SKY);
const a = (x: number, y: number): number => px[(y * W + x) * 4 + 3]!;
ok(a(0, 0) === 0 && a(1, 0) === 0 && a(4, 0) === 0, 'sky connected to the border becomes transparent');
ok(a(2, 1) === 255 && a(3, 0) === 255, 'enclosed sky and other colours are kept');
const clips = { A: { frames: [{ label: 'castleBig', layers: [{ sheet: 107, srcX: 4, srcY: 6, w: 10, h: 8 }] }, { label: 'colorLightBlue', layers: [{ sheet: 107, srcX: 40, srcY: 0, w: 4, h: 4 }] }] } };
ok(skyRects(clips, 107).length === 1 && skyRects(clips, 107)[0]!.x === 2, 'color* fills are excluded; rects are in 1x pixels');
// Each theme block keeps the skin's sky colour unless listed: guessing it from the pixels erased whole tiles (Atari castle and water).
ok(blockSkyColor(0, 1) === SKY && blockSkyColor(0, 5) === SKY && blockSkyColor(1, 1) === undefined && blockSkyColor(3, 5) === 0xa0fff0 && blockSkyColor(8, 5) === SKY_COLOR_BY_SKIN[8], 'sky colour per theme block');
ok([[0, 8], [3, 2], [11, 7], [14, 5], [14, 8], [16, 8]].every(([s, t]) => blockSkyColor(s!, t!) === undefined), 'blocks with the sky colour inside solid tiles are left alone');
if (existsSync('public/assets/atlas.json') && existsSync('public/assets/images')) {
  const rects = skyRects(JSON.parse(readFileSync('public/assets/atlas.json', 'utf8')).clips, 164 /* atlas.ts SHEET_IDS.theme, which needs the DOM */);
  const groups = JSON.parse(readFileSync('src/data/themeTables.json', 'utf8')).skins as Record<string, { groups: Record<string, number[]> }>;
  const damaged: string[] = [];
  for (const [skin] of Object.entries(SKY_COLOR_BY_SKIN)) {
    const file = readFileSync(`public/assets/images/BmdInfo_theme_${skin.padStart(3, '0')}.png`);
    const raw = await decodePng(new Uint8Array(file).buffer);
    for (const theme of new Set(Object.values(groups[skin]!.groups).map((g) => g[0]!))) {
      const { dx, dy } = themeShift(theme), ox = dx / 2, oy = dy / 2;
      const img = { width: raw.width, height: raw.height, data: new Uint8ClampedArray(raw.data) };
      const color = blockSkyColor(Number(skin), theme);
      if (color === undefined) continue;
      clearExteriorSky(img, rects.map((r) => ({ ...r, x: r.x + ox, y: r.y + oy })), color);
      let opaque = 0, erased = 0;
      for (let y = 7 + oy; y < Math.min(raw.height, 244 + oy); y++) for (let x = 1 + ox; x < Math.min(raw.width, 221 + ox); x++) {
        const i = (y * raw.width + x) * 4 + 3;
        if (raw.data[i]) { opaque++; if (!img.data[i]) erased++; }
      }
      // Rounded corners and crenels are a small part of a block; more than that means tiles are being eaten.
      if (opaque && erased / opaque > 0.08) damaged.push(`${skin}/${theme} ${Math.round(100 * erased / opaque)}%`);
    }
  }
  ok(!damaged.length, `no theme block loses its tiles (${damaged.join(', ')})`);
}
// Loose coins sit on their own key colour in skins 0, 3 and 11.
const coinClips = { CoinMc: { frames: [{ layers: [{ sheet: 107, srcX: 8, srcY: 4, w: 4, h: 4 }] }, { layers: [{ sheet: 107, srcX: 8, srcY: 4, w: 4, h: 4 }] }] }, Other: { frames: [{ layers: [{ sheet: 107, srcX: 0, srcY: 0, w: 4, h: 4 }] }] } };
ok(coinRects(coinClips, 107).length === 1 && coinRects(coinClips, 107)[0]!.x === 4, 'only CoinMc frames, deduplicated, in 1x pixels');
ok(COIN_KEY_BY_SKIN[0] === 0x2038ec && COIN_KEY_BY_SKIN[3] === 0x008000 && COIN_KEY_BY_SKIN[11] === 0x2038ec && COIN_KEY_BY_SKIN[1] === undefined, 'coin key colours per skin');
const cw = 4, cim = { width: cw, height: 4, data: new Uint8ClampedArray(cw * 4 * 4) };
for (let i = 0; i < cw * 4; i++) cim.data.set([0x20, 0x38, 0xec, 255], i * 4);
cim.data.set([255, 200, 0, 255], (1 * cw + 1) * 4); // coin body pixel
clearExteriorSky(cim, [{ x: 0, y: 0, w: cw, h: 4 }], COIN_KEY_BY_SKIN[0]!);
ok(cim.data[3] === 0 && cim.data[(1 * cw + 1) * 4 + 3] === 255, 'coin key colour cleared, body kept');
done();
