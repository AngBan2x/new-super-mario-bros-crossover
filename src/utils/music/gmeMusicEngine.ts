/**
 * GME music output pipeline.
 *
 * This is intentionally independent from SoundManager until original playlist,
 * track-offset and transition semantics have been ported and verified.
 */
export type MusicSlot = 'primary' | 'secondary';

export interface GmeMusicEngineOptions {
  moduleUrl: string;
  wasmUrl: string;
  workerUrl?: string;
  workletUrl?: string;
  onError?: (error: Error) => void;
  onUnderrun?: (missingFrames: number) => void;
  onTrackEnd?: (slot: MusicSlot, positionMs: number) => void;
}

interface PendingRequest {
  resolve: (value: number) => void;
  reject: (error: Error) => void;
}

export class GmeMusicEngine {
  private readonly worker: Worker;
  private readonly node: AudioWorkletNode;
  private readonly context: AudioContext;
  private readonly onError?: (error: Error) => void;
  private readonly onUnderrun?: (missingFrames: number) => void;
  private readonly onTrackEnd?: (slot: MusicSlot, positionMs: number) => void;
  private readonly pendingLoads = new Map<string, PendingRequest>();
  private nextRequestId = 1;
  private disposed = false;

  private constructor(
    context: AudioContext,
    worker: Worker,
    node: AudioWorkletNode,
    onError?: (error: Error) => void,
    onUnderrun?: (missingFrames: number) => void,
    onTrackEnd?: (slot: MusicSlot, positionMs: number) => void,
  ) {
    this.context = context;
    this.worker = worker;
    this.node = node;
    this.onError = onError;
    this.onUnderrun = onUnderrun;
    this.onTrackEnd = onTrackEnd;
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'loaded' && data.requestId) {
        const pending = this.pendingLoads.get(data.requestId);
        pending?.resolve(data.tracks);
        this.pendingLoads.delete(data.requestId);
      } else if (data.type === 'underrun') {
        this.onUnderrun?.(data.frames);
      } else if (data.type === 'track-ended') {
        this.onTrackEnd?.(data.slot, data.positionMs);
      } else if (data.type === 'error') {
        const error = new Error(data.error || 'GME worker error');
        if (data.requestId && this.pendingLoads.has(data.requestId)) {
          this.pendingLoads.get(data.requestId)?.reject(error);
          this.pendingLoads.delete(data.requestId);
        } else {
          this.onError?.(error);
        }
      }
    };
  }

  static async create(
    context: AudioContext,
    options: GmeMusicEngineOptions,
  ): Promise<GmeMusicEngine> {
    if (!context.audioWorklet || typeof AudioWorkletNode === 'undefined' || typeof Worker === 'undefined') {
      throw new Error('This browser does not support the GME AudioWorklet pipeline');
    }

    const worker = new Worker(
      options.workerUrl ?? '/audio/gme.worker.js',
      { type: 'module', name: 'smbc-gme-worker' },
    );
    try {
      await context.audioWorklet.addModule(options.workletUrl ?? '/audio/gme.worklet.js');
      await new Promise<void>((resolve, reject) => {
        const onMessage = ({ data }: MessageEvent) => {
          if (data.type === 'ready') {
            worker.removeEventListener('message', onMessage);
            resolve();
          } else if (data.type === 'error') {
            worker.removeEventListener('message', onMessage);
            reject(new Error(data.error || 'Unable to initialize GME'));
          }
        };
        worker.addEventListener('message', onMessage);
        worker.postMessage({ type: 'init', moduleUrl: options.moduleUrl, wasmUrl: options.wasmUrl, sampleRate: context.sampleRate });
      });

      // Connect the worklet only after WASM is ready; otherwise its initial
      // demand message could be lost and leave the output waiting forever.
      const node = new AudioWorkletNode(context, 'smbc-gme-output', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      const channel = new MessageChannel();
      node.port.postMessage({ type: 'connect', port: channel.port1 }, [channel.port1]);
      worker.postMessage({ type: 'connect', port: channel.port2 }, [channel.port2]);
      node.connect(context.destination);
      return new GmeMusicEngine(context, worker, node, options.onError, options.onUnderrun, options.onTrackEnd);
    } catch (error) {
      worker.terminate();
      throw error;
    }
  }

  async load(slot: MusicSlot, url: string): Promise<number> {
    this.assertActive();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Music request failed (${response.status}): ${url}`);
    const bytes = await response.arrayBuffer();
    this.assertActive();
    const requestId = String(this.nextRequestId++);
    const result = new Promise<number>((resolve, reject) => {
      this.pendingLoads.set(requestId, { resolve, reject });
    });
    this.worker.postMessage({ type: 'load', slot, bytes, requestId }, [bytes]);
    return result;
  }

  start(slot: MusicSlot, track = 0): void {
    this.post({ type: 'start', slot, track });
  }

  pause(slot: MusicSlot): void {
    this.post({ type: 'pause', slot });
  }

  resume(slot: MusicSlot): void {
    this.post({ type: 'resume', slot });
  }

  seek(slot: MusicSlot, milliseconds: number): void {
    this.post({ type: 'seek', slot, milliseconds: Math.max(0, milliseconds) });
  }

  fade(slot: MusicSlot, milliseconds: number): void {
    this.post({ type: 'fade', slot, milliseconds: Math.max(0, milliseconds) });
  }

  setSlotGain(slot: MusicSlot, gain: number): void {
    this.post({ type: 'gain', slot, gain });
  }

  setMasterGain(gain: number): void {
    this.post({ type: 'master-gain', gain: Math.max(0, Math.min(1, gain)) });
  }

  stop(slot: MusicSlot): void {
    this.post({ type: 'stop', slot });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.node.disconnect();
    this.node.port.close();
    this.worker.postMessage({ type: 'dispose' });
    this.worker.terminate();
    this.pendingLoads.forEach(({ reject }) => reject(new Error('GME engine disposed')));
    this.pendingLoads.clear();
  }

  private post(message: Record<string, unknown>): void {
    this.assertActive();
    this.worker.postMessage(message);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('GME engine has been disposed');
  }
}
