/** Phase 4J: swimming (water areas and the Wing's forced water). Values from Character.as / MarioBase.as / PitVacuum.as. */
import { readFileSync } from 'node:fs';
import { Game } from '../src/core/game.ts';
import { parseLevel, type Area, type Cell } from '../src/core/levelParser.ts';
import { Goomba } from '../src/core/enemies.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Pickup } from '../src/core/pickups.ts';
import { pitVacuums, swimLabel, SWIM_FRAME_TIME, Bubble } from '../src/core/water.ts';
import { idle, ok, done } from './helpers.ts';

/** 24 x 15 area with ground on rows 13-14, except the columns in `holes`. */
function mk(type: string, holes: number[] = []): Area {
  const rows = 15, cols = 24;
  const cells: Cell[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [] as Cell));
  for (let r = 13; r < rows; r++) for (let c = 0; c < cols; c++) if (!holes.includes(c)) cells[r]![c] = [{ name: 'groundNormal', props: {} }];
  return { id: 'a', type, cols, rows, cells };
}
const newGame = (a: Area) => new Game(a, { start: { x: 200, y: 13 * TILE } });
const steps = (g: Game, n: number, inp = idle) => { for (let i = 0; i < n; i++) g.step(SIM_DT, inp); };
const jump = { ...idle, jump: true };
const at = (g: Game, x: number, y: number) => { const m = g.mario; m.reset(x, y); };
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

// Sinking: gravity 350, capped at 250 px/s
let g = newGame(mk('water')); at(g, 200, 160);
steps(g, 30); ok(near(g.mario.vy, 175, 7), `underwater gravity 350 (vy after 0.5 s = ${g.mario.vy.toFixed(0)})`);
at(g, 200, 120); steps(g, 50); ok(near(g.mario.vy, 250, 1), `sinking capped at 250 (vy = ${g.mario.vy.toFixed(0)})`);

// Paddling: -200 per press, in mid-water, only on the press edge
at(g, 200, 300); steps(g, 10); g.step(SIM_DT, jump);
ok(near(g.mario.vy, -200, 7), `a press in mid-water strokes up at -200 (vy = ${g.mario.vy.toFixed(0)})`);
ok(g.mario.stroke >= 0 && !g.mario.strokeFast, 'slow stroke animation when still');
steps(g, 40, jump); ok(g.mario.vy > 0, 'holding the button does not keep him up');
g.step(SIM_DT, idle); g.step(SIM_DT, jump); ok(g.mario.vy < -180, 'a second press strokes again');

// Surface: head within 2 tiles of the top -> out of water
at(g, 200, 2 * TILE + 20); steps(g, 1); ok(!g.mario.underWater, 'near the top of the screen he is out of the water');
g.mario.vy = 0; g.step(SIM_DT, jump); ok(g.mario.vy > 0, 'no stroke out of the water');
at(g, 200, 2 * TILE + 20); steps(g, 12); ok(g.mario.vy > 100, `air gravity 700 above the surface (vy = ${g.mario.vy.toFixed(0)})`);

// Sea floor: walk capped at 90 even holding run; in mid-water no run boost and he can turn
g = newGame(mk('water')); g.mario.reset(100, 13 * TILE); steps(g, 3);
steps(g, 90, { ...idle, right: true, run: true }); ok(near(g.mario.vx, 90, 1), `walking on the floor is capped at 90 (vx = ${g.mario.vx.toFixed(0)})`);
g.step(SIM_DT, { ...idle, right: true, jump: true });
for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, right: true, run: true, jump: i % 20 < 2 });
ok(g.mario.vx > 150 && g.mario.vx <= 175, `swimming max is the walk speed 175 (vx = ${g.mario.vx.toFixed(0)})`);
g.step(SIM_DT, idle); g.step(SIM_DT, jump); ok(g.mario.strokeFast, 'fast stroke animation above 100 px/s');
g.step(SIM_DT, { ...idle, left: true }); ok(g.mario.facing === -1, 'turns around in mid-water');

// No stomping underwater
const ga = mk('water'); ga.cells[12]![7] = [{ name: 'enemyGoomba', props: {} }];
g = newGame(ga); g.mario.reset(3 * TILE, 13 * TILE); steps(g, 3);
const goomba = g.world.actors.find((x): x is Goomba => x instanceof Goomba)!;
g.mario.reset(goomba.x - 4, goomba.y - 48); for (let i = 0; i < 90 && g.mario.alive; i++) g.step(SIM_DT, idle);
ok(g.mario.phase === 'dying' && goomba.stompable, 'falling on an enemy underwater hurts Mario');
ok(g.mario.y > 0 && goomba.live, 'and the Goomba survives');

