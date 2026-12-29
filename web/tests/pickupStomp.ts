// A power-up and a stomp resolved in the same step: the original runs every hit test of a frame before freezing.
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Pickup } from '../src/core/pickups.ts';
import { Goomba } from '../src/core/enemies.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

for (const [kind, big] of [['mushroom', false], ['fireFlower', true]] as const) {
  const g = new Game(mkArea([[6, 6, 'enemyGoomba']]));
  stand(g, 2 * TILE, big);
  g.viewLeft = 0;
  run(g, 0.1);
  const e = g.world.actors.find((a): a is Goomba => a instanceof Goomba)!;
  // Mario falls on the Goomba and, in the very same step, reaches the power-up.
  g.mario.x = e.x; g.mario.y = e.box.top - 1; g.mario.vy = 200; g.mario.onGround = false;
  const p = new Pickup(kind, g.world.entities[0]!);
  p.inBox = false; p.x = e.x; p.y = e.box.top; p.vx = 0; p.vy = 0;
  g.world.add(p);
  g.step(SIM_DT, idle);
  ok(p.removed, `${kind}: the power-up is collected`);
  ok(e.state === 'squashed', `${kind}: the Goomba is stomped in the same step`);
  run(g, 3);
  ok(g.mario.alive && (g.mario.power as string) === 'big' && g.mario.fire === big, `${kind}: Mario keeps the power-up, undamaged`);
}
done();
