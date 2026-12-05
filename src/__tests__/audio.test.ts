import { describe, expect, it } from 'vitest';
import { crossfadeLoopSamples } from '../utils/audio';

describe('audio loop preparation', () => {
  it('crossfades the end into the beginning without a discontinuity at the loop boundary', () => {
    const source = Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7]);
    const loop = crossfadeLoopSamples(source, 2);

    expect(Array.from(loop)).toEqual([2, 3, 4, 5, 6, 1]);
    expect(loop.length).toBe(source.length - 2);
    expect(loop.at(-1)).toBe(source[1]);
    expect(loop[0]).toBe(source[2]);
  });

  it('leaves very short or un-crossfaded buffers safe and independent', () => {
    const source = Float32Array.from([0.25, -0.25]);
    const loop = crossfadeLoopSamples(source, 0);
    expect(Array.from(loop)).toEqual(Array.from(source));
    expect(loop).not.toBe(source);
  });
});
