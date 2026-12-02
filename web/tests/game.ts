import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game, TIME_UNIT_MS } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import type { Input } from '../src/entities/mario.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const idle: Input = { left: false, right: false, run: false, jump: false };
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1'); const area = lv.areas.get(lv.mainArea)!;
const run = (g: Game, secs: number) => { for (let i = 0; i < secs / SIM_DT; i++) g.step(SIM_DT, idle); };

{
  const g = new Game(area, { time: lv.time });
  ok(g.state.time === 400, 'clock starts at the level TIME');
  run(g, 4);
  ok(g.state.time === 400 - Math.floor(4000 / TIME_UNIT_MS), `a time unit lasts ${TIME_UNIT_MS} ms (time ${g.state.time})`);
}
{
  const g = new Game(area, { time: 3 }); run(g, 3 * TIME_UNIT_MS / 1000 + 0.1);
  ok(g.state.time === 0 && g.timeUp && !g.mario.alive, 'time reaching 0 kills Mario (time up)');
}
{
  const g = new Game(area, { time: 400, difficulty: 'easy' });
  ok(g.state.time === 500, 'easy adds 100 time units');
}
{
  const g = new Game(area, { time: 400 });
  const w0 = g.world; g.state.addCoin(); g.mario.die();
  for (let i = 0; i < 4 / SIM_DT && !g.mario.needsRespawn; i++) g.step(SIM_DT, idle);
  ok(g.mario.needsRespawn, 'death ends with needsRespawn');
  const out = g.onMarioDied();
  ok(out === 'respawn' && g.state.lives === 2 && g.world !== w0 && g.mario.alive, 'respawn costs a life and rebuilds the level');
  ok(g.state.coins === 1 && g.state.score === 200, 'score and coins are kept');
  ok(g.state.time === 400, 'the clock restarts');
}
{
  const g = new Game(area); g.state.lives = 1; g.state.addCoin();
  ok(g.onMarioDied() === 'gameOver' && g.state.lives === 3 && g.state.score === 0, 'losing the last life is game over (state reset)');
}
{
  const g = new Game(area, { time: 3 }); g.clockRunning = false; run(g, 3);
  ok(g.state.time === 3, 'a stopped clock does not tick');
}
{
  const ca = [...lv.areas.values()].find((a) => a.cells.some((r) => r.some((c) => c.some((o) => o.name === 'coin'))))!;
  const g = new Game(ca, { time: 400 });
  const coins = g.world.coins.length;
  const c = g.world.coins[0]!;
  g.mario.reset(c.x + 16, c.y + 32); g.step(SIM_DT, idle);
  ok(coins > 0 && c.removed && g.state.coins === 1 && g.state.score === 200, `a loose coin is collected on contact (${coins} in 1-1)`);
  g.mario.reset(c.x + 16, c.y + 32); g.step(SIM_DT, idle);
  ok(g.state.coins === 1, 'a collected coin is not collected twice');
}
console.log(fails ? `\n${fails} FALLOS` : '\nTodo OK'); process.exit(fails ? 1 : 0);
