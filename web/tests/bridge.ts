// BowserAxe.touchPlayer with a live Bowser: freeze, chain gone, one bridge piece per 75 ms from the axe side, Bowser falls, then Mario gets the axe.
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { Bowser } from '../src/core/bowser.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle, ok, done } from './helpers.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-4'); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: '1-4' });
const pieces = g.world.entities.filter((e) => e.name === 'bowserBridge');
const axe = g.world.byKind('axe')[0]!;
const chain = g.world.entities.filter((e) => e.name === 'bridgeChain');
const bowser = g.world.actors.find((a): a is Bowser => a instanceof Bowser)!;
ok(pieces.length > 5 && !!axe && !!bowser, `1-4 has ${pieces.length} bridge pieces, an axe and Bowser`);
ok(chain.length > 0, 'chain entities exist');
// Put Mario on the axe.
g.mario.x = axe.x + 16; g.mario.y = axe.y + 32; g.mario.vy = 0;
g.step(SIM_DT, idle);
ok(g.stage === 'bridge', `touching the axe with Bowser alive starts the bridge stage (${g.stage})`);
ok(chain.every((c) => c.removed), 'the chain is gone');
ok(bowser.isBreakingBridge, 'Bowser stops fighting');
let t = 0; const xs: number[] = [];
while (g.stage === 'bridge' && t < 10) { const n = pieces.filter((p) => p.removed).length; g.step(SIM_DT, idle); t += SIM_DT; if (pieces.filter((p) => p.removed).length > n) xs.push(pieces.find((p) => p.removed && !xs.includes(p.x))!.x); }
ok(pieces.every((p) => p.removed), 'every piece broke');
ok(Math.abs(t - pieces.length * 0.1) < 0.15, `one piece per timer tick (75 ms rounded to 30 fps frames = 100 ms) (${t.toFixed(2)} s for ${pieces.length})`);
ok(xs.every((x, i) => i === 0 || x <= xs[i - 1]!), 'pieces break from the right (axe) side to the left');
ok(g.stage === 'axe', `then Mario gets the axe (${g.stage})`);
ok(axe.removed, 'axe consumed');
done();
