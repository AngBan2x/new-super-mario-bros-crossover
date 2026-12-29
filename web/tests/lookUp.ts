// MarioBase.checkState: standing still with up held shows the "standUp" pose; up does not jump.
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { idle, ok, done, mkArea, stand } from './helpers.ts';

const after = (input: Partial<typeof idle> & { up?: boolean; down?: boolean }) => {
  const g = new Game(mkArea([])); stand(g, 3 * TILE);
  for (let i = 0; i < 10; i++) g.step(SIM_DT, { ...idle, ...input });
  return g.mario;
};
ok(after({ up: true }).lookingUp && after({ up: true }).onGround, 'up while standing looks up and does not jump');
ok(!after({}).lookingUp, 'not without up');
ok(!after({ up: true, right: true }).lookingUp, 'not while walking');
ok(!after({ up: true, down: true }).lookingUp, 'not with down');
done();
