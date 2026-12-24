/** Phase 4K: Barrel, Crab, Fly, FireEnemy, Icicle, SpikeTop (enemies/*.as). */
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Enemy, rng, ENEMY_WALK_SPEED } from '../src/core/enemies.ts';
import { Fireball } from '../src/core/actors.ts';
import { Barrel, Crab, Fly, FireEnemy, Icicle, SpikeTop } from '../src/core/specialEnemies.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

const first = (g: Game) => g.world.actors.find((a): a is Enemy => a instanceof Enemy)!;
const one = (name: string, col = 8, row = 6, extra: [number, number, string][] = []) => {
  const g = new Game(mkArea([[col, row, name], ...extra])); return { g, e: first(g) };
};
const shoot = (g: Game, e: Enemy) => e.hitByFireball(g.world, new Fireball(e.x - 40, e.y, 1));

// Factory
for (const [name, cls] of [['enemyBarrel', Barrel], ['enemyCrab', Crab], ['enemyFly', Fly], ['enemyFireEnemy', FireEnemy], ['enemyIcicle', Icicle], ['enemySpikeTop', SpikeTop]] as const)
  ok(one(name).e instanceof cls, `${name} is created`);

// Barrel
{
  const { g, e } = one('enemyBarrel'); run(g, 0.3);
  ok(e.vx === -ENEMY_WALK_SPEED && !e.stompable, 'Barrel walks and cannot be stomped');
  const frames = new Set<number>(); for (let i = 0; i < 60; i++) { g.step(SIM_DT, idle); frames.add(e.animFrame()); }
  ok(frames.size === 4, 'Barrel rolls through its 4 frames');
  shoot(g, e); ok(e.live && e.state !== 'die', 'Barrel is armored: fireballs do nothing');
  const floor = { id: 999, kind: 'ground', name: 'x', col: Math.floor(e.x / TILE) + 1, row: 7, x: (Math.floor(e.x / TILE) + 1) * TILE, y: 7 * TILE, props: {} } as never;
  e.x = (floor as { x: number }).x + 8; e.onBlockHit(g.world, floor);
  ok(e.live && e.vy === -350 && e.gravity === 1500 && e.vx > 0, 'a block hit from below bounces it (and turns it when left of the block)');
}
// SpikeTop
{
  const { g, e } = one('enemySpikeTop'); g.mario.x = 11 * TILE; run(g, 0.3);
  ok(e.vx === ENEMY_WALK_SPEED, 'SpikeTop heads towards Mario after landing');
  shoot(g, e); ok(e.live && !e.stompable, 'SpikeTop is armored and cannot be stomped');
}
// Crab
{
  const { g, e } = one('enemyCrab'); run(g, 0.3); g.mario.x = TILE;
  shoot(g, e);
  ok(e.live && (e as Crab).angry && Math.abs(e.vx + ENEMY_WALK_SPEED * 1.66) < 0.01, 'first fireball angers the Crab: faster, towards Mario');
  ok(e.animFrame() >= 2, 'angry frames');
  shoot(g, e); ok(e.state === 'die', 'second fireball kills it');
}
{
  const { g, e } = one('enemyCrab'); run(g, 0.3);
  const b = { id: 999, col: Math.floor(e.x / TILE), row: 7, x: Math.floor(e.x / TILE) * TILE, y: 7 * TILE, props: {} } as never;
  e.onBlockHit(g.world, b); ok(e.live && (e as Crab).angry && e.vy === -350, 'a block hit angers and bounces the Crab');
}
// FireEnemy
{
  const real = rng.next;
  const { g, e } = one('enemyFireEnemy', 6);
  rng.next = () => 0.9; run(g, 0.4); ok(e.vx === 0, 'FireEnemy stands still on a high roll');
  rng.next = () => 0.5; run(g, 0.4); ok(e.vx === ENEMY_WALK_SPEED, 'walks right on a middle roll');
  rng.next = () => 0.1; run(g, 0.4); ok(e.vx === -ENEMY_WALK_SPEED, 'walks left on a low roll');
  rng.next = real;
  for (let i = 0; i < 5; i++) shoot(g, e);
  ok(e.live, 'FireEnemy never dies from fireballs');
  e.hitByStar(g.world); ok(e.state === 'die', 'the star kills it');
}
// Fly
{
  const { g, e } = one('enemyFly', 8); stand(g, TILE);
  let jumps = 0, was = e.y, air = false, minY = e.y;
  for (let i = 0; i < 120; i++) { g.step(SIM_DT, idle); minY = Math.min(minY, e.y); const up = e.y < 7 * TILE - 1; if (up && !air) jumps++; air = up; was = e.y; }
  void was;
  ok(jumps >= 1 && 7 * TILE - minY > 35 && 7 * TILE - minY < 56, 'Fly hops (vy -240, gravity 560: about 51 px)');
  ok(e.x < 8 * TILE + 16 && !e.stompable, 'hops towards Mario and cannot be stomped');
  for (let i = 0; i < 200 && e.y < 7 * TILE; i++) g.step(SIM_DT, idle);
  g.step(SIM_DT, idle);
  ok(e.vx === 0 && e.animFrame() === 2, 'stands still after landing');
}
// Icicle
{
  const { g, e } = one('enemyIcicle', 9, 2); stand(g, 2 * TILE);
  run(g, 0.5); ok(e.y === 3 * TILE && e.vx === 0, 'Icicle hangs while Mario is far');
  ok(!e.collidesEnemies && e.shellProof, 'Icicle ignores other enemies and shells');
  g.mario.x = 7 * TILE; run(g, 0.3); ok(e.y > 3 * TILE, 'it falls once Mario is within 3 tiles');
  run(g, 2); ok(e.removed, 'and leaves through the floor');
}
{
  const { g, e } = one('enemyIcicle', 9, 2, [[9, 1, 'brick']]); stand(g, TILE);
  const brick = g.world.blockAt(9, 1)!; e.onBlockHit(g.world, brick); run(g, 0.3);
  ok(e.y > 3 * TILE && e.live, 'bumping the brick it hangs from makes it fall');
}
{
  const { g, e } = one('enemyIcicle'); shoot(g, e); ok(e.state === 'die', 'a fireball breaks the Icicle');
}
done();
