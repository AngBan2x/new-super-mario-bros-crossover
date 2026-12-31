/**
 * Sound effects on the main thread. As in the original (SoundManager.recordSoundsPhase1) every console effect is rendered once
 * into a buffer; playing it is then just starting that buffer.
 */
import { onAudio, output } from './context.ts';
import { instantiateGme, type Gme } from './gme.ts';
import { decodeAdpcm } from '../core/adpcm.ts';
import { renderSfx } from './renderSfx.ts';
import { NSF_SFX, SAMPLE_SFX, sfxGain, type Sfx } from '../core/sfx.ts';
import { SMB_NES_FILE } from '../core/music.ts';
import type { CoinSound } from '../core/settings.ts';

/** SoundContainer.QUIET_COINS_VOLUME. */
const QUIET_COINS = 0.25;
let ctx: AudioContext | null = null;
const buffers = new Map<Sfx, AudioBuffer>();
const playing = new Map<Sfx, AudioBufferSourceNode>();

const fetchBytes = async (url: string): Promise<Uint8Array> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};

function store(name: Sfx, data: Float32Array<ArrayBuffer>, rate: number): void {
  const b = ctx!.createBuffer(1, Math.max(1, data.length), rate);
  b.copyToChannel(data, 0);
  buffers.set(name, b);
}

async function load(c: AudioContext): Promise<void> {
  ctx = c;
  for (const [name, s] of Object.entries(SAMPLE_SFX)) {
    fetchBytes(`assets/sounds/${s.file}`).then((d) => store(name as Sfx, new Float32Array(decodeAdpcm(d, s.samples)), s.rate))
      .catch((e) => console.warn('[smbc] no sound', e));
  }
  const gme: Gme = await instantiateGme((await fetchBytes('gme/gme.wasm')).slice());
  const nsf = await fetchBytes(`assets/music/${SMB_NES_FILE}`);
  for (const [name, track] of Object.entries(NSF_SFX)) {
    const data = renderSfx(gme, nsf, track - 1, c.sampleRate);
    if (data) store(name as Sfx, data, c.sampleRate);
    await new Promise((r) => setTimeout(r)); // let frames be drawn between effects
  }
}

onAudio((c) => { load(c).catch((e) => console.warn('[smbc] no sound effects', e)); });

function stop(name: Sfx): void {
  playing.get(name)?.stop();
  playing.delete(name);
}

function play(name: Sfx, loop = false, volume = sfxGain(name)): void {
  const buffer = buffers.get(name);
  if (!ctx || !buffer) return;
  stop(name);
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buffer; src.loop = loop; gain.gain.value = volume;
  src.connect(gain).connect(output(ctx));
  src.start();
  playing.set(name, src);
}

/** Plays and empties what the game asked for this frame; `tally` = the time is being turned into points (looping sound). */
export function updateSfx(wanted: Set<Sfx>, tally: boolean, enabled: boolean, coins: CoinSound = 'normal'): void {
  if (!enabled) { // SoundManager.playStoredSounds: what was asked for is dropped
    wanted.clear();
    for (const name of [...playing.keys()]) stop(name);
    return;
  }
  for (const name of wanted) play(name, false, name === 'coin' && coins !== 'normal' ? (coins === 'quiet' ? QUIET_COINS : 0) : sfxGain(name));
  wanted.clear();
  if (tally && !playing.has('points')) play('points', true);
  else if (!tally && playing.has('points')) stop('points');
}
