import { blockSkyColor, clearExteriorSky, coinRects, COIN_KEY_BY_SKIN, skyRects, SKY_COLOR_BY_SKIN } from '../src/graphics/skySheet.ts';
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
// Block displaced by (3,0) whose sky is another colour: it is detected from the positions that are sky in block 1.
const W2 = 8, im2 = { width: W2, height: 1, data: new Uint8ClampedArray(W2 * 4) };
const put = (x: number, c: number): void => { im2.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], x * 4); };
for (let x = 0; x < W2; x++) put(x, 0xff0000);
put(0, SKY); put(3, 0x112233); put(4, 0x112233);
ok(blockSkyColor(im2, [{ x: 0, y: 0, w: 2, h: 1 }], SKY, 3, 0) === 0x112233, 'sky of a displaced block is read at the same positions');
ok(blockSkyColor(im2, [{ x: 0, y: 0, w: 2, h: 1 }], SKY, 0, 0) === SKY, 'block 1 keeps the skin sky');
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