// Wing: forced water for 10 s in a land area
g = newGame(mk('normal')); g.mario.reset(200, 13 * TILE); steps(g, 3); g.debugDrop('wing'); g.world.actors.find((x): x is Pickup => x instanceof Pickup)!.x = g.mario.x; steps(g, 30);
ok(g.wingTime > 8 && g.mario.waterLevel && g.mario.underWater, `wing: the level behaves as water (wingTime ${g.wingTime.toFixed(1)})`);
g.mario.reset(200, 300); g.mario.forceWater(); g.step(SIM_DT, idle); g.step(SIM_DT, jump); ok(g.mario.vy < -180, 'wing: stroke in mid-air');
steps(g, 700); ok(!g.mario.waterLevel && !g.mario.underWater, 'wing ends after 10 s');
g.mario.reset(200, 100); g.mario.landGravity = 1400; g.mario.vy = 0; steps(g, 12);
ok(near(g.mario.vy, 280, 10), `after the wing gravity is 1400 (original forceNonwaterStats) (vy = ${g.mario.vy.toFixed(0)})`);
g = newGame(mk('water')); g.mario.reset(200, 300); g.mario.forceWater(); g.mario.forceNonwater(); ok(g.mario.waterLevel, 'a water area stays water');

// Pit vacuums: bottom-row holes of water areas pull Mario in
const a = mk('water', [8, 9, 10]);
ok(JSON.stringify(pitVacuums(a)) === JSON.stringify([{ col: 8, dir: 1 }, { col: 9, dir: 0 }, { col: 10, dir: -1 }]), `vacuum directions ${JSON.stringify(pitVacuums(a))}`);
ok(pitVacuums(mk('normal', [8])).length === 0, 'no vacuums in land areas');
g = newGame(a); g.mario.reset(8 * TILE + 8, 200); steps(g, 30);
ok(g.mario.vy > 300 && g.mario.vx > 50, `pulled down and into the pit (vx ${g.mario.vx.toFixed(0)}, vy ${g.mario.vy.toFixed(0)})`);

// Bubbles
g = newGame(mk('water')); g.mario.reset(200, 300); steps(g, 40);
const bubbles = () => g.world.actors.filter((x) => x instanceof Bubble);
ok(bubbles().length === 1, `a bubble 0.5 s after entering (${bubbles().length})`);
g = newGame(mk('normal')); steps(g, 120); ok(bubbles().length === 0, 'no bubbles on land');

// Real level 2-2
const l = parseLevel(readFileSync(new URL('../../assets/documents/levelDataSmb.xml', import.meta.url), 'utf8'), '2-2');
const sea = [...l.areas.values()].find((x) => x.type === 'water')!;
ok(!!sea, '2-2 has a water area');
ok(pitVacuums(sea).length > 0, `2-2 pits have vacuums (${pitVacuums(sea).length})`);
g = new Game(sea, { areas: l.areas, mainArea: l.mainArea }); steps(g, 60);
for (let i = 0; i < 300; i++) g.step(SIM_DT, { ...idle, right: true, jump: i % 24 < 2 });
ok(g.mario.alive && g.mario.x > 400, `swims through the start of 2-2 (x ${g.mario.x.toFixed(0)})`);
// Animation frames: swimStillStart/End loop, one paddle sequence per stroke
ok(swimLabel(-1, false, 0) === 'swimStillStart' && swimLabel(-1, false, SWIM_FRAME_TIME * 1.5) === 'swimStillEnd', 'floating alternates the two still frames');
ok(swimLabel(0, false, 0) === 'paddleSlowStart' && swimLabel(SWIM_FRAME_TIME * 1.5, false, 0) === 'paddleSlow-2' && swimLabel(SWIM_FRAME_TIME * 9.5, false, 0) === 'paddleSlowEnd', 'slow stroke frames');
ok(swimLabel(0, true, 0) === 'paddleFastStart' && swimLabel(SWIM_FRAME_TIME * 7.5, true, 0) === 'paddleFastEnd', 'fast stroke frames');
done();
