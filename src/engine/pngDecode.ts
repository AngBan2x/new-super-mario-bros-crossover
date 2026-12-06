/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DecodedRgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

// Precompute fixed Huffman code tables (RFC 1951)
const FIXED_LIT_LENGTHS = new Uint8Array(288);
for (let i = 0; i <= 143; i++) FIXED_LIT_LENGTHS[i] = 8;
for (let i = 144; i <= 255; i++) FIXED_LIT_LENGTHS[i] = 9;
for (let i = 256; i <= 279; i++) FIXED_LIT_LENGTHS[i] = 7;
for (let i = 280; i <= 287; i++) FIXED_LIT_LENGTHS[i] = 8;

const FIXED_DIST_LENGTHS = new Uint8Array(32);
FIXED_DIST_LENGTHS.fill(5);

const LEN_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67,
  83, 99, 115, 131, 163, 195, 227, 258,
];
const LEN_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5,
  5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769,
  1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11,
  11, 12, 12, 13, 13,
];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface HuffmanTable {
  maxBits: number;
  // lookup indexed by reversed bits up to maxBits: (symbol << 5) | len
  table: Int32Array;
}

function reverseBits(val: number, bits: number): number {
  let res = 0;
  for (let i = 0; i < bits; i++) {
    res = (res << 1) | (val & 1);
    val >>= 1;
  }
  return res;
}

function buildHuffmanTable(lengths: Uint8Array, count: number): HuffmanTable {
  let maxBits = 0;
  for (let i = 0; i < count; i++) {
    if (lengths[i] > maxBits) maxBits = lengths[i];
  }
  if (maxBits === 0) {
    return { maxBits: 1, table: new Int32Array(2).fill(-1) };
  }

  const blCount = new Int32Array(maxBits + 1);
  for (let i = 0; i < count; i++) {
    if (lengths[i] > 0) blCount[lengths[i]]++;
  }

  const nextCode = new Int32Array(maxBits + 1);
  let code = 0;
  for (let bits = 1; bits <= maxBits; bits++) {
    code = (code + blCount[bits - 1]) << 1;
    nextCode[bits] = code;
  }

  const size = 1 << maxBits;
  const table = new Int32Array(size).fill(-1);
  for (let sym = 0; sym < count; sym++) {
    const len = lengths[sym];
    if (len === 0) continue;
    const c = nextCode[len]++;
    const rev = reverseBits(c, len);
    const entry = (sym << 5) | len;
    const step = 1 << len;
    for (let idx = rev; idx < size; idx += step) {
      table[idx] = entry;
    }
  }
  return { maxBits, table };
}

const FIXED_LIT_TABLE = buildHuffmanTable(FIXED_LIT_LENGTHS, 288);
const FIXED_DIST_TABLE = buildHuffmanTable(FIXED_DIST_LENGTHS, 32);

class ZlibBitStream {
  private bitBuf = 0;
  private bitCnt = 0;
  private bytePos = 0;

  constructor(private readonly src: Uint8Array) {}

  private ensureBits(n: number): void {
    while (this.bitCnt < n) {
      if (this.bytePos >= this.src.length) {
        throw new Error('Unexpected end of deflate stream');
      }
      this.bitBuf |= this.src[this.bytePos++] << this.bitCnt;
      this.bitCnt += 8;
    }
  }

  public readBits(n: number): number {
    if (n === 0) return 0;
    this.ensureBits(n);
    const val = this.bitBuf & ((1 << n) - 1);
    this.bitBuf >>>= n;
    this.bitCnt -= n;
    return val;
  }

  public readSymbol(ht: HuffmanTable): number {
    while (this.bitCnt < ht.maxBits && this.bytePos < this.src.length) {
      this.bitBuf |= this.src[this.bytePos++] << this.bitCnt;
      this.bitCnt += 8;
    }
    const mask = (1 << ht.maxBits) - 1;
    const entry = ht.table[this.bitBuf & mask];
    if (entry < 0) {
      throw new Error('Invalid Huffman symbol in deflate stream');
    }
    const len = entry & 31;
    if (len > this.bitCnt) {
      throw new Error('Truncated Huffman code in deflate stream');
    }
    this.bitBuf >>>= len;
    this.bitCnt -= len;
    return entry >>> 5;
  }

  public alignByte(): void {
    const skip = this.bitCnt & 7;
    this.bitBuf >>>= skip;
    this.bitCnt -= skip;
  }

  public readUint16LE(): number {
    this.alignByte();
    const lo = this.readBits(8);
    const hi = this.readBits(8);
    return lo | (hi << 8);
  }

