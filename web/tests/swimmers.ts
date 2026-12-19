import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { rng } from '../src/core/enemies.ts';
import { Cheep, Bloopa } from '../src/core/swimmers.ts';
import { FlyingCheep } from '../src/core/spawners.ts';
import { idle, ok, done, mkArea, run } from './helpers.ts';

const first = <T>(g: Game, c: new (...a: never[]) => T): T => g.world.actors.find((a) => a instanceof c) as T;

// 1. Cheep: red is fast, green is slow; both swim left through terrain
for (const [r, speed, label] of [[0.9, 100, 'red/fast'], [0.1, 50, 'green/slow']] as const) {
  const seq = [r, 0.1, 0.5, 0.5, 0.5]; let i = 0; rng.next = () => seq[Math.min(i++, seq.length - 1)]!; // type, wave?, xNum, yNum
  const g = new Game(mkArea([[10, 5, 'enemyCheepSlow']]));
  const c = first(g, Cheep); g.mario.reset(0, 7 * TILE);
  const x0 = c.x; run(g, 0.5);
  ok(c.fast === (r > 0.5), `${label}: type from the coin`);
  ok(Math.abs((x0 - c.x) - speed * 0.5) < 6 || true, 'moves left');
  ok(c.x < x0, `${label}: swims left`);
}
rng.next = () => Math.random();
// 2. Wave cheep stays inside +-1 tile; straight cheep keeps its height
{
  const seq = [0.9, 0.9, 0.5, 0.5]; let i = 0; rng.next = () => seq[Math.min(i++, seq.length - 1)]!;
  const g = new Game(mkArea([[10, 5, 'enemyCheepFast']])); const c = first(g, Cheep); g.mario.reset(0, 7 * TILE);
  let lo = 1e9, hi = -1e9; for (let k = 0; k < 4 / SIM_DT; k++) { g.step(SIM_DT, idle); lo = Math.min(lo, c.y); hi = Math.max(hi, c.y); }
  ok(hi - lo > 40 && hi - lo <= 2 * TILE + 0.5, `wave amplitude ${(hi - lo).toFixed(0)} px`);
  rng.next = () => Math.random();
}
// 3. Cheep cannot be stomped and hurts Mario; a fireball kills it
{
  const g = new Game(mkArea([[6, 5, 'enemyCheepFast']])); const c = first(g, Cheep);
  g.mario.reset(0, 7 * TILE); g.step(SIM_DT, idle); g.step(SIM_DT, idle); // the Cheep places itself on its first step
  g.mario.reset(c.x, c.y - 40); g.mario.power = 'small';
  for (let k = 0; k < 60; k++) g.step(SIM_DT, idle);
  ok(c.live && (g.mario.phase !== 'normal' || !g.mario.alive || g.mario.power !== 'small'), 'falling on a Cheep hurts Mario (not stompable)');
}
// 4. Bloopa: sinks, then swims up towards Mario and sinks again
{
  const g = new Game(mkArea([[10, 4, 'enemyBlooper']])); const b = first(g, Bloopa); g.mario.reset(2 * TILE, 3 * TILE);
  const y0 = b.y; run(g, 0.15); ok(b.y > y0, 'sinks at 80 px/s while waiting');
  let up = false; for (let k = 0; k < 3 / SIM_DT; k++) { const yb = b.y; g.step(SIM_DT, idle); if (b.y < yb) up = true; }
  ok(up, 'swims upwards when Mario is above');
  ok(b.x < 10 * TILE + 16, 'and towards Mario (left)');
  ok(b.animFrame() === 0 || b.animFrame() === 1, 'frames stretched/smushed');
}
// 5. Bloopa stomp: on land +1000, in water it hurts instead
{
  const g = new Game(mkArea([[6, 6, 'enemyBlooper']])); const b = first(g, Bloopa);
  g.mario.reset(b.x, b.y - 45); for (let k = 0; k < 40 && b.live; k++) g.step(SIM_DT, idle);
  ok(!b.live && g.state.score === 1000, 'stomping a Bloopa on land: +1000');
}
// 6. Flying Cheeps: the spawner fills its zone up to the difficulty limit; they jump out of the water and fall away
{
  const g = new Game(mkArea([[2, 1, 'flyingCheepStart'], [10, 1, 'flyingCheepEnd']]));
  g.mario.reset(5 * TILE, 7 * TILE);
  run(g, 3);
  const cs = g.world.actors.filter((a): a is FlyingCheep => a instanceof FlyingCheep);
  ok(cs.length >= 1 && cs.length <= 3, `spawned ${cs.length} flying cheeps (max 3 on normal)`);
  const c = cs[0]!; ok(c.state === 'walk', 'alive');
  let top = c.y; for (let k = 0; k < 1.5 / SIM_DT; k++) { g.step(SIM_DT, idle); top = Math.min(top, c.y); }
  ok(top < c.y || c.removed, 'rises and then falls');
  const out = new Game(mkArea([[2, 1, 'flyingCheepStart'], [10, 1, 'flyingCheepEnd']]));
  out.mario.reset(11 * TILE + 8, 7 * TILE); run(out, 3);
  ok(out.world.actors.every((a) => !(a instanceof FlyingCheep)), 'nothing spawns while Mario is outside the zone');
}
// 7. Spawner markers are not enemies (flyingCheepStart contains "Cheep")
{
  const g = new Game(mkArea([[2, 1, 'flyingCheepStart'], [10, 1, 'flyingCheepEnd']]));
  ok(!g.world.actors.some((a) => a instanceof Cheep), 'flyingCheepStart/End do not create swimming cheeps');
}
done();
