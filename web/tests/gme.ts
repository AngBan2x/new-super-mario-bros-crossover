// libgme compiled to WebAssembly (tools/gme/build.sh), driven through the same Deck the AudioWorklet uses.
import { existsSync, readFileSync } from 'node:fs';
import { instantiateGme } from '../src/audio/gme.ts';
import { Deck } from '../src/audio/deck.ts';
import { renderSfx } from '../src/audio/renderSfx.ts';
import { NSF_SFX } from '../src/core/sfx.ts';
import { ok, done } from './helpers.ts';

const nsf = 'public/assets/music/GameSuperMarioBros_NSF.bin', spc = 'public/assets/music/GameSuperMarioBrosSnes_OverworldData.bin';
const gme = await instantiateGme(readFileSync('public/gme/gme.wasm'));
ok(gme.open(new Uint8Array(64), 44100) === null, 'data that is not music is rejected');
if (!existsSync(nsf)) { console.log('SKIP music assets not extracted'); done(); }
else {
  const data = readFileSync(nsf), deck = new Deck(gme, 44100);
  const L = new Float32Array(128), R = new Float32Array(128);
  const peak = (blocks: number) => { let m = 0; for (let i = 0; i < blocks; i++) { deck.render(L, R); for (const v of L) m = Math.max(m, Math.abs(v)); } return m; };
  const take = () => { const out: number[] = []; for (let i = 0; i < 40; i++) { deck.render(L, R); out.push(...L); } return out.join(); };
  ok(peak(10) === 0, 'silent with nothing loaded');
  const song = (channel: 'main' | 'minor', track: number) => deck.play({ channel, key: `smb:${track}`, data, track, volume: 0.6 });
  ok(song('main', 0) && peak(400) > 0.01, 'the overworld song renders sound');
  const next = take();
  deck.stop(); ok(peak(10) === 0, 'stop silences it');
  // Pausing the main player and coming back continues where it was.
  song('main', 0); peak(400); song('minor', 2); ok(peak(400) > 0.01, 'secondary area music');
  song('main', 0); ok(take() === next, 'returning to the main area resumes the song');
  deck.stop(); song('main', 0); ok(take() !== next, 'after a stop it starts over');
  if (existsSync(spc)) {
    deck.stop(); ok(deck.play({ channel: 'main', key: 'spc', data: readFileSync(spc), track: 0, volume: 1 }) && peak(2000) > 0.01, 'a SNES SPC file renders too');
  }
  // Every effect renders to a short, audible buffer.
  const bad: string[] = [], secs: string[] = [];
  for (const [name, track] of Object.entries(NSF_SFX)) {
    const fx = renderSfx(gme, data, track - 1, 44100);
    const t = (fx?.length ?? 0) / 44100;
    secs.push(`${name} ${t.toFixed(2)}`);
    if (!(t > 0.02 && t < 7)) bad.push(name);
  }
  console.log(secs.join(', '));
  ok(bad.length === 0, `every effect renders and ends ${bad.join()}`);
  done();
}
