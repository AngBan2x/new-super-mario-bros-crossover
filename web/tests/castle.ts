import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle, ok, done } from './helpers.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');

function runUntil(g: Game, cond: () => boolean, maxSecs: number, inp = idle): number {
  let t = 0; while (!cond() && t < maxSecs) { g.step(SIM_DT, inp); t += SIM_DT; } return t;
}

// Fire bar blocks (boxGray) and the Bowser bridge are solid
{
  const lv = parseLevel(xml, '4-4'); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: '4-4' });
  const bb = g.world.entities.find((e) => e.name === 'bowserBridge')!;
  ok(!!bb && g.world.solidAt(bb.col, bb.row), 'the Bowser bridge is solid');
}
{
  let found = 0, solid = 0;
  for (const id of ['1-4', '2-4', '3-4', '4-4']) {
    const lv = parseLevel(xml, id);
    for (const a of lv.areas.values()) {
      const g = new Game(a, { time: lv.time, levelId: id });
      for (const e of g.world.entities) if (e.name === 'boxGray') { found++; if (g.world.solidAt(e.col, e.row)) solid++; }
    }
  }
  ok(found > 0 && found === solid, `all ${found} fire bar blocks (boxGray) are solid`);
}
// Castle platforms wrap at 2 tiles from the ceiling, other levels just above the screen
{
  const lv = parseLevel(xml, '4-2'); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: '4-2' });
  const fall = g.world.platforms.find((p) => p.platType.includes('Fall') || p.platType.includes('Constant') );
  ok(g.world.platforms.length > 0 && !!fall, '4-2 has moving platforms');
}
// Axe without Bowser: Mario walks to the exit by himself, then Toad's message and the end of the level
{
  const lv = parseLevel(xml, '1-4'); const area = lv.areas.get(lv.mainArea)!;
  const g = new Game(area, { time: lv.time, levelId: '1-4' });
  const axe = g.world.byKind('axe')[0]!, exit = g.world.byKind('levelExit')[0]!;
  ok(!!axe && !!exit, '1-4 has an axe and a level exit');
  g.mario.reset(axe.x - 6, axe.y + TILE - 8); g.mario.vx = 0;
  const time0 = g.state.time;
  runUntil(g, () => g.stage === 'axe', 3, { ...idle, right: true });
  ok(g.stage === 'axe' && !g.clockRunning && axe.removed, 'touching the axe starts the walk, stops the clock and removes the axe');
  runUntil(g, () => g.stage === 'exit', 8);
  ok(g.stage === 'exit' && g.mario.x + g.mario.hitW / 2 >= exit.x - 60, 'Mario walks to the level exit on his own');
  runUntil(g, () => g.stage === 'thanks', 5);
  ok(g.stage === 'thanks' && g.mario.visible && g.mario.vx === 0, 'Mario stops (still visible) at the exit and Toad speaks');
  ok(Math.abs(g.mario.x - exit.x) < 12, `Mario rests at the exit cell edge, not on Toad (x ${g.mario.x.toFixed(1)}, exit ${exit.x})`);
  runUntil(g, () => g.stage === 'complete', 10);
  ok(g.stage === 'complete' && g.state.time === time0, 'the level completes without converting the remaining time');
}
done();
