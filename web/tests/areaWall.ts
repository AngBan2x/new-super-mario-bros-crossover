// Regression (L15): the left wall follows the camera; after a pipe transfer to a small area it must not shove Mario to the old camera x.
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle } from './helpers.ts';
let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const lv = parseLevel(readFileSync('../assets/documents/levelDataSmb.xml', 'utf8'), '1-2');
const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: '1-2', areas: lv.areas } as any);
const p = g.world.byKind('pipe').find((e) => e.name.endsWith('Vert') && e.x === 3312)!;
g.mario.reset(p.x + 16, p.y); g.mario.vx = 0;
g.mario.wallX = 3084; // as PlayScene sets it every frame
for (let i = 0; i < 300; i++) g.step(SIM_DT, { ...idle, down: i > 5 && i < 120 });
ok(g.areaId === 'c' && Math.abs(g.mario.x - 64) < 2 && g.mario.onGround, `bonus room: Mario lands at the start (area ${g.areaId}, x ${g.mario.x}, y ${g.mario.y})`);
process.exit(fails ? 1 : 0);
