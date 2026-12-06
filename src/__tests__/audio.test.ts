import { describe, expect, it } from 'vitest';
import { crossfadeLoopSamples } from '../utils/audio';

describe('audio loop preparation', () => {
  it('uses an equal-power overlap and preserves adjacent samples at the loop boundary', () => {
    const source = Float32Array.from({ length: 16 }, (_, i) => i);
    const loop = crossfadeLoopSamples(source, 4);

    expect(loop.length).toBe(source.length - 4);
    expect(loop[0]).toBe(source[4]);
    expect(loop.at(-1)).toBe(source[3]);
    expect(loop[8]).toBe(source[12]);
    const progress = 1 / 3;
    const tailWeight = Math.cos(progress * Math.PI / 2);
    const headWeight = Math.sin(progress * Math.PI / 2);
    expect(loop[9]).toBeCloseTo(source[13] * tailWeight + source[1] * headWeight, 5);
    expect(tailWeight ** 2 + headWeight ** 2).toBeCloseTo(1, 10);
  });

  it('leaves very short or un-crossfaded buffers safe and independent', () => {
    const source = Float32Array.from([0.25, -0.25]);
    const loop = crossfadeLoopSamples(source, 0);
    expect(Array.from(loop)).toEqual(Array.from(source));
    expect(loop).not.toBe(source);
  });
});
