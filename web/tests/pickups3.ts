// 4G.3: Exploding Rabbit, Hammer and Wing pickups.
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { Enemy } from '../src/core/enemies.ts';
import { HammerWeapon } from '../src/core/hammer.ts';
import { Pickup, pickupKindFor, type PickupKind } from '../src/core/pickups.ts';
import { ok, done, mkArea, run } from './helpers.ts';

function put(g: Game, kind: PickupKind, x: number, y: number): Pickup {
  const p = new Pickup(kind, { x: 0, y: 0 } as never); p.inBox = false; p.x = x; p.y = y; p.vx = 0; p.vy = 0; g.world.add(p); return p;
}
ok(pickupKindFor('ExplodingRabbit', false) === 'rabbit' && pickupKindFor('Hammer', false) === 'hammer' && pickupKindFor('Wing', false) === 'wing', 'item names map to kinds');
{ // Rabbit: small Mario becomes big with fire; big becomes fire.
  const g = new Game(mkArea([]));
  g.mario.reset(3 * TILE, 7 * TILE); const s0 = g.state.score; put(g, 'rabbit', 3 * TILE, 7 * TILE); run(g, 3);
  ok(g.mario.power === 'big' && g.mario.fire && g.state.score - s0 === 1000, `rabbit: small -> big + fire, 1000 pts (${g.mario.power}, ${g.mario.fire})`);
  const g2 = new Game(mkArea([])); g2.mario.reset(3 * TILE, 7 * TILE); g2.mario.power = 'big';
  put(g2, 'rabbit', 3 * TILE, 7 * TILE); run(g2, 3); ok(g2.mario.fire, 'rabbit: big -> fire');
}
{ // Wing: 1000 pts and the 10 s timer.
  const g = new Game(mkArea([])); g.mario.reset(3 * TILE, 7 * TILE); const s0 = g.state.score;
  put(g, 'wing', 3 * TILE, 7 * TILE); run(g, 0.05);
  ok(g.state.score - s0 === 1000 && g.wingTime > 9.9, 'wing: 1000 pts and 10 s timer');
  run(g, 10.1); ok(g.wingTime === 0, 'the wing timer runs out');
}
{ // Hammer: 1000 pts, follows Mario for 10 s, kills enemies it touches (above and side frames).
  const g = new Game(mkArea([[6, 6, 'enemyGoomba']]));
  g.mario.reset(3 * TILE, 7 * TILE); g.mario.power = 'big'; const s0 = g.state.score;
  put(g, 'hammer', 3 * TILE, 7 * TILE); run(g, 0.05);
  ok(!!g.hammer && g.state.score - s0 === 1000, 'hammer: 1000 pts and the weapon appears');
  const h = g.hammer!;
  const seen = new Set<boolean>(); for (let i = 0; i < 60; i++) { run(g, 1 / 60); seen.add(h.above); }
  ok(seen.size === 2, 'it alternates between the above and side frames');
  ok(Math.abs(h.x - g.mario.x) < 40, 'it stays with Mario');
  const gm = g.world.actors.filter((a): a is Enemy => a instanceof Enemy);
  gm[0]!.x = g.mario.x + 24; gm[0]!.y = g.mario.y; for (let i = 0; i < 30; i++) run(g, 1 / 60);
  ok(!gm[0]!.live, 'an enemy next to Mario dies');
  run(g, 10); ok(g.hammer === null && !g.world.actors.some((a) => a instanceof HammerWeapon), 'after 10 s the hammer disappears');
}
{ // HammerWeapon keeps CustomMovieClip's default mainAnimTmr = ANIM_SLOW_TMR: one swap per 133 ms (4 frames of 30 fps), not every frame.
  const g = new Game(mkArea([])); g.mario.reset(3 * TILE, 7 * TILE);
  put(g, 'hammer', 3 * TILE, 7 * TILE); run(g, 0.05);
  const h = g.hammer!, swaps: number[] = []; let last = h.above;
  for (let i = 0; i < 120; i++) { run(g, 1 / 60); if (h.above !== last) { swaps.push(i); last = h.above; } }
  const gaps = swaps.slice(1).map((v, i) => v - swaps[i]!);
  ok(gaps.length > 8 && gaps.every((n) => n >= 7 && n <= 9), `hammer swaps every 8 steps (${gaps.join(',')})`);
}
done();
