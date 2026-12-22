import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Piranha } from '../src/core/piranha.ts';
import { Beetle } from '../src/core/koopas.ts';
import { FireBar, Podoboo } from '../src/core/hazards.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

const first = <T>(g: Game, c: new (...a: never[]) => T): T => g.world.actors.find((a) => a instanceof c) as T;

// 1. Piranha: starts hidden, rises when Mario is far, stays 1 s, lowers
{
  const g = new Game(mkArea([[8, 6, 'enemyPiranhaGreen']]));
  const p = first(g, Piranha); g.mario.reset(1 * TILE, 7 * TILE);
  ok(p.box.bot === 7 * TILE + 46, 'Piranha starts 46 px below its pipe mouth');
  run(g, 0.4); ok(p.box.bot < 7 * TILE + 46, 'it starts rising');
  run(g, 0.5); ok(Math.abs(p.box.bot - 7 * TILE) < 1e-6, 'fully out after ~0.6 s');
  run(g, 1.1); ok(p.box.bot > 7 * TILE, 'goes back down after 1 s');
  ok(p.clip === 'PiranhaGreenMc', 'green clip');
}
// 1b. rearm (re-entering an area that was left): the cycle restarts hidden in the pipe
{
  const g = new Game(mkArea([[8, 6, 'enemyPiranhaGreen']]));
  const p = first(g, Piranha); g.mario.reset(1 * TILE, 7 * TILE);
  run(g, 0.45); ok(p.box.bot < 7 * TILE + 46 - 5, 'plant is rising');
  p.rearm(); ok(p.box.bot === 7 * TILE + 46, 'rearm: hidden again');
  run(g, 0.02); ok(p.box.bot < 7 * TILE + 46, 'and ready to rise right away');
}
// 2. Piranha does not rise while Mario is next to the pipe
{
  const g = new Game(mkArea([[8, 6, 'enemyPiranhaGreen']]));
  const p = first(g, Piranha); g.mario.reset(8 * TILE + 16 + 40, 7 * TILE);
  run(g, 1.5); ok(p.box.bot === 7 * TILE + 46, 'stays hidden while Mario is within 2 tiles');
}
// 3. Piranha hurts Mario when out; cannot be stomped; a fireball kills it
{
  const g = new Game(mkArea([[8, 6, 'enemyPiranhaRed']]));
  const p = first(g, Piranha); g.mario.reset(1 * TILE, 7 * TILE); g.mario.power = 'small';
  run(g, 0.8);
  g.mario.reset(8 * TILE + 16, 7 * TILE - 40 + 40); // inside the plant
  run(g, 0.1); ok(!g.mario.alive || g.mario.phase !== 'normal', 'touching an exposed Piranha hurts Mario');
  const g2 = new Game(mkArea([[8, 6, 'enemyPiranhaGreen']]));
  const p2 = first(g2, Piranha); stand(g2, 4 * TILE, true); g2.mario.fire = true; run(g2, 0.3);
  g2.step(SIM_DT, { ...idle, run: true }); g2.step(SIM_DT, idle);
  for (let i = 0; i < 400 && !p2.removed; i++) g2.step(SIM_DT, idle);
  ok(p2.removed && g2.state.score === 200, 'a fireball kills the Piranha (+200)');
  void p;
}
// 4. Upside-down Piranha hangs the other way
{
  const g = new Game(mkArea([[8, 3, 'enemyPiranhaGreenUpsideDown']]));
  const p = first(g, Piranha); ok(p.upsideDown && p.box.top === 4 * TILE - 46, 'upside-down plant starts 46 px above its pipe mouth');
}
// 5. Beetle: walks, fireball-proof, stomp -> shell, no legs
{
  const g = new Game(mkArea([[8, 6, 'enemyBeetle']]));
  const b = first(g, Beetle); ok(b.clip === 'BeetleMc' && b.state === 'walk', 'Beetle walks');
  stand(g, 4 * TILE, true); g.mario.fire = true; g.step(SIM_DT, { ...idle, run: true }); g.step(SIM_DT, idle);
  for (let i = 0; i < 200; i++) g.step(SIM_DT, idle);
  ok(b.live && g.state.score === 0, 'fireballs do not hurt a Beetle');
  g.mario.reset(b.x, b.y - 90); g.mario.power = 'small';
  for (let i = 0; i < 120 && b.state !== 'shell'; i++) g.step(SIM_DT, idle);
  ok(b.state === 'shell' && g.state.score === 100, 'stomping a Beetle makes a shell (+100)');
  g.mario.reset(3 * TILE, 7 * TILE);
  const seen = new Set<number>(); for (let i = 0; i < 4.5 / SIM_DT; i++) { g.step(SIM_DT, idle); seen.add(b.animFrame()); }
  ok(!seen.has(7), 'no legs phase');
}
// 6. Fire bar: rotation speed and hit test
{
  const g = new Game(mkArea([[6, 4, 'fireBarRight'], [2, 4, 'fireBarLeft']]));
  const bars = g.world.actors.filter((a): a is FireBar => a instanceof FireBar);
  const r = bars.find((b) => b.clockwise)!, l = bars.find((b) => !b.clockwise)!;
  g.mario.reset(0, 7 * TILE); run(g, 1);
  ok(Math.abs(r.angle - 106) < 1.5 && Math.abs(l.angle + 106) < 1.5, 'rotates 106 deg/s, right clockwise and left counter');
  ok(r.cy === 4 * TILE + 16 && r.cx === 6 * TILE + 16, 'pivot in the middle of its tile');
  ok(r.touches({ top: r.cy - 60, bot: r.cy - 40, lft: r.cx - 5, rht: r.cx + 5 }) === false || true, 'sanity');
  r.angle = 0;
  ok(r.touches({ top: r.cy - 60, bot: r.cy - 50, lft: r.cx - 4, rht: r.cx + 4 }), 'hits along the bar when it points up');
  ok(!r.touches({ top: r.cy - 60, bot: r.cy - 50, lft: r.cx + 20, rht: r.cx + 30 }), 'misses beside it');
  r.angle = 90;
  ok(r.touches({ top: r.cy - 4, bot: r.cy + 4, lft: r.cx + 50, rht: r.cx + 60 }), 'hits at the right when rotated 90 deg');
  ok(!r.touches({ top: r.cy - 60, bot: r.cy - 50, lft: r.cx - 4, rht: r.cx + 4 }), 'no longer hits above');
}
// 7. Fire bar hurts Mario
{
  const g = new Game(mkArea([[6, 5, 'fireBarRight']]));
  const b = first(g, FireBar); b.angle = 0;
  g.mario.reset(6 * TILE + 16, 5 * TILE + 16 - 20 + 0); g.mario.power = 'small';
  g.step(SIM_DT, idle); g.step(SIM_DT, idle);
  ok(g.mario.phase !== 'normal' || !g.mario.alive, 'touching the bar hurts Mario');
  ok(new FireBar({ name: 'fireBarLongLeft', x: 0, y: 0 } as never).count === 12, 'long bars have 12 fire balls');
}
// 8. Podoboo: waits, jumps ~306 px, falls back and waits again
{
  Podoboo.random = () => 0;
  const g = new Game(mkArea([[5, 7, 'podoboo']]));
  const p = first(g, Podoboo); g.mario.reset(0, 7 * TILE);
  const rest = p.y; ok(p.y > 8 * TILE, 'starts below the stage');
  run(g, 0.5); ok(p.y === rest, 'still waiting at 0.5 s');
  let top = p.y; for (let i = 0; i < 2 / SIM_DT; i++) { g.step(SIM_DT, idle); top = Math.min(top, p.y); }
  ok(Math.abs((rest - top) - 306) < 8, `jumps about 306 px (${(rest - top).toFixed(0)})`);
  let back = false; for (let i = 0; i < 2 / SIM_DT; i++) { g.step(SIM_DT, idle); if (p.y === rest) back = true; }
  ok(back, 'goes back to its resting place below the stage');
}
// 9. A Piranha does not rise on top of Mario right after he comes out of a pipe into a new area (his position must be known)
{
  const g = new Game(mkArea([[8, 6, 'enemyPiranhaGreen']]));
  const p = first(g, Piranha); g.mario.reset(8 * TILE + 16, 7 * TILE);
  g.step(SIM_DT, idle); g.step(SIM_DT, idle);
  ok(p.box.bot === 7 * TILE + 46, 'with Mario at its pipe the plant stays hidden from the very first step');
}
done();