  public readBytes(len: number, out: Uint8Array, outPos: number): void {
    this.alignByte();
    // Drain remaining whole bytes from bitBuf first
    while (len > 0 && this.bitCnt >= 8) {
      out[outPos++] = this.bitBuf & 0xff;
      this.bitBuf >>>= 8;
      this.bitCnt -= 8;
      len--;
    }
    if (len > 0) {
      out.set(this.src.subarray(this.bytePos, this.bytePos + len), outPos);
      this.bytePos += len;
    }
  }
}

export function inflateZlib(zlibBytes: Uint8Array, expectedLen?: number): Uint8Array {
  if (zlibBytes.length < 6) {
    throw new Error('Zlib stream too short');
  }
  const cmf = zlibBytes[0];
  const flg = zlibBytes[1];
  if ((cmf & 0x0f) !== 8) {
    throw new Error(`Unsupported zlib compression method: ${cmf & 0x0f}`);
  }
  let pos = 2;
  if (flg & 0x20) pos += 4; // preset dict
  const bs = new ZlibBitStream(zlibBytes.subarray(pos));

  let cap = expectedLen && expectedLen > 0 ? expectedLen : 65536;
  let out = new Uint8Array(cap);
  let outPos = 0;

  const ensureCap = (add: number) => {
    if (outPos + add <= cap) return;
    while (outPos + add > cap) cap *= 2;
    const grown = new Uint8Array(cap);
    grown.set(out.subarray(0, outPos));
    out = grown;
  };

  let bfinal = 0;
  do {
    bfinal = bs.readBits(1);
    const btype = bs.readBits(2);

    if (btype === 0) {
      const len = bs.readUint16LE();
      const nlen = bs.readUint16LE();
      if ((len ^ 0xffff) !== nlen) {
        throw new Error('Corrupt stored deflate block');
      }
      ensureCap(len);
      bs.readBytes(len, out, outPos);
      outPos += len;
    } else if (btype === 1 || btype === 2) {
      let litTable = FIXED_LIT_TABLE;
      let distTable = FIXED_DIST_TABLE;

      if (btype === 2) {
        const hlit = bs.readBits(5) + 257;
        const hdist = bs.readBits(5) + 1;
        const hclen = bs.readBits(4) + 4;

        const clLengths = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) {
          clLengths[CL_ORDER[i]] = bs.readBits(3);
        }
        const clTable = buildHuffmanTable(clLengths, 19);

        const total = hlit + hdist;
        const allLengths = new Uint8Array(total);
        let idx = 0;
        while (idx < total) {
          const sym = bs.readSymbol(clTable);
          if (sym < 16) {
            allLengths[idx++] = sym;
          } else if (sym === 16) {
            const rep = bs.readBits(2) + 3;
            const prev = idx > 0 ? allLengths[idx - 1] : 0;
            for (let k = 0; k < rep && idx < total; k++) allLengths[idx++] = prev;
          } else if (sym === 17) {
            const rep = bs.readBits(3) + 3;
            for (let k = 0; k < rep && idx < total; k++) allLengths[idx++] = 0;
          } else {
            const rep = bs.readBits(7) + 11;
            for (let k = 0; k < rep && idx < total; k++) allLengths[idx++] = 0;
          }
        }
        litTable = buildHuffmanTable(allLengths.subarray(0, hlit), hlit);
        distTable = buildHuffmanTable(allLengths.subarray(hlit, total), hdist);
      }

      while (true) {
        const sym = bs.readSymbol(litTable);
        if (sym < 256) {
          ensureCap(1);
          out[outPos++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          const length = LEN_BASE[lenIdx] + bs.readBits(LEN_EXTRA[lenIdx]);
          const distSym = bs.readSymbol(distTable);
          const distance = DIST_BASE[distSym] + bs.readBits(DIST_EXTRA[distSym]);
          ensureCap(length);
          for (let k = 0; k < length; k++) {
            out[outPos] = out[outPos - distance];
            outPos++;
          }
        }
      }
    } else {
      throw new Error('Invalid deflate block type 3');
    }
  } while (!bfinal);

  return outPos === out.length ? out : out.subarray(0, outPos);
}

