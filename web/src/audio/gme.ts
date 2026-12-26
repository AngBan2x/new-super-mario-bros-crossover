/**
 * Thin wrapper over libgme built to WebAssembly (web/public/gme/gme.wasm; C side in tools/gme/glue.c).
 * No DOM here: it runs both in the AudioWorklet and in the node tests.
 */
export interface Player {
  start(track: number): boolean;
  /** Renders the next frames into both channels, scaled by `gain`. */
  render(left: Float32Array, right: Float32Array, gain: number): void;
  delete(): void;
}
export interface Gme { open(data: Uint8Array, sampleRate: number): Player | null }

interface Exports {
  memory: WebAssembly.Memory;
  _initialize(): void;
  malloc(n: number): number;
  free(p: number): void;
  gg_open(data: number, size: number, rate: number): number;
  gg_start(emu: number, track: number): number;
  gg_play(emu: number, count: number, out: number): number;
  gg_delete(emu: number): void;
}

export async function instantiateGme(wasm: BufferSource): Promise<Gme> {
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { emscripten_notify_memory_growth: () => {} }, // views are created on each use
    wasi_snapshot_preview1: { proc_exit: (code: number) => { throw new Error(`libgme exited (${code})`); } },
  });
  const x = instance.exports as unknown as Exports;
  x._initialize();
  return {
    open(data, sampleRate) {
      const p = x.malloc(data.length);
      new Uint8Array(x.memory.buffer).set(data, p);
      const emu = x.gg_open(p, data.length, sampleRate);
      x.free(p);
      if (!emu) return null;
      let buf = 0, size = 0;
      return {
        start: (track) => x.gg_start(emu, track) !== 0,
        render(left, right, gain) {
          const n = left.length * 2; // interleaved stereo
          if (n > size) { if (buf) x.free(buf); buf = x.malloc(n * 2); size = n; }
          x.gg_play(emu, n, buf);
          const pcm = new Int16Array(x.memory.buffer, buf, n), k = gain / 32768;
          for (let i = 0; i < left.length; i++) { left[i] = pcm[2 * i]! * k; right[i] = pcm[2 * i + 1]! * k; }
        },
        delete() { if (buf) x.free(buf); x.gg_delete(emu); },
      };
    },
  };
}
