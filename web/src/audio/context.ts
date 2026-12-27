/**
 * The one AudioContext of the game. Browsers only allow sound after a user gesture, so it is created by the first key press or
 * click; whoever needs it registers a callback with `onAudio`.
 */
import { MASTER_VOLUME } from '../core/sfx.ts';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
const waiting: ((c: AudioContext) => void)[] = [];

/** Where everything that sounds connects: the master volume, then the speakers. */
export function output(c: AudioContext): GainNode {
  if (!out) { out = c.createGain(); out.gain.value = MASTER_VOLUME; out.connect(c.destination); }
  return out;
}

export function onAudio(start: (c: AudioContext) => void): void { if (ctx) start(ctx); else waiting.push(start); }

function unlock(): void {
  if (ctx) { void ctx.resume(); return; }
  const c = ctx = new AudioContext();
  for (const start of waiting.splice(0)) start(c);
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);
  document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx?.suspend() : ctx?.resume()); });
}
