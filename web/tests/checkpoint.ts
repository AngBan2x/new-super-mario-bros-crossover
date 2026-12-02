import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { mkArea, stand, run, ok, done, idle } from './helpers.ts';

const HW_COL = 8;
const area = () => mkArea([[1, 6, 'playerStart'], [HW_COL, 6, 'halfwayPoint']]);
const die = (g: Game) => { g.mario.die(); for (let i = 0; i < 400 && !g.mario.needsRespawn; i++) g.step(SIM_DT, idle); g.onMarioDied(); };

{
  const g = new Game(area());
  ok(g.halfwayPoint?.x === HW_COL * TILE && g.halfwayPoint?.y === 7 * TILE, 'halfway point = tile x, bottom of its tile');
  stand(g, (HW_COL - 1) * TILE); run(g, 0.1);
  ok(!g.passedHw, 'not passed before reaching x');
  stand(g, HW_COL * TILE + 1);
  ok(g.passedHw, 'passed once Mario reaches the halfway x');
  die(g);
  ok(g.mario.x === HW_COL * TILE && g.mario.y === 7 * TILE, 'respawns at the halfway point after dying');
  ok(g.passedHw, 'passedHw survives a death');
}
{
  // Dying before the point restarts at the beginning.
  const g = new Game(area()); stand(g, 2 * TILE); die(g);
  ok(g.mario.x === g.start.x, 'dying before the point respawns at the start');
}
{
  // LOCKED_CP on normal: checkpoint ignored; easy/hard/cheat honour it.
  for (const d of ['easy', 'normal', 'hard'] as const) {
    const g = new Game(area(), { difficulty: d, lockedCp: true }); stand(g, HW_COL * TILE + 1);
    ok(g.shouldStartAtCheckpoint === (d !== 'normal'), `locked checkpoint on ${d}: ${g.shouldStartAtCheckpoint}`);
  }
  const g = new Game(area(), { lockedCp: true, extraCheckpoints: true }); stand(g, HW_COL * TILE + 1);
  ok(g.shouldStartAtCheckpoint, 'extraCheckpoints overrides LOCKED_CP');
  const u = new Game(area(), { lockedCp: false }); stand(u, HW_COL * TILE + 1);
  ok(u.shouldStartAtCheckpoint, 'unlocked level honours the checkpoint on normal');
}
{
  // Game over clears the checkpoint.
  const g = new Game(area()); stand(g, HW_COL * TILE + 1);
  g.state.lives = 1; g.mario.die(); for (let i = 0; i < 400 && !g.mario.needsRespawn; i++) g.step(SIM_DT, idle);
  ok(g.onMarioDied() === 'gameOver' && !g.passedHw && g.mario.x === g.start.x, 'game over clears the checkpoint and restarts at the start');
}
{
  // Real 1-1 (unlocked in the XML? use its attributes).
  const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
  const lv = parseLevel(xml, '1-1'); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, lockedCp: lv.lockedCp });
  ok(g.halfwayPoint !== null, '1-1 has a halfway point');
  g.mario.reset(g.halfwayPoint!.x + 2, g.halfwayPoint!.y); g.step(SIM_DT, idle);
  ok(g.passedHw, '1-1: crossing the halfway point is detected');
}
done();
