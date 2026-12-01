/**
 * Decodificador PNG minimo (8 bits, RGBA/RGB/gris/paleta, sin entrelazado) sin pasar por un canvas.
 * Motivo: navegadores como Brave "farblean" (alteran ligeramente) los pixeles leidos con getImageData, lo que rompe las
 * comparaciones exactas de color del recoloreado por paletas (quedaban puntos sueltos sin recolorear).
 */
export interface RawImage { width: number; height: number; data: Uint8ClampedArray }

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

export async function decodePng(input: ArrayBuffer | Uint8Array): Promise<RawImage> {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(0) !== 0x89504e47) throw new Error('No es un PNG');
  let w = 0, h = 0, depth = 0, ctype = 0, il = 0;
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let p = 8; p + 8 <= b.length;) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4]!, b[p + 5]!, b[p + 6]!, b[p + 7]!), body = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depth = b[p + 16]!; ctype = b[p + 17]!; il = b[p + 20]!; }
    else if (type === 'PLTE') plte = body; else if (type === 'tRNS') trns = body; else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || il !== 0) throw new Error(`PNG no soportado (profundidad ${depth}, entrelazado ${il})`);
  const ch = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  if (!ch) throw new Error(`Tipo de color PNG no soportado: ${ctype}`);
  const total = idat.reduce((n, a) => n + a.length, 0), comp = new Uint8Array(total);
  let o = 0; for (const a of idat) { comp.set(a, o); o += a.length; }
  const raw = await inflate(comp), stride = w * ch, px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]!, src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src + x]!, a = x >= ch ? px[dst + x - ch]! : 0, up = y ? px[dst - stride + x]! : 0, c = x >= ch && y ? px[dst - stride + x - ch]! : 0;
      px[dst + x] = (f === 0 ? v : f === 1 ? v + a : f === 2 ? v + up : f === 3 ? v + ((a + up) >> 1) : v + paeth(a, up, c)) & 255;
    }
  }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = i * ch, d = i * 4;
    if (ctype === 6) { data[d] = px[s]!; data[d + 1] = px[s + 1]!; data[d + 2] = px[s + 2]!; data[d + 3] = px[s + 3]!; }
    else if (ctype === 2) { data[d] = px[s]!; data[d + 1] = px[s + 1]!; data[d + 2] = px[s + 2]!; data[d + 3] = 255; }
    else if (ctype === 0) { data[d] = data[d + 1] = data[d + 2] = px[s]!; data[d + 3] = 255; }
    else if (ctype === 4) { data[d] = data[d + 1] = data[d + 2] = px[s]!; data[d + 3] = px[s + 1]!; }
    else { const k = px[s]!; data[d] = plte![k * 3]!; data[d + 1] = plte![k * 3 + 1]!; data[d + 2] = plte![k * 3 + 2]!; data[d + 3] = trns && k < trns.length ? trns[k]! : 255; }
  }
  return { width: w, height: h, data };
}
