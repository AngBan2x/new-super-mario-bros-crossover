import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle, ok, done } from './helpers.ts';

// 4-2: a one-tile-wide hole between two ledges (col 29, row 9). Running at full speed must carry Mario across it.
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '4-2'); const g = new Game(lv.areas.get(lv.mainArea)!, { time: 400 });
g.mario.reset(720, 288);
for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, right: true, run: true });
ok(g.mario.x > 1000 && g.mario.y === 288, `Mario runs across a one-tile gap at vx 300 (x ${g.mario.x.toFixed(0)}, y ${g.mario.y})`);
done();
