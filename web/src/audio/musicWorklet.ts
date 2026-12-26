/** AudioWorklet that runs libgme on the audio thread. Messages come from audio/music.ts. */
import { instantiateGme } from './gme.ts';
import { Deck, type SongRequest } from './deck.ts';

export type WorkletMessage = { type: 'init'; wasm: ArrayBuffer } | ({ type: 'song' } & SongRequest) | { type: 'stop' } | { type: 'pause'; value: boolean };

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

class MusicProcessor extends AudioWorkletProcessor {
  private deck: Deck | null = null;
  private queue: Promise<void> = Promise.resolve();
  private paused = false;

  constructor() {
    super();
    // Messages are handled in order: the ones that follow `init` wait for the engine to be ready.
    this.port.onmessage = (e: MessageEvent<WorkletMessage>) => { this.queue = this.queue.then(() => this.handle(e.data)).catch((err) => console.warn('[smbc] music', err)); };
  }

  private async handle(msg: WorkletMessage): Promise<void> {
    if (msg.type === 'init') this.deck = new Deck(await instantiateGme(msg.wasm), sampleRate);
    else if (msg.type === 'stop') this.deck?.stop();
    else if (msg.type === 'pause') this.paused = msg.value;
    else if (this.deck && !this.deck.play(msg)) console.warn(`[smbc] cannot play ${msg.key}`);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0]!;
    if (left && right && !this.paused) this.deck?.render(left, right);
    return true;
  }
}

registerProcessor('smbc-music', MusicProcessor);
