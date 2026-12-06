// Regression (L14): Mario must never be lifted onto a descending platform that just wrapped to the top (landing tolerance must not include the wrap jump).
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle } from './helpers.ts';
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
let fails = 0;
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
for (const id of ['1-2', '4-2']) {
  const lv = parseLevel(xml, id);
  const area = lv.areas.get(lv.mainArea)!;
  const g0 = new Game(area, { time: lv.time, levelId: id });
  const pl = g0.world.platforms[0]!;
  console.log(id, g0.world.platforms.map(p => `${p.platType}@${p.x},${p.y}`).join(' '));
  let bad = 0;
  for (let run = 0; run < 40 && bad < 4; run++) {
    const g = new Game(area, { time: lv.time, levelId: id });
    g.mario.reset(pl.x + (rnd() - .5) * 120, 100 + rnd() * 200); g.mario.vx = 0;
    let py = g.mario.y, held = { left: false, right: false, jump: false };
    for (let i = 0; i < 60 * 25 && bad < 4; i++) {
      if (i % 20 === 0) held = { left: rnd() < .3, right: rnd() < .3, jump: rnd() < .5 };
      g.step(SIM_DT, { ...idle, ...held });
      const dy = g.mario.y - py; py = g.mario.y;
      if (dy < -25 && g.mario.vy >= 0 && !g.mario.onSpring && g.mario.alive) { bad++; console.log(id, 'JUMP UP', run, i, 'dy', dy.toFixed(1), 'y', g.mario.y.toFixed(1), 'vy', g.mario.vy.toFixed(0), g.world.platforms.map(p=>p.y.toFixed(0)).join('/')); }
    }
  }
  console.log((bad ? 'FAIL ' : 'OK   ') + id + ' no upward teleports onto platforms (' + bad + ')'); fails += bad;
}
process.exit(fails ? 1 : 0);
