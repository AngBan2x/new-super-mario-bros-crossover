import { Game } from '../src/core/game.ts';
import { Fireball } from '../src/core/actors.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { mkArea, stand, ok, done, idle } from './helpers.ts';

const fb = (g: Game) => g.world.actors.filter((a): a is Fireball => a instanceof Fireball && !a.removed);
const press = (g: Game) => { g.step(SIM_DT, { ...idle, run: true }); g.step(SIM_DT, idle); };

{
  const g = new Game(mkArea([[1, 6, 'playerStart'], [10, 6, 'groundNormal']]));
  stand(g, 2 * TILE, true);
  press(g); ok(fb(g).length === 0, 'without the fire flower the attack button does nothing');
  g.mario.fire = true;
  press(g); ok(fb(g).length === 1, 'run button throws a fireball with the fire flower');
  press(g); press(g); ok(fb(g).length === 2, 'two fireballs fit on screen');
  press(g); ok(fb(g).length === 2, 'no more than 2 at a time');
  const f = fb(g)[0]!;
  ok(f.vx > 0 && f.x > g.mario.x, 'it goes the way Mario faces');
  // bounce on the ground: after a while it must have gone up again and stay above the floor
  let minY = 1e9, maxY = -1e9, bounced = false, prevVy = 300;
  for (let i = 0; i < 20 && !f.removed && !f.exploding; i++) { g.step(SIM_DT, idle); if (f.vy < 0 && prevVy > 0) bounced = true; prevVy = f.vy; minY = Math.min(minY, f.y); maxY = Math.max(maxY, f.y); }
  ok(bounced && maxY <= 7 * TILE - 8 + 1e-6, 'bounces off the ground and never sinks into it');
  for (let i = 0; i < 120 && !f.removed; i++) g.step(SIM_DT, idle);
  ok(f.removed, 'explodes against the wall (col 10) and disappears');
}
{
  // Fire against a wall right next to Mario blows up immediately; crouching does not shoot.
  const g = new Game(mkArea([[1, 6, 'playerStart']]));
  stand(g, 3 * TILE, true); g.mario.fire = true;
  const dn = { ...idle, down: true };
  g.step(SIM_DT, dn); g.step(SIM_DT, dn);
  ok(g.mario.crouching, 'Mario is crouching');
  g.step(SIM_DT, { ...dn, run: true });
  ok(fb(g).length === 0, 'no fireball while crouching');
}
done();
