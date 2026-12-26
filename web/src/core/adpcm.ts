/** Decoder for the ADPCM of SWF DefineSound tags (SWF spec, "ADPCM sound data"), mono 16-bit. No DOM. */
const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173,
  190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272,
  2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350,
  22385, 24623, 27086, 29794, 32767];
/** Step index change per code magnitude, for 2, 3, 4 and 5 bit codes. */
const INDEX = [[-1, 2], [-1, -1, 2, 4], [-1, -1, -1, -1, 2, 4, 6, 8], [-1, -1, -1, -1, -1, -1, -1, -1, 1, 2, 4, 6, 8, 10, 13, 16]];
const PACKET = 4096;

export function decodeAdpcm(data: Uint8Array, samples: number): Float32Array {
  let pos = 0;
  const end = data.length * 8;
  const read = (n: number): number => {
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((data[pos >> 3]! >> (7 - (pos & 7))) & 1);
    return v;
  };
  const bits = read(2) + 2, out = new Float32Array(samples), table = INDEX[bits - 2]!;
  let n = 0, value = 0, index = 0;
  while (n < samples) {
    if (n % PACKET === 0) { // packet header: a raw sample and the step index
      if (pos + 22 > end) break;
      value = (read(16) << 16) >> 16; index = read(6);
    } else {
      if (pos + bits > end) break;
      const code = read(bits), sign = code & (1 << (bits - 1)), mag = code & ~(1 << (bits - 1));
      let step = STEPS[index]!, diff = 0;
      for (let b = bits - 2; b >= 0; b--, step >>= 1) if (mag & (1 << b)) diff += step;
      diff += step;
      value = Math.max(-32768, Math.min(32767, value + (sign ? -diff : diff)));
      index = Math.max(0, Math.min(STEPS.length - 1, index + table[mag]!));
    }
    out[n++] = value / 32768;
  }
  return out.subarray(0, n);
}
