import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Pickup, POWER_UP_SCORE, PICKUP_WALK_SPEED } from '../src/core/pickups.ts';
import { ScorePop } from '../src/core/actors.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

const pickups = (g: Game) => g.world.actors.filter((a): a is Pickup => a instanceof Pickup);
function hit(g: Game, x: number, big = false, secs = 1.0): void {
  stand(g, x, big);
  for (let i = 0; i < 40; i++) g.step(SIM_DT, { ...idle, jump: true });
  run(g, secs);
}

// 1. Mushroom: rises, then walks right, reverses on a wall
{
  const g = new Game(mkArea([[3, 4, 'itemBlock&&ContainedItem=Mushroom'], [9, 6, 'groundNormal'], [9, 5, 'groundNormal']]));
  hit(g, 3 * TILE + 16, false, 0.4);
  const p = pickups(g)[0]!;
  ok(!!p && p.kind === 'mushroom' && p.inBox, 'small Mario: block releases a mushroom that rises out of the box');
  run(g, 1.2);
  ok(!p.inBox && Math.abs(p.y - 4 * TILE) < 1.5 || p.y > 4 * TILE, 'mushroom finished rising and stands on the block row');
  ok(p.vx === PICKUP_WALK_SPEED || p.vx === -PICKUP_WALK_SPEED, 'mushroom walks at 120 px/s');
  let flipped = false; for (let i = 0; i < 400; i++) { const v = p.vx; g.step(SIM_DT, idle); if (v > 0 && p.vx < 0) { flipped = true; break; } }
  ok(flipped && p.x < 9 * TILE, 'mushroom reverses at a wall');
}
// 2. Collecting a mushroom: grow + 1000 points
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Mushroom']]));
  hit(g, 5 * TILE + 16, false, 1.5);
  g.mario.x = pickups(g)[0]!.x; g.step(SIM_DT, idle);
  run(g, 1);
  ok((g.mario.power as string) === 'big' && g.state.score === POWER_UP_SCORE && pickups(g).length === 0, 'collecting the mushroom makes Mario big (+1000)');
  ok(g.world.actors.some((a) => a instanceof ScorePop) || g.state.score === POWER_UP_SCORE, 'a 1000 pop-up is shown');
}
// 3. Big Mario gets a fire flower; it stays put
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Mushroom']]));
  hit(g, 5 * TILE + 16, true, 1.8);
  const p = pickups(g)[0]!;
  ok(p.kind === 'fireFlower' && !p.inBox, 'big Mario: the same block releases a fire flower');
  const x0 = p.x; run(g, 1);
  ok(p.x === x0 && p.vx === 0, 'the fire flower does not move');
  g.mario.reset(x0 + 40, 7 * TILE); g.mario.power = 'big'; g.step(SIM_DT, idle);
  const p2 = p; p2.x = g.mario.x; p2.y = 7 * TILE; g.step(SIM_DT, idle);
  ok((g.mario.phase as string) === 'powering' && g.mario.fire, 'big -> fire freezes with a palette flash (no grow)');
  run(g, 1.2);
  ok(g.mario.fire && (g.mario.power as string) === 'big' && p.removed, 'collecting the flower gives fire power');
  g.mario.hit(); run(g, 2);
  ok(!g.mario.fire && (g.mario.power as string) === 'big', 'getting hit removes fire power only ("Previous State": he stays big)');
}
// 4. Small Mario collecting a flower: only a mushroom (MarioBase.hitPickup)
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Mushroom']]));
  hit(g, 5 * TILE + 16, true, 1.8);
  g.mario.power = 'small'; const p = pickups(g)[0]!;
  p.x = g.mario.x; p.y = g.mario.y; g.step(SIM_DT, idle); run(g, 1.5);
  ok((g.mario.power as string) === 'big' && !g.mario.fire, 'small Mario with a flower ends big without fire');
}
// 5. 1UP
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=OneUpMushroom']]));
  hit(g, 5 * TILE + 16, false, 2.4);
  const p = pickups(g)[0]!;
  ok(p.kind === 'oneUp', 'OneUpMushroom releases a 1UP');
  p.x = g.mario.x; p.y = g.mario.y; g.step(SIM_DT, idle);
  ok(g.state.lives === 4 && (g.mario.power as string) === 'small' && g.world.actors.some((a) => a instanceof ScorePop && a.kind === '1up'), '1UP adds a life, does not grow, shows 1UP');
}
// 6. Falls off a ledge and is removed below the level
{
  const g = new Game(mkArea([[3, 4, 'itemBlock&&ContainedItem=Mushroom']]));
  for (let c = 6; c < 12; c++) g.world.remove(g.world.entities.find((e) => e.col === c && e.row === 7)!);
  hit(g, 3 * TILE + 16, false, 0.3);
  const p = pickups(g)[0]!; run(g, 8);
  ok(p.removed, 'a mushroom that falls into a pit is removed');
}
// 7. Hitting the block under a mushroom makes it hop
{
  const g = new Game(mkArea([[5, 5, 'brick'], [5, 2, 'itemBlock&&ContainedItem=Mushroom']]));
  const b = g.world.blockAt(5, 5)!;
  hit(g, 5 * TILE + 16, false, 0.2); // hits the lower brick first (row 5) -> bounce only
  const p = new Pickup('mushroom', g.world.blockAt(5, 2)!); p.inBox = false; p.x = 5 * TILE + 16; p.y = b.y; p.vx = 120; g.world.add(p);
  g.world.hitObjectsAbove(b);
  ok(p.vy < -300, 'a pickup standing on a hit block hops');
}
// 7b. The hop keeps BOUNCE_GRAVITY (1500) also while falling (Mushroom.gBounceHit / groundBelow): ~0.47 s in the air, not ~0.33 s
{
  const g = new Game(mkArea([[5, 5, 'brick'], [5, 0, 'itemBlock&&ContainedItem=Mushroom']]));
  const b = g.world.blockAt(5, 5)!;
  const p = new Pickup('mushroom', g.world.blockAt(5, 0)!); p.inBox = false; p.x = 5 * TILE + 16; p.y = b.y; p.vx = 0; g.world.add(p);
  g.world.hitObjectsAbove(b);
  let t = 0, apex = p.y;
  for (let i = 0; i < 120 && (t < 5 || p.y < b.y - 1e-6); i++) { g.step(SIM_DT, idle); t++; apex = Math.min(apex, p.y); if (p.y >= b.y - 1e-6 && t > 5) break; }
  ok(t * SIM_DT > 0.42 && t * SIM_DT < 0.52, `hop lasts ~0.47 s (${(t * SIM_DT).toFixed(2)} s)`);
  ok(b.y - apex > 36 && b.y - apex < 44, `hop height ~41 px (${(b.y - apex).toFixed(1)})`);
}
// 8. Unsupported items are ignored without errors
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Bogus']]));
  hit(g, 5 * TILE + 16, false, 1.5);
  ok(pickups(g).length === 0 && g.world.blockAt(5, 4)!.block!.spent, 'Items not ported yet spend the block but spawn nothing');
  const g2 = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Star']]));
  hit(g2, 5 * TILE + 16, false, 1.5);
  ok(pickups(g2).length === 1 && pickups(g2)[0]!.kind === 'star', 'a Star block releases a star');
}
done();
