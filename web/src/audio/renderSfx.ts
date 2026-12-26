/** Renders one console sound effect into samples (used by audio/sfx.ts and by the node tests). No DOM. */
import type { Gme } from './gme.ts';

const CHUNK_S = 0.1, QUIET_S = 0.5, MAX_S = 8;
/** Anything quieter than a couple of 16-bit steps is the tail of the emulator's filters. */
const SILENCE = 3 / 32768;

export function renderSfx(gme: Gme, data: Uint8Array, track: number, sampleRate: number): Float32Array<ArrayBuffer> | null {
  const player = gme.open(data, sampleRate);
  if (!player || !player.start(track)) { player?.delete(); return null; }
  const size = Math.round(sampleRate * CHUNK_S), right = new Float32Array(size), chunks: Float32Array[] = [];
  let length = 0, last = 0; // last audible sample + 1
  while (length < sampleRate * MAX_S && !(last > 0 && length - last >= sampleRate * QUIET_S)) {
    const left = new Float32Array(size);
    player.render(left, right, 1);
    for (let i = 0; i < size; i++) if (Math.abs(left[i]!) > SILENCE) last = length + i + 1;
    chunks.push(left); length += size;
  }
  player.delete();
  const out = new Float32Array(length);
  chunks.forEach((c, i) => out.set(c, i * size));
  return out.slice(0, last);
}
