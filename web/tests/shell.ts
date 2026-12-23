// A kicked shell also kills the enemies that ignore other enemies (piranha, etc.); a resting shell does not.
import { Game } from '../src/core/game.ts';
import { Koopa } from '../src/core/koopas.ts';
import { Piranha } from '../src/core/piranha.ts';
import { ok, done, mkArea, run } from './helpers.ts';

for (const kicked of [true, false]) {
  const g = new Game(mkArea([[5, 6, 'enemyKoopaGreen'], [8, 6, 'enemyPiranhaGreen']]));
  g.mario.reset(1 * 32 + 16, 7 * 32);
  const k = g.world.actors.find((a): a is Koopa => a instanceof Koopa)!;
  const p = g.world.actors.find((a): a is Piranha => a instanceof Piranha)!;
  run(g, 0.05);
  k.state = kicked ? 'kicked' : 'shell'; k.x = p.x; k.y = p.y; k.vx = 0;
  run(g, 0.02);
  ok(p.live === !kicked, kicked ? 'a kicked shell kills the piranha' : 'a resting shell leaves the piranha alone');
}
done();
