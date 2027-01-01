// Level.checkCollisions: an invisible wall SCREEN_UNWALKABLE_BUFFER px inside the right end of the scroll: the level's end, or the axe while it is there.
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { ok, done, idle } from './helpers.ts';

const load = (id: string) => {
  const lv = parseLevel(readFileSync('../assets/documents/levelDataSmb.xml', 'utf8'), id);
  return new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: id, areas: lv.areas } as any);
};
const right = (g: Game) => g.mario.x + g.mario.hitW / 2;

const g = load('1-1'), end = g.world.area.cols * TILE;
g.mario.reset(end - 100, (g.world.area.rows - 2) * TILE);
for (let i = 0; i < 180; i++) g.step(SIM_DT, { ...idle, right: true });
ok(g.mario.alive && Math.abs(right(g) - (end - 6)) < 1e-6, `1-1: stopped at the end (${right(g)} of ${end})`);

const c = load('1-4'), axe = c.world.byKind('axe')[0]!;
// above the axe, past the wall: put back
c.mario.reset(axe.x + TILE + 30, axe.y - 4 * TILE);
c.step(SIM_DT, { ...idle, right: true });
const limit = axe.x + TILE + 8 - 6;
ok(right(c) <= limit + 1e-6 && c.axeGrabbedAt === null, `1-4: cannot get past the axe (${right(c)} <= ${limit})`);
// with the axe taken the wall moves to the level's end, and the walk to Toad goes on
c.mario.reset(axe.x + TILE / 2, axe.y + TILE);
for (let i = 0; i < 60 * 20 && c.stage !== 'thanks'; i++) c.step(SIM_DT, idle);
ok(c.stage === 'thanks' && right(c) > limit, `1-4: reaches Toad (${c.stage}, ${right(c)})`);
done();