function readUint32BE(buf: Uint8Array, off: number): number {
  return (
    ((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0
  );
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure-JS PNG decoder producing exact, un-fingerprinted RGBA8 pixel buffers
 * in both browser and Node/Vitest environments without calling `<canvas> getImageData()`.
 */
export function decodePngRgba(pngBytes: Uint8Array): DecodedRgbaImage {
  if (pngBytes.length < 33) {
    throw new Error('PNG buffer too small');
  }
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== PNG_SIG[i]) {
      throw new Error('Invalid PNG signature');
    }
  }

  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks: Uint8Array[] = [];
  let paletteBytes: Uint8Array | null = null;
  let trnsBytes: Uint8Array | null = null;

  while (pos + 12 <= pngBytes.length) {
    const length = readUint32BE(pngBytes, pos);
    const type = String.fromCharCode(
      pngBytes[pos + 4],
      pngBytes[pos + 5],
      pngBytes[pos + 6],
      pngBytes[pos + 7]
    );
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;
    if (dataEnd > pngBytes.length) break;

    if (type === 'IHDR') {
      width = readUint32BE(pngBytes, dataStart);
      height = readUint32BE(pngBytes, dataStart + 4);
      bitDepth = pngBytes[dataStart + 8];
      colorType = pngBytes[dataStart + 9];
      interlace = pngBytes[dataStart + 12];
    } else if (type === 'PLTE') {
      paletteBytes = pngBytes.subarray(dataStart, dataEnd);
    } else if (type === 'tRNS') {
      trnsBytes = pngBytes.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(pngBytes.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }

    pos = dataEnd + 4; // skip 4-byte CRC
  }

  if (width <= 0 || height <= 0 || idatChunks.length === 0) {
    throw new Error('Incomplete PNG chunks');
  }
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth} interlace=${interlace}`);
  }

  let totalIdat = 0;
  for (const c of idatChunks) totalIdat += c.length;
  const compressed = new Uint8Array(totalIdat);
  let offset = 0;
  for (const c of idatChunks) {
    compressed.set(c, offset);
    offset += c.length;
  }

  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 0 || colorType === 3 ? 1 : 0;
  if (bpp === 0) {
    throw new Error(`Unsupported PNG colorType=${colorType}`);
  }

  const stride = width * bpp;
  const raw = inflateZlib(compressed, height * (stride + 1));
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const srcRow = y * (stride + 1);
    const filter = raw[srcRow];
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const f = raw[srcRow + 1 + x];
      const a = x >= bpp ? recon[dstRow + x - bpp] : 0;
      const b = y > 0 ? recon[prevRow + x] : 0;
      const c = y > 0 && x >= bpp ? recon[prevRow + x - bpp] : 0;

      let v = f;
      if (filter === 1) v = (f + a) & 0xff;
      else if (filter === 2) v = (f + b) & 0xff;
      else if (filter === 3) v = (f + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) v = (f + paethPredictor(a, b, c)) & 0xff;
      recon[dstRow + x] = v;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  if (colorType === 6) {
    rgba.set(recon);
  } else if (colorType === 2) {
    for (let i = 0, s = 0, d = 0; i < width * height; i++, s += 3, d += 4) {
      rgba[d] = recon[s];
      rgba[d + 1] = recon[s + 1];
      rgba[d + 2] = recon[s + 2];
      rgba[d + 3] = 255;
    }
  } else if (colorType === 3 && paletteBytes) {
    for (let i = 0, d = 0; i < width * height; i++, d += 4) {
      const idx = recon[i];
      const p = idx * 3;
      rgba[d] = paletteBytes[p] ?? 0;
      rgba[d + 1] = paletteBytes[p + 1] ?? 0;
      rgba[d + 2] = paletteBytes[p + 2] ?? 0;
      rgba[d + 3] = trnsBytes && idx < trnsBytes.length ? trnsBytes[idx] : 255;
    }
  } else if (colorType === 4) {
    for (let i = 0, s = 0, d = 0; i < width * height; i++, s += 2, d += 4) {
      const g = recon[s];
      rgba[d] = g;
      rgba[d + 1] = g;
      rgba[d + 2] = g;
      rgba[d + 3] = recon[s + 1];
    }
  } else if (colorType === 0) {
    for (let i = 0, d = 0; i < width * height; i++, d += 4) {
      const g = recon[i];
      rgba[d] = g;
      rgba[d + 1] = g;
      rgba[d + 2] = g;
      rgba[d + 3] = 255;
    }
  }

  return { width, height, data: rgba };
}

/**
 * Create an offscreen HTMLCanvasElement from raw RGBA pixel data via `putImageData`
 * (which bypasses browser `getImageData` privacy noise).
 */
export function rgbaToCanvas(img: DecodedRgbaImage): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const copy = new Uint8ClampedArray(img.data.length);
    copy.set(img.data);
    const id = new ImageData(copy, img.width, img.height);
    ctx.putImageData(id, 0, 0);
  }
  return canvas;
}
