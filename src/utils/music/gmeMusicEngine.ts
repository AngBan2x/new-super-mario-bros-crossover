/**
 * GME music output pipeline.
 *
 * SoundManager owns playlist selection and transitions; this class owns bank loading,
 * GME worker lifecycle and playback commands. The original track offset is applied here.
 */
export type MusicSlot = 'primary' | 'secondary' | 'tertiary';

/** The original Flash GME emulator was created at a fixed 44.1 kHz. */
export const ORIGINAL_GME_SAMPLE_RATE = 44_100;

/** SoundManager adds MusicInfo.TRACK_OFFSET (-1) before calling gme_start_track. */
export const ORIGINAL_GME_TRACK_OFFSET = -1;

export function toGmeTrackIndex(originalTrack: number): number {
  return Math.max(0, Math.trunc(originalTrack) + ORIGINAL_GME_TRACK_OFFSET);
}

export interface GmeMusicEngineOptions {
  moduleUrl: string;
  wasmUrl: string;
  workerUrl?: string;
  workletUrl?: string;
  onError?: (error: Error) => void;
  onUnderrun?: (missingFrames: number) => void;
  onTrackEnd?: (slot: MusicSlot, positionMs: number) => void;
}

const MUSIC_RESOURCE_CACHE = new Map<string, Promise<ArrayBuffer>>();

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
  private readonly pendingPositions = new Map<string, PendingRequest>();
  private readonly loadedSlots = new Map<MusicSlot, { url: string; tracks: number }>();
  private readonly slotLoads = new Map<MusicSlot, { url: string; promise: Promise<number> }>();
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
      } else if (data.type === 'position' && data.requestId) {
        this.pendingPositions.get(data.requestId)?.resolve(data.positionMs);
        this.pendingPositions.delete(data.requestId);
      } else if (data.type === 'underrun') {
        this.onUnderrun?.(data.frames);
      } else if (data.type === 'track-ended') {
        this.onTrackEnd?.(data.slot, data.positionMs);
      } else if (data.type === 'error') {
        const error = new Error(data.error || 'GME worker error');
        if (data.requestId && this.pendingLoads.has(data.requestId)) {
          this.pendingLoads.get(data.requestId)?.reject(error);
          this.pendingLoads.delete(data.requestId);
        } else if (data.requestId && this.pendingPositions.has(data.requestId)) {
          this.pendingPositions.get(data.requestId)?.reject(error);
          this.pendingPositions.delete(data.requestId);
        } else {
          this.onError?.(error);
        }
      }
    };
  }

  static preload(url: string): Promise<ArrayBuffer> {
    let cached = MUSIC_RESOURCE_CACHE.get(url);
    if (!cached) {
      cached = fetch(url).then((response) => {
        if (!response.ok) throw new Error(`Music request failed (${response.status}): ${url}`);
        return response.arrayBuffer();
      }).catch((error) => {
        MUSIC_RESOURCE_CACHE.delete(url);
        throw error;
      });
      MUSIC_RESOURCE_CACHE.set(url, cached);
    }
    return cached;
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
    const inFlight = this.slotLoads.get(slot);
    if (inFlight) {
      if (inFlight.url === url) return inFlight.promise;
      await inFlight.promise.catch(() => undefined);
    }
    const loaded = this.loadedSlots.get(slot);
    if (loaded?.url === url) return loaded.tracks;

    const bytesPromise = GmeMusicEngine.preload(url);

    const promise = (async () => {
      const bytes = await bytesPromise;
      this.assertActive();
      const requestId = String(this.nextRequestId++);
      const result = new Promise<number>((resolve, reject) => {
        this.pendingLoads.set(requestId, { resolve, reject });
      });
      const transferable = bytes.slice(0);
      this.worker.postMessage({ type: 'load', slot, bytes: transferable, requestId }, [transferable]);
      const tracks = await result;
      this.loadedSlots.set(slot, { url, tracks });
      return tracks;
    })();
    this.slotLoads.set(slot, { url, promise });
    try {
      return await promise;
    } finally {
      if (this.slotLoads.get(slot)?.promise === promise) this.slotLoads.delete(slot);
    }
  }

  async getPosition(slot: MusicSlot): Promise<number> {
    this.assertActive();
    const requestId = String(this.nextRequestId++);
    const result = new Promise<number>((resolve, reject) => {
      this.pendingPositions.set(requestId, { resolve, reject });
    });
    this.worker.postMessage({ type: 'tell', slot, requestId });
    return result;
  }

  /** Accepts the original ActionScript Song.track value (normally 1-based). */
  start(slot: MusicSlot, originalTrack = -1): void {
    this.post({ type: 'start', slot, track: toGmeTrackIndex(originalTrack) });
  }

  pause(slot: MusicSlot): void {
    if (!this.loadedSlots.has(slot)) return;
    this.post({ type: 'pause', slot });
  }

  resume(slot: MusicSlot): void {
    if (!this.loadedSlots.has(slot)) return;
    this.post({ type: 'resume', slot });
  }

  seek(slot: MusicSlot, milliseconds: number): void {
    this.post({ type: 'seek', slot, milliseconds: Math.max(0, milliseconds) });
  }

  /** Sets the absolute playback position at which libgme begins its built-in fade. */
  setFadeStart(slot: MusicSlot, startMilliseconds: number): void {
    this.post({ type: 'fade-start', slot, startMilliseconds: Math.max(0, startMilliseconds) });
  }

  setSlotGain(slot: MusicSlot, gain: number): void {
    this.post({ type: 'gain', slot, gain });
  }

  setMasterGain(gain: number): void {
    this.post({ type: 'master-gain', gain: Math.max(0, Math.min(1, gain)) });
  }

  stop(slot: MusicSlot): void {
    this.post({ type: 'stop', slot });
    this.loadedSlots.delete(slot);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.node.disconnect();
    this.node.port.close();
    this.worker.postMessage({ type: 'dispose' });
    this.worker.terminate();
    this.pendingLoads.forEach(({ reject }) => reject(new Error('GME engine disposed')));
    this.pendingPositions.forEach(({ reject }) => reject(new Error('GME engine disposed')));
    this.pendingLoads.clear();
    this.pendingPositions.clear();
    this.loadedSlots.clear();
    this.slotLoads.clear();
  }

  private post(message: Record<string, unknown>): void {
    this.assertActive();
    this.worker.postMessage(message);
  }

  private assertActive(): void {
    if (this.disposed) throw new Error('GME engine has been disposed');
  }
}
