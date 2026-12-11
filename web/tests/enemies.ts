import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Enemy, Goomba, stompPoints, ENEMY_WALK_SPEED } from '../src/core/enemies.ts';
import { ScorePop, StarBurst } from '../src/core/actors.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

const enemies = (g: Game) => g.world.actors.filter((a): a is Enemy => a instanceof Enemy);
const goomba = (c: number) => [c, 6, 'enemyGoomba'] as [number, number, string];

// 0. Stomp points: streak table, life from the 11th, double stomp
ok(stompPoints(1, 100, false) === 100 && stompPoints(3, 100, false) === 400 && stompPoints(10, 100, false) === 8000, 'stomp streak: 100, 200, 400 ... 8000');
ok(stompPoints(11, 100, false) === 0, 'the 11th stomp in a row is a life');
ok(stompPoints(1, 100, true) === 400 && stompPoints(5, 100, true) === 800, 'two Goombas in one cycle give at least 400');

// 1. Placement and walking
{
  const g = new Game(mkArea([goomba(8)]));
  const e = enemies(g)[0]!;
  ok(e instanceof Goomba && e.x === 8 * TILE + 16 && e.y === 7 * TILE, 'Goomba placed centred on its tile with feet on the tile bottom');
  ok(e.vx === -ENEMY_WALK_SPEED, 'Goomba walks left at 65 px/s');
  const x0 = e.x; run(g, 0.5);
  ok(Math.abs(e.x - (x0 - ENEMY_WALK_SPEED * 0.5)) < 1.5 && e.y === 7 * TILE, 'walks on the ground without sinking');
}
// 2. Walls reverse it
{
  const g = new Game(mkArea([goomba(5), [3, 6, 'groundNormal']]));
  const e = enemies(g)[0]!; run(g, 2);
  ok(e.vx > 0 && e.x > 4 * TILE, 'Goomba turns around at a wall');
}
// 3. Falls off a ledge
{
  const g = new Game(mkArea([[4, 6, 'groundNormal'], [4, 5, 'enemyGoomba']]));
  const e = enemies(g)[0]!; ok(e.y === 6 * TILE, 'starts on the block');
  run(g, 1.5); ok(e.y === 7 * TILE, 'walks off the ledge and lands on the ground');
}
// 4. Frozen while off screen, active near it
{
  const g = new Game(mkArea([goomba(9)]));
  const e = enemies(g)[0]!; g.world.viewLeft = 0; // screen 0..512, margin 64 -> x=304 is on screen
  g.world.viewLeft = -1000; const x0 = e.x; run(g, 0.5);
  ok(e.x === x0, 'an enemy beyond 2 tiles of the screen stays frozen');
  g.world.viewLeft = 0; run(g, 0.5); ok(e.x < x0, 'it moves once the screen reaches it');
}
// 5. Stomp: bounce, points, squashed, removed after 750 ms
{
  const g = new Game(mkArea([goomba(6)]));
  const e = enemies(g)[0]!;
  g.mario.reset(e.x, e.y - 90); g.mario.power = 'small';
  let stomped = false; for (let i = 0; i < 90 && !stomped; i++) { g.step(SIM_DT, idle); stomped = e.state === 'squashed'; }
  ok(stomped, 'falling on a Goomba squashes it');
  ok(g.state.score === 100 && g.world.actors.some((a) => a instanceof ScorePop), 'stomp gives 100 and a pop-up');
  ok(g.mario.vy < 0 && g.mario.vy >= -300 && (g.mario.phase as string) === 'normal', 'Mario bounces up (300 px/s)');
  run(g, 0.9); ok(enemies(g).length === 0, 'the squashed Goomba disappears after 750 ms');
}
// 6. Touching from the side hurts: small Mario dies, big shrinks
{
  const g = new Game(mkArea([goomba(5)]));
  stand(g, 2 * TILE); g.mario.power = 'big';
  for (let i = 0; i < 180 && (g.mario.power as string) === 'big'; i++) g.step(SIM_DT, { ...idle, right: true });
  ok((g.mario.power as string) === 'small' || (g.mario.phase as string) === 'shrinking', 'big Mario walking into a Goomba shrinks');
  const g2 = new Game(mkArea([goomba(5)]));
  stand(g2, 2 * TILE);
  for (let i = 0; i < 180 && (g2.mario.phase as string) === 'normal'; i++) g2.step(SIM_DT, { ...idle, right: true });
  ok((g2.mario.phase as string) === 'dying', 'small Mario walking into a Goomba dies');
}
// 7. Two Goombas colliding turn around
{
  const g = new Game(mkArea([goomba(3), goomba(6)]));
  const [a, b] = enemies(g) as [Enemy, Enemy]; a.vx = ENEMY_WALK_SPEED; b.vx = -ENEMY_WALK_SPEED;
  run(g, 1.5);
  ok(a.vx < 0 && b.vx > 0, 'Goombas walking into each other reverse');
}
// 8. Fireball kills: 100 points, star burst, flipped and falling
{
  const g = new Game(mkArea([goomba(8)]));
  stand(g, 4 * TILE, true); g.mario.fire = true;
  const e = enemies(g)[0]!; e.vx = 0; // keep it still in front of Mario
  g.step(SIM_DT, { ...idle, run: true }); g.step(SIM_DT, idle);
  for (let i = 0; i < 300 && e.state === 'walk'; i++) g.step(SIM_DT, idle);
  ok(e.state === 'die' && g.state.score === 100, 'a fireball kills the Goomba (+100)');
  ok(g.world.actors.some((a) => a instanceof StarBurst), 'a star burst appears');
  ok(e.vy < 0 || e.y > 7 * TILE - 30, 'the dead Goomba hops');
  run(g, 3); ok(enemies(g).length === 0, 'the dead Goomba falls out of the level');
}
// 9. A Goomba standing on a bumped block dies (+100), flipped and lifted by its bitmap height
{
  const g = new Game(mkArea([[4, 5, 'brick'], [4, 4, 'enemyGoomba']]));
  const e = enemies(g)[0]!; e.vx = 0;
  stand(g, 4 * TILE + 16); let y0 = e.y;
  for (let i = 0; i < 60 && e.state === 'walk'; i++) { y0 = e.y; g.step(SIM_DT, { ...idle, jump: true }); }
  ok(e.state === 'die' && g.state.score >= 100, 'bumping the block under a Goomba kills it');
  ok(Math.abs((y0 - e.y) - 48) < 4, 'the flipped Goomba is lifted by its bitmap height (ny -= height)');
}
// 10. Each Goomba has its own animation counter: frozen off screen, ticking every 133 ms on screen, not in phase
{
  const g = new Game(mkArea([goomba(8), goomba(10)]));
  const [a, b] = enemies(g) as [Enemy, Enemy];
  g.world.viewLeft = 0; a.vx = b.vx = 0; // keep them in place; only the frame counter matters
  const seen = new Set<number>(); for (let i = 0; i < 60; i++) { g.step(SIM_DT, idle); seen.add(a.animFrame()); }
  ok(seen.has(0) && seen.has(1) && !seen.has(2), 'walk cycle alternates between the two walk frames');
  g.world.viewLeft = -2000; const f = b.animFrame(); run(g, 0.5);
  ok(b.animFrame() === f, 'the counter does not advance while the Goomba is off screen');
  g.world.viewLeft = 0; const seen2 = new Set<number>(); for (let i = 0; i < 30; i++) { g.step(SIM_DT, idle); seen2.add(b.animFrame()); }
  ok(seen2.size === 2, 'back on screen it keeps cycling');
  // measured period: the walk frame changes every 8 frames at 60 Hz (133 ms), as in the original recording
  g.world.viewLeft = 0; let changes = 0, prev = a.animFrame(); const gaps: number[] = []; let last = 0;
  for (let i = 1; i <= 120; i++) { g.step(SIM_DT, idle); const f2 = a.animFrame(); if (f2 !== prev) { changes++; if (last) gaps.push(i - last); last = i; prev = f2; } }
  ok(changes >= 14 && changes <= 16 && gaps.every((x) => x === 8 || x === 7 || x === 9), 'the walk frame changes every ~133 ms (8 steps at 60 Hz)');
}
// 11. Fireballs live until their whole clip (68 px wide) is off the screen
{
  const g = new Game(mkArea([]));
  g.world.viewLeft = 0; stand(g, 8 * TILE, true); g.mario.fire = true;
  const fbs = () => g.world.actors.filter((a) => a.type === 'fireball');
  g.step(SIM_DT, { ...idle, run: true }); g.step(SIM_DT, idle);
  const fb = fbs()[0]!; fb.x = 512 + 20; fb.y = 100; fb.vy = 0; g.step(SIM_DT, idle);
  ok(!fb.removed, 'a fireball partly on screen at the right edge is still alive');
  fb.x = 512 + 36; g.step(SIM_DT, idle);
  ok(fb.removed, 'once all of it is past the right edge it is removed');
}
done();
