import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GmeMusicEngine, toGmeTrackIndex } from '../utils/music/gmeMusicEngine';

type Message = { type: string; [key: string]: unknown };

function createWorklet() {
  let Processor: new () => {
    port: { onmessage: ((event: { data: Message }) => void) | null };
    process: (_inputs: unknown[], outputs: Float32Array[][]) => boolean;
  };
  const processorPort = { onmessage: null as ((event: { data: Message }) => void) | null };
  class MockAudioWorkletProcessor {
    port = processorPort;
  }
  runInNewContext(readFileSync('public/audio/gme.worklet.js', 'utf8'), {
    AudioWorkletProcessor: MockAudioWorkletProcessor,
    registerProcessor: (_name: string, value: typeof Processor) => { Processor = value; },
    Int16Array,
    ArrayBuffer,
    Math,
  });
  return { processor: new Processor!(), processorPort };
}

function createAudioPort() {
  const sent: Message[] = [];
  const port = {
    onmessage: null as ((event: { data: Message }) => void) | null,
    start: () => undefined,
    postMessage: (message: Message) => sent.push(message),
  };
  return { port, sent };
}

describe('GME AudioWorklet output', () => {
  it('starts silent safely before the worker MessagePort is connected', () => {
    const { processor } = createWorklet();
    const left = new Float32Array(128);
    const right = new Float32Array(128);
    expect(processor.process([], [[left, right]])).toBe(true);
    expect(left.every((sample) => sample === 0)).toBe(true);
    expect(right.every((sample) => sample === 0)).toBe(true);
  });

  it('requests PCM, outputs interleaved stereo and recycles a completed block', () => {
    const { processor, processorPort } = createWorklet();
    const { port, sent } = createAudioPort();
    processorPort.onmessage?.({ data: { type: 'connect', port } });
    expect(sent[0]).toEqual({ type: 'need-block' });

    const samples = new Int16Array(512 * 2);
    for (let frame = 0; frame < 512; frame += 1) {
      samples[frame * 2] = 12000;
      samples[frame * 2 + 1] = -6000;
    }
    port.onmessage?.({ data: { type: 'block', buffer: samples.buffer } });

    const left = new Float32Array(128);
    const right = new Float32Array(128);
    for (let block = 0; block < 4; block += 1) {
      processor.process([], [[left, right]]);
    }
    expect(left[0]).toBeCloseTo(12000 / 32768, 6);
    expect(right[0]).toBeCloseTo(-6000 / 32768, 6);
    expect(sent.some((message) => message.type === 'recycle')).toBe(true);
    expect(sent.filter((message) => message.type === 'need-block').length).toBeGreaterThan(1);
  });

  it('reports an underrun and fills the remaining output with silence', () => {
    const { processor, processorPort } = createWorklet();
    const { port, sent } = createAudioPort();
    processorPort.onmessage?.({ data: { type: 'connect', port } });
    sent.length = 0;

    const left = new Float32Array(128).fill(1);
    const right = new Float32Array(128).fill(1);
    processor.process([], [[left, right]]);

    expect(sent).toContainEqual({ type: 'underrun', frames: 128 });
    expect(left.every((sample) => sample === 0)).toBe(true);
    expect(right.every((sample) => sample === 0)).toBe(true);
  });
});

describe('original GME song fade metadata', () => {
  it('sends the source fade start to libgme in milliseconds', () => {
    const sent: Message[] = [];
    const engine = Object.create(GmeMusicEngine.prototype) as GmeMusicEngine;
    Object.assign(engine, {
      worker: { postMessage: (message: Message) => sent.push(message) },
      disposed: false,
    });

    engine.setFadeStart('primary', 4000);

    expect(sent).toEqual([{ type: 'fade-start', slot: 'primary', startMilliseconds: 4000 }]);
  });
});

describe('original GME track indexing', () => {
  it('applies the original -1 track offset and clamps invalid/default tracks to zero', () => {
    expect(toGmeTrackIndex(1)).toBe(0);
    expect(toGmeTrackIndex(2)).toBe(1);
    expect(toGmeTrackIndex(16)).toBe(15);
    expect(toGmeTrackIndex(17)).toBe(16);
    expect(toGmeTrackIndex(42)).toBe(41);
    expect(toGmeTrackIndex(69)).toBe(68);
    expect(toGmeTrackIndex(0)).toBe(0);
    expect(toGmeTrackIndex(-1)).toBe(0);
  });
});


describe('GME music resource cache', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shares a pending bank fetch and reuses the resolved bytes', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(32),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const url = '/audio-test-cache/unique-bank.nsf';

    const [first, second] = await Promise.all([
      import('../utils/music/gmeMusicEngine').then(({ GmeMusicEngine }) => GmeMusicEngine.preload(url)),
      import('../utils/music/gmeMusicEngine').then(({ GmeMusicEngine }) => GmeMusicEngine.preload(url)),
    ]);
    const third = await import('../utils/music/gmeMusicEngine').then(({ GmeMusicEngine }) => GmeMusicEngine.preload(url));

    expect(first).toBe(second);
    expect(second).toBe(third);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});


describe('GME slot playback controls', () => {
  it('does not send pause or resume commands to slots without a loaded bank', () => {
    const sent: Message[] = [];
    const engine = Object.create(GmeMusicEngine.prototype) as GmeMusicEngine;
    Object.assign(engine, {
      worker: { postMessage: (message: Message) => sent.push(message) },
      disposed: false,
      loadedSlots: new Map([
        ['primary', { url: '/music/test.nsf', tracks: 1 }],
        ['tertiary', { url: '/music/metroid.nsf', tracks: 255 }],
      ]),
    });

    engine.pause('secondary');
    engine.resume('secondary');
    engine.pause('primary');
    engine.resume('primary');
    engine.pause('tertiary');
    engine.resume('tertiary');

    expect(sent).toEqual([
      { type: 'pause', slot: 'primary' },
      { type: 'resume', slot: 'primary' },
      { type: 'pause', slot: 'tertiary' },
      { type: 'resume', slot: 'tertiary' },
    ]);
  });
});
