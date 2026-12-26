import { readFileSync, existsSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { NSF_SFX, SAMPLE_SFX, sfxGain, type Sfx } from '../src/core/sfx.ts';
import { GameState } from '../src/core/gameState.ts';
import { Fireball } from '../src/core/actors.ts';
import { Pickup } from '../src/core/pickups.ts';
import { makeEnemy } from '../src/core/enemyFactory.ts';
import { bounce, breakBrick } from '../src/core/blocks.ts';
import { decodeAdpcm } from '../src/core/adpcm.ts';
import { idle, ok, done } from './helpers.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1'); const area = lv.areas.get(lv.mainArea)!;
const fresh = () => { const g = new Game(area, { time: lv.time }); for (let i = 0; i < 120; i++) g.step(SIM_DT, idle); g.state.sfx.clear(); return g; };
const has = (g: Game, ...s: Sfx[]) => s.every((x) => g.state.sfx.has(x));

// Table: MusicInfo.SFX_* tracks of SuperMarioBrosVs.nsf and the two sampled sounds.
ok(NSF_SFX.coin === 26 && NSF_SFX.jumpSmall === 34 && NSF_SFX.stomp === 37 && NSF_SFX.pipe === 39 && NSF_SFX.flagPole === 41, 'NSF tracks (1-based)');
ok(SAMPLE_SFX.points.loop && !SAMPLE_SFX.bridgeBreak.loop, 'the time tally loops');
ok(Math.abs(sfxGain('coin') - 0.55 * 0.6 / 0.71) < 1e-9 && sfxGain('points') < sfxGain('bridgeBreak'), 'gains keep the original balance with the music');
for (const s of Object.values(SAMPLE_SFX)) ok(existsSync(`public/assets/sounds/${s.file}`), `${s.file} was extracted`);

{ const s = new GameState(); s.addCoin(); ok(s.sfx.has('coin'), 'coin'); s.addLife(); ok(s.sfx.has('newLife'), '1-up'); }
{ const g = fresh(); g.step(SIM_DT, { ...idle, jump: true }); ok(has(g, 'jumpSmall') && !g.state.sfx.has('jumpBig'), 'small jump'); }
{ const g = fresh(); g.mario.collect('mushroom'); for (let i = 0; i < 120; i++) g.step(SIM_DT, idle); g.state.sfx.clear();
  g.step(SIM_DT, { ...idle, jump: true }); ok(has(g, 'jumpBig'), 'big jump');
  g.state.sfx.clear(); for (let i = 0; i < 120; i++) g.step(SIM_DT, idle); g.mario.hit(); ok(has(g, 'pipe'), 'taking damage uses the pipe sound'); }
{ const g = fresh(); const p = new Pickup('star', { x: 0, y: 0 } as never); p.collect(g.world); ok(has(g, 'powerUp'), 'power-up pickup');
  g.state.sfx.clear(); new Pickup('oneUp', { x: 0, y: 0 } as never).collect(g.world); ok(has(g, 'newLife') && !g.state.sfx.has('powerUp'), '1-up mushroom'); }
{ const g = fresh(); const brick = g.world.entities.find((e) => e.kind === 'brick' && !e.block?.item)!;
  bounce(g.world, brick); ok(has(g, 'hitCeiling'), 'bumped block'); g.state.sfx.clear(); brick.block!.bouncing = false; breakBrick(g.world, brick); ok(has(g, 'brickBreak'), 'broken brick'); }
{ const g = fresh(); g.world.spawnItem('Mushroom', g.world.entities.find((e) => e.kind === 'itemBlock')!); ok(has(g, 'itemAppear'), 'item out of a block'); }
{ const g = fresh(); const goomba = makeEnemy({ kind: 'enemy', name: 'enemyGoomba', x: 300, y: 300, col: 9, row: 9 } as never, area.type)!; g.world.add(goomba);
  goomba.stomp(g.world, { streak: 0, thisCycle: false }); ok(has(g, 'stomp') && !g.state.sfx.has('kickShell'), 'stomp');
  g.state.sfx.clear(); const other = makeEnemy({ kind: 'enemy', name: 'enemyGoomba', x: 300, y: 300, col: 9, row: 9 } as never, area.type)!; g.world.add(other);
  other.die(g.world); ok(has(g, 'kickShell'), 'enemy killed'); }
{ const g = fresh(); g.world.add(new Fireball(g.mario.x, g.mario.y - TILE * 4, 1));
  let heard = false; for (let i = 0; i < 300; i++) { g.step(SIM_DT, idle); heard ||= g.state.sfx.has('hitCeiling'); } ok(heard, 'a fireball hitting a wall'); }
{ const g = fresh(); const p = g.world.pole!; g.mario.reset(p.x - 20, p.base); let heard = false;
  for (let i = 0; i < 120 && !heard; i++) { g.step(SIM_DT, { ...idle, right: true }); heard = g.state.sfx.has('flagPole'); } ok(heard, 'flag pole'); }

// Flash ADPCM: the sampled sounds decode to the sample count their length implies, and are not silent.
for (const s of Object.values(SAMPLE_SFX)) {
  const pcm = decodeAdpcm(new Uint8Array(readFileSync(`public/assets/sounds/${s.file}`)), s.samples);
  let peak = 0; for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  ok(s.samples - pcm.length <= 3 && peak > 0.05 && peak <= 1, `${s.file} decodes`);
}
done();
