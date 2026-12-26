/**
 * Main-thread side of the music: the scene says every frame what should be playing and only changes are sent to the worklet.
 * Browsers only allow sound after a user gesture, so the audio starts with the first key press or click.
 */
import workletUrl from './musicWorklet.ts?worker&url';
import type { musicFor } from '../core/music.ts';
import type { WorkletMessage } from './musicWorklet.ts';

type Want = ReturnType<typeof musicFor>;
const VOLUME = 0.6; // GameSuperMarioBros.VOLUME = 60 (the other volume settings are Phase 5D)

let ctx: AudioContext | null = null;
let node: AudioWorkletNode | null = null;
let session: object | null = null, sent = 'stop', paused = false;
const files = new Map<string, Promise<Uint8Array>>();

const post = (msg: WorkletMessage) => node?.port.postMessage(msg);

const fetchBytes = async (url: string): Promise<ArrayBuffer> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
};

async function start(): Promise<void> {
  ctx = new AudioContext();
  await ctx.audioWorklet.addModule(workletUrl);
  const n = new AudioWorkletNode(ctx, 'smbc-music', { numberOfInputs: 0, outputChannelCount: [2] });
  n.connect(ctx.destination);
  const wasm = await fetchBytes('gme/gme.wasm');
  node = n;
  post({ type: 'init', wasm });
  sent = 'stop'; // whatever is wanted now is sent by the next update
}

function unlock(): void {
  if (!ctx) start().catch((e) => console.warn('[smbc] no music', e));
  else if (!paused) void ctx.resume();
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); else if (!paused) void ctx?.resume(); });
}

/** Pause menu: the music stops where it is. */
export function pauseMusic(value: boolean): void {
  if (value === paused) return;
  paused = value;
  void (value ? ctx?.suspend() : ctx?.resume());
}

/** `game` identifies the level being played: a new one (restart, next level) starts the music from the beginning. */
export function updateMusic(game: object, want: Want): void {
  if (!node) return;
  if (game !== session) { session = game; post({ type: 'stop' }); sent = 'stop'; }
  const key = want ? `${want.channel}:${want.song.file}:${want.song.track}` : 'stop';
  if (key === sent) return;
  sent = key;
  if (!want) { post({ type: 'stop' }); return; }
  const { file, track } = want.song;
  let data = files.get(file);
  if (!data) { data = fetchBytes(`assets/music/${file}`).then((b) => new Uint8Array(b)); files.set(file, data); }
  data.then((bytes) => { if (key === sent) post({ type: 'song', channel: want.channel, key: `${file}:${track}`, data: bytes, track, volume: VOLUME }); })
    .catch((e) => console.warn('[smbc] no music', e));
}
