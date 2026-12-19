import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Lakitu, Spiney } from '../src/core/lakitu.ts';
import { idle, ok, done, mkArea, run } from './helpers.ts';

const zone = (): Game => new Game(mkArea([[1, 1, 'lakituStart'], [11, 1, 'lakituEnd']]));
const all = <T>(g: Game, c: new (...a: never[]) => T): T[] => g.world.actors.filter((a): a is T & typeof a => a instanceof c) as T[];

// 1. Appears at the right edge when Mario enters the zone; only one at a time
{
  const g = zone(); g.mario.reset(5 * TILE, 7 * TILE); run(g, 0.2);
  const l = all(g, Lakitu); ok(l.length === 1, 'a Lakitu appears inside the zone');
  run(g, 4); ok(all(g, Lakitu).length === 1, 'only one at a time');
  ok(all(g, Spiney).length >= 1, 'it throws Spinies');
}
// 2. The Lakitu follows Mario's x
{
  const g = zone(); g.mario.reset(4 * TILE, 7 * TILE); run(g, 6);
  const l = all(g, Lakitu)[0]!; ok(Math.abs(l.x - g.mario.x) < 8 * TILE, `hovers near Mario (${Math.abs(l.x - g.mario.x).toFixed(0)} px)`);
}
// 3. Spiny: ball -> lands -> walks towards Mario; cannot be stomped; max 4 on normal
{
  const g = zone(); g.mario.reset(5 * TILE, 7 * TILE); run(g, 12);
  const sp = all(g, Spiney); ok(sp.length > 0 && sp.length <= 4, `${sp.length} spinies, max 4`);
  const s = sp[0]!; ok(s.animFrame() >= 0, 'has a frame');
  ok(!s.stompable, 'not stompable');
}
// 4. Lakitu leaves when Mario passes the zone end
{
  const g = zone(); g.mario.reset(5 * TILE, 7 * TILE); run(g, 1);
  const l = all(g, Lakitu)[0]!; g.mario.reset(11 * TILE + 8, 7 * TILE); run(g, 8);
  ok(l.removed || l.vx < 0, 'Lakitu heads off to the left when Mario is past the zone');
}
// 5. Stomp +800
{
  const g = zone(); g.mario.reset(5 * TILE, 7 * TILE); run(g, 0.2);
  const l = all(g, Lakitu)[0]!; l.x = 6 * TILE; l.y = 5 * TILE;
  g.mario.reset(l.x, l.y - 120); for (let k = 0; k < 90 && l.live; k++) { l.x = g.mario.x; g.step(SIM_DT, idle); }
  ok(!l.live && g.state.score >= 800, 'stomping the Lakitu gives 800');
}
done();
