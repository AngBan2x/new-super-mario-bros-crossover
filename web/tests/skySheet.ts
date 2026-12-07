import { clearExteriorSky, skyRects, SKY_COLOR_BY_SKIN } from '../src/graphics/skySheet.ts';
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
done();
