import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { mkArea, ok, done, idle } from './helpers.ts';

const PIPE_CX = 5 * TILE + TILE; // vertical pipe at col 5 with shiftRight: centred on the 2-tile pipe
const a = () => mkArea([[1, 6, 'playerStart'], [5, 6, 'pipeTransporterGlobalVert&&shiftRight&&pTransDest=b'], [5, 6, 'groundPipeTopLeft'], [6, 6, 'groundPipeTopRight'], [10, 6, 'groundPipeTopLeft'], [11, 6, 'groundPipeTopRight'],
  [2, 6, 'pipeTransporterGlobalVertEnd&&shiftRight&&number=1'],
  [8, 0, 'pitTransferStart&&pTransDest=c'], [10, 6, 'pipeTransporterGlobalVert&&shiftRight&&pTransDest=2-1']], 'a');
const b = () => mkArea([[1, 6, 'playerStart'], [9, 6, 'pipeTransporterGlobalHorz&&pTransDest=a&&number=1']], 'b');
const c = () => mkArea([[1, 6, 'playerStart'], [3, 0, 'pitTransferEnd']], 'c');
const mk = () => new Game(a(), { areas: new Map([['a', a()], ['b', b()], ['c', c()]]), mainArea: 'a' });
const steps = (g: Game, n: number, inp = idle) => { for (let i = 0; i < n; i++) g.step(SIM_DT, inp); };
const until = (g: Game, f: () => boolean, inp = idle, max = 600) => { for (let i = 0; i < max && !f(); i++) g.step(SIM_DT, inp); };
const DOWN = { ...idle, down: true }, RIGHT = { ...idle, right: true };

{
  const g = mk(); const world0 = g.world;
  g.mario.reset(PIPE_CX, 6 * TILE); steps(g, 3);
  steps(g, 1, idle); ok(g.mario.phase === 'normal', 'standing on the pipe without pressing down does nothing');
  g.step(SIM_DT, DOWN);
  ok(g.mario.phase === 'pipe' && g.mario.pipeMode === 'enterV', 'down on a vertical pipe starts entering');
  const t0 = g.state.time; const y0 = g.mario.y;
  steps(g, 30, idle); ok(g.mario.y > y0 && g.mario.x === PIPE_CX, 'Mario sinks straight down');
  until(g, () => g.areaId === 'b');
  ok(g.areaId === 'b' && g.world !== world0, 'moved to area b after the pipe');
  ok(g.mario.x === 1 * TILE + 16 && g.mario.y === 7 * TILE && g.mario.visible, 'dest without number: placed at the area start');
  ok(g.state.time === t0, 'the clock stopped while in the pipe');
  // horizontal pipe in b back to a, exit number 1
  g.mario.reset(9 * TILE - 8, 7 * TILE); steps(g, 3);
  g.step(SIM_DT, RIGHT); ok(g.mario.pipeMode === 'enterH', 'right at a horizontal pipe starts entering');
  until(g, () => g.areaId === 'a');
  ok(g.areaId === 'a' && g.world === world0, 'back in a: the same world (state kept)');
  ok(g.mario.phase === 'pipe' && g.mario.pipeMode === 'exitV' && g.mario.x === 2 * TILE + 32 && g.mario.y > 6 * TILE, 'exits upwards out of the End pipe with that number');
  const tc = g.state.time; steps(g, 20);
  ok(g.state.time === tc, 'clock still stopped while rising');
  until(g, () => g.mario.phase === 'normal');
  ok(g.mario.y === 6 * TILE, 'exit finishes with feet on the pipe mouth');
}
{
  // Pit transfer: falling out of the area leads to the pitTransferEnd of the destination.
  const g = mk(); g.mario.reset(300, 7 * TILE); g.mario.y = 8 * TILE + 80; g.mario.onGround = false;
  g.step(SIM_DT, idle); ok(g.inTransit, 'falling below the area with a pitTransferStart starts a transfer');
  until(g, () => g.areaId === 'c');
  ok(g.areaId === 'c' && g.mario.x === 3 * TILE + 16 && g.mario.y === TILE, 'pit transfer lands on pitTransferEnd');
}
{
  // Another level (warp) is requested to the scene.
  const g = mk(); g.mario.reset(10 * TILE + 32, 6 * TILE); steps(g, 3); g.step(SIM_DT, DOWN);
  until(g, () => g.warpTo !== null);
  ok(g.warpTo === '2-1', 'a destination like "2-1" asks the scene to load that level');
}
{
  // Death rebuilds from the main area, even if Mario died in another one.
  const g = mk(); g.changeArea('b', 0); g.mario.die(); until(g, () => g.mario.needsRespawn, idle, 2000); g.onMarioDied();
  ok(g.areaId === 'a' && g.mario.x === g.start.x, 'dying in area b restarts at the main area');
}
// Level.changePlayerLoc -> destroyNearbyEnemies(true): leaving through a pipe end removes enemies within 6 tiles, but not piranha plants.
{
  const aa = () => { const ar = a(); const put = (c: number, r: number, n: string) => ar.cells[r]![c]!.push({ name: n, props: {} }); put(3, 6, 'enemyGoomba'); put(4, 5, 'enemyPiranhaGreen'); return ar; };
  const g = new Game(aa(), { areas: new Map([['a', aa()], ['b', b()], ['c', c()]]), mainArea: 'a' });
  g.mario.reset(PIPE_CX, 6 * TILE); steps(g, 3);
  g.step(SIM_DT, DOWN); until(g, () => g.areaId === 'b');
  g.mario.reset(9 * TILE - 8, 7 * TILE); steps(g, 3);
  g.step(SIM_DT, RIGHT); until(g, () => g.areaId === 'a');
  const alive = (n: string) => g.world.actors.filter((x) => (x as { clip?: string }).clip?.includes(n) && !x.removed).length;
  ok(g.areaId === 'a' && alive('Goomba') === 0 && alive('Piranha') === 1, `exit pipe: the Goomba near the exit is removed, the piranha stays (${alive('Goomba')}, ${alive('Piranha')})`);
}
done();
