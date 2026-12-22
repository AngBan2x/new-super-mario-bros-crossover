// 4G.2: poison mushroom, clock, atom and Hudson bee (Character.hitPickup).
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { Enemy } from '../src/core/enemies.ts';
import { Pickup, pickupKindFor, type PickupKind } from '../src/core/pickups.ts';
import { ok, done, mkArea, run } from './helpers.ts';

function put(g: Game, kind: PickupKind, x: number, y: number): Pickup {
  const p = new Pickup(kind, { x: 0, y: 0 } as never); p.inBox = false; p.x = x; p.y = y; p.vx = 0; p.vy = 0; g.world.add(p); return p;
}
ok(pickupKindFor('PoisonMushroom', false) === 'poison' && pickupKindFor('Clock', false) === 'clock' && pickupKindFor('Atom', false) === 'atom' && pickupKindFor('HudsonBee', false) === 'bee', 'item names map to kinds');
// Clock: +100 time and 1000 points; atom/bee: points; static ones do not walk.
{
  const g = new Game(mkArea([]));
  g.mario.reset(3 * TILE, 7 * TILE);
  const t0 = g.state.time, s0 = g.state.score;
  put(g, 'clock', 3 * TILE, 7 * TILE); run(g, 0.05);
  ok(g.state.time - t0 >= 99 && g.state.score - s0 === 1000, `clock: +100 time and 1000 pts (${g.state.time - t0}, ${g.state.score - s0})`);
  const s1 = g.state.score; put(g, 'bee', 3 * TILE, 7 * TILE); run(g, 0.05);
  ok(g.state.score - s1 === 8000, 'Hudson bee: 8000 pts');
  const f = put(g, 'clock', 10 * TILE, 7 * TILE); run(g, 0.5); ok(f.x === 10 * TILE, 'static pickups do not walk');
}
// Poison: damages (big -> small, small -> dies), no score, ignored with star power; it walks.
{
  const g = new Game(mkArea([]));
  g.mario.reset(3 * TILE, 7 * TILE); g.mario.power = 'big';
  const s0 = g.state.score; put(g, 'poison', 3 * TILE, 7 * TILE); run(g, 0.05);
  ok(g.mario.phase === 'shrinking' && g.state.score === s0, 'poison shrinks big Mario, no score');
  const g2 = new Game(mkArea([]));
  g2.mario.reset(3 * TILE, 7 * TILE); put(g2, 'poison', 3 * TILE, 7 * TILE); run(g2, 0.05);
  ok(!g2.mario.alive || g2.mario.phase === 'dying', 'poison kills small Mario');
  const g3 = new Game(mkArea([]));
  g3.mario.reset(3 * TILE, 7 * TILE); g3.mario.activateStar(); put(g3, 'poison', 3 * TILE, 7 * TILE); run(g3, 0.05);
  ok(g3.mario.alive && g3.mario.phase === 'normal', 'poison does nothing under star power');
  const p = put(g3, 'poison', 10 * TILE, 7 * TILE); p.vx = 120; run(g3, 0.3); ok(p.x > 10 * TILE + 20, 'poison walks');
}
// Atom: kills the enemies on screen only, each for its star score.
{
  const g = new Game(mkArea([[1, 6, 'enemyGoomba'], [10, 6, 'enemyGoomba']]));
  g.mario.reset(3 * TILE, 7 * TILE); g.viewLeft = 300;
  const s0 = g.state.score; put(g, 'atom', 3 * TILE, 7 * TILE); run(g, 0.05);
  const es = g.world.actors.filter((a): a is Enemy => a instanceof Enemy);
  ok(es[0]!.live && !es[1]!.live, 'atom kills the on-screen Goomba only');
  ok(g.state.score - s0 === 1000 + 100, `score: 1000 + enemy star score (${g.state.score - s0})`);
}
done();
