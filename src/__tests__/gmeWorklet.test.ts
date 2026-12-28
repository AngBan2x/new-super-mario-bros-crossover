import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

interface FakePort {
  onmessage: ((event: { data: Record<string, unknown> }) => void) | null;
  messages: Array<{ data: Record<string, unknown>; transfer?: Transferable[] }>;
  postMessage(data: Record<string, unknown>, transfer?: Transferable[]): void;
  start(): void;
}

interface TestProcessor {
  port: FakePort;
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

describe('GME AudioWorklet output protocol', () => {
  it('requests PCM through the transferred MessageChannel and returns consumed buffers', () => {
    let Processor: (new () => TestProcessor) | undefined;

    class FakeAudioWorkletProcessor {
      port: FakePort = {
        onmessage: null,
        messages: [],
        postMessage(data, transfer) {
          this.messages.push({ data, transfer });
        },
        start() {},
      };
    }

    const source = readFileSync('public/audio/gme.worklet.js', 'utf8');
    runInNewContext(source, {
      AudioWorkletProcessor: FakeAudioWorkletProcessor,
      registerProcessor: (_name: string, processor: new () => TestProcessor) => {
        Processor = processor;
      },
      ArrayBuffer,
      Int16Array,
      Math,
    });

    if (!Processor) throw new Error('AudioWorklet processor was not registered');
    const processor = new Processor();
    const channel: FakePort = {
      onmessage: null,
      messages: [],
      postMessage(data, transfer) {
        this.messages.push({ data, transfer });
      },
      start() {},
    };

    processor.port.onmessage?.({ data: { type: 'connect', port: channel } });
    expect(channel.messages[0]?.data.type).toBe('need-block');

    const buffer = new ArrayBuffer(512 * 2 * Int16Array.BYTES_PER_ELEMENT);
    const pcm = new Int16Array(buffer);
    for (let frame = 0; frame < 512; frame += 1) {
      pcm[frame * 2] = 16384;
      pcm[frame * 2 + 1] = -16384;
    }
    channel.onmessage?.({ data: { type: 'block', buffer } });

    const left = new Float32Array(128);
    const right = new Float32Array(128);
    for (let block = 0; block < 4; block += 1) {
      processor.process([], [[left, right]]);
      expect(left[0]).toBeCloseTo(0.5);
      expect(right[0]).toBeCloseTo(-0.5);
    }

    expect(channel.messages.some(({ data }) => data.type === 'recycle')).toBe(true);
    processor.process([], [[left, right]]);
    expect(channel.messages.some(({ data }) => data.type === 'underrun' && data.frames === 128)).toBe(true);
    expect(left.every((sample) => sample === 0)).toBe(true);
  });
});
