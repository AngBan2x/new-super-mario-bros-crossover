// Original Character.stuckInWall: a big Mario that stands up inside a one-tile gap is shoved 3 px/frame against his facing until free.
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { idle, mkArea, ok, done } from './helpers.ts';
const puts: [number, number, string][] = [];
for (let c = 3; c <= 8; c++) puts.push([c, 5, 'groundNormal']);
const g = new Game(mkArea(puts), { time: 400 } as any);
g.mario.reset(2 * TILE, 7 * TILE); g.mario.power = 'big'; g.mario.facing = 1;
for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
for (let i = 0; i < 5; i++) g.step(SIM_DT, { ...idle, down: true });
g.mario.x = 5 * TILE + 16; // slide in while crouched
ok(g.mario.crouching, 'big Mario crouches inside the one-tile gap');
const x0 = g.mario.x;
for (let i = 0; i < 90; i++) g.step(SIM_DT, idle); // release down
ok(!g.mario.crouching, 'releasing down stands him up (no forced crouch)');
ok(g.mario.x < x0 - 3 && g.mario.x < 3 * TILE, `pushed back out of the gap against his facing (x ${x0} -> ${g.mario.x.toFixed(1)})`);
ok(g.mario.onGround && g.mario.y === 7 * TILE, 'ends standing on the floor');
done();
