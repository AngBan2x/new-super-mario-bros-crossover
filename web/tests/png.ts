import zlib from 'node:zlib';
import { decodePng } from '../src/core/png.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

function crc32(buf: Uint8Array): number {
  let c, crc = ~0;
  for (const byte of buf) { c = (crc ^ byte) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return ~crc >>> 0;
}
function chunk(type: string, body: Uint8Array): Buffer {
  const t = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0); t.copy(out, 4); out.writeUInt32BE(crc32(t), 8 + body.length); return out;
}
/** PNG RGBA 8 bits con un filtro distinto por fila (0..4, el ultimo se repite). */
function makePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const stride = w * 4, rows: number[] = [];
  const paeth = (a: number, b: number, c: number) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) {
    const f = Math.min(y, 4); rows.push(f);
    for (let x = 0; x < stride; x++) {
      const v = rgba[y * stride + x]!, a = x >= 4 ? rgba[y * stride + x - 4]! : 0, up = y ? rgba[(y - 1) * stride + x]! : 0, c = x >= 4 && y ? rgba[(y - 1) * stride + x - 4]! : 0;
      rows.push((f === 0 ? v : f === 1 ? v - a : f === 2 ? v - up : f === 3 ? v - ((a + up) >> 1) : v - paeth(a, up, c)) & 255);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from(rows))), chunk('IEND', new Uint8Array(0))]);
}

const w = 7, h = 6, src = new Uint8Array(w * h * 4);
let s = 12345; for (let i = 0; i < src.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; src[i] = (s >> 8) & 255; }
const img = await decodePng(makePng(w, h, src));
ok(img.width === w && img.height === h, 'dimensiones');
ok(src.every((v, i) => img.data[i] === v), 'pixeles exactos con los 5 filtros PNG');

console.log(fails ? `\n${fails} fallos` : '\nTodo OK');
if (fails) process.exit(1);
