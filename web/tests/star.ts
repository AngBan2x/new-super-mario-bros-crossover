// 4G.1: Star pickup (Star.as) and star power (Character.starPwr).
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { Enemy } from '../src/core/enemies.ts';
import { Pickup, STAR_BOUNCE } from '../src/core/pickups.ts';
import { STAR_TOTAL_TIME } from '../src/entities/mario.ts';
import { ok, done, mkArea, run } from './helpers.ts';

const goomba = (c: number) => [c, 6, 'enemyGoomba'] as [number, number, string];

// 1. A free star bounces at -500 px/s and walks at 120 px/s, turning at walls.
{
  const g = new Game(mkArea([[11, 6, 'groundNormal'], [11, 5, 'groundNormal'], [11, 4, 'groundNormal'], [11, 3, 'groundNormal'], [11, 2, 'groundNormal']]));
  g.mario.reset(2 * TILE, 7 * TILE);
  const st = new Pickup('star', { x: 5 * TILE, y: 5 * TILE } as never); g.world.add(st);
  run(g, 1.2); // rises out of the "block", walks right
  ok(st.vx === 120 || st.vx === -120, `star walks at 120 px/s (${st.vx})`);
  let vyMin = 0, bounced = false; let prevY = st.y;
  for (let i = 0; i < 240; i++) { run(g, 1 / 60); vyMin = Math.min(vyMin, st.vy); if (st.y < prevY && st.vy < -STAR_BOUNCE + 60) bounced = true; prevY = st.y; }
  ok(vyMin <= -STAR_BOUNCE + 1 && bounced, `bounces off the ground at -${STAR_BOUNCE} px/s (min vy ${vyMin.toFixed(0)})`);
  ok(st.x < 10 * TILE - 14, 'does not pass through the wall');
}
// 2. Touching it gives star power: 1000 points, no damage, enemies die for scoreStar.
{
  const g = new Game(mkArea([goomba(8)]));
  g.mario.reset(3 * TILE, 7 * TILE);
  const st = new Pickup('star', { x: 3 * TILE, y: 7 * TILE } as never); (st as never as { inBox: boolean }).inBox = false; st.x = 3 * TILE + 16; st.y = 7 * TILE; g.world.add(st);
  const p0 = g.state.score;
  run(g, 0.1);
  ok(g.mario.star && g.state.score - p0 >= 1000, 'star power starts and gives 1000 points');
  g.mario.hit(); ok(g.mario.alive && g.mario.power === 'small', 'damage does nothing under star power');
  const e = g.world.actors.find((a): a is Enemy => a instanceof Enemy)!;
  e.x = g.mario.x + 8; e.y = g.mario.y;
  const p1 = g.state.score; run(g, 0.1);
  ok(!e.live && g.state.score - p1 === 100, `the Goomba dies for scoreStar (${g.state.score - p1})`);
  // Timers: 9.5 s + 1.2 s + 1.3 s.
  run(g, STAR_TOTAL_TIME - 0.5); ok(g.mario.star, 'still on just before 12 s');
  run(g, 1); ok(!g.mario.star, 'star power ends after 12 s');
}
// 3. Dying ends the star.
{
  const g = new Game(mkArea([]));
  g.mario.reset(3 * TILE, 7 * TILE); g.mario.activateStar(); g.mario.die(true);
  ok(!g.mario.star, 'dying clears the star power');
}
done();
