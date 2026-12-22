// 4H: vines (Vine.as, Character.getOnVine / checkVinePosition) on the real level 2-1 (brick with a vine at col 83, row 5 -> area b).
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { Vine } from '../src/core/vine.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle, ok, done } from './helpers.ts';
import type { Input } from '../src/entities/mario.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '2-1');
const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: '2-1', areas: lv.areas, difficulty: 'normal' });
const step = (secs: number, inp: Partial<Input> = {}) => { for (let i = 0; i < secs / SIM_DT; i++) g.step(SIM_DT, { ...idle, ...inp }); };
const vines = () => g.world.actors.filter((a): a is Vine => a instanceof Vine);
const block = g.world.blockAt(83, 5)!;
ok(!!block, 'the vine brick exists at col 83, row 5');

// 1. Hit the brick from below: the vine comes out and grows to 2 tiles above the stage.
g.mario.reset(83 * TILE + 16, 7 * TILE); g.mario.power = 'small';
step(0.1);
g.world.hitObjectsAbove(block); g.world.spawnItem('Vine', block);
const v = vines()[0]!;
ok(!!v && v.fromBlock && v.dest === 'b', `a vine to area b appears (${v?.dest})`);
step(0.6);
ok(v.growing && v.segments >= 1, `it grows (${v.segments} segments)`);
step(4);
ok(!v.growing && Math.abs(v.top + 2 * TILE) < 1e-6, `it stops with its head 2 tiles above the stage (top ${v.top})`);
ok(v.bottom === block.y + TILE, 'and ends at the bottom of the block');

// 2. Climb: stand on the block, hold up: Mario hangs on the vine, up = -130 px/s, nothing = stopped, left/right ignored until released.
g.mario.reset(83 * TILE + 16, block.y); step(0.05);
ok(g.onVine && g.mario.phase === 'vine', 'touching the vine from above the block grabs it');
ok(Math.abs(g.mario.x - v.x) < 1e-6, 'Mario is centred on the vine');
const y0 = g.mario.y; step(0.2, { up: true }); ok(Math.abs((y0 - g.mario.y) - 26) < 3, `climbs at 130 px/s (${(y0 - g.mario.y).toFixed(1)} px in 0.2 s)`);
const y1 = g.mario.y; step(0.2); ok(g.mario.y === y1, 'stands still without input');
step(0.2, { right: true }); ok(g.mario.phase === 'vine', 'holding right (not released since grabbing) does nothing');
step(0.05); step(0.05, { right: true });
ok(g.mario.phase === 'normal' && g.mario.x > v.right, 'after releasing and pressing right he lets go to the right');

// 3. Climb to the top: watch mode takes over under 2 tiles, then the transfer to area b.
g.mario.reset(83 * TILE + 16, block.y); step(0.05);
ok(g.onVine, 'grabbed again');
step(1.5, { up: true });
for (let i = 0; i < 600 && g.areaId !== 'b'; i++) step(SIM_DT);
step(0.2);
ok(g.areaId === 'b', `Mario went through the vine to area b (${g.areaId})`);
ok(g.onVine && g.mario.phase === 'vine', 'he arrives on the vine of the destination area');
const bv = vines().find((a) => !a.fromBlock)!;
ok(!!bv && bv.yStart === g.world.area.rows * TILE, 'the destination vine grows from the stage bottom');
ok(!g.mario.visible || bv.growing, 'Mario waits hidden while it grows');
step(5);
ok(g.mario.phase === 'normal' && g.mario.x > bv.right, `the vine is climbed automatically and he steps off to the right (phase ${g.mario.phase}, x ${g.mario.x.toFixed(0)})`);
ok(Math.abs(bv.top - (bv.yStart - 5 * TILE)) < 1e-6, 'the destination vine is 5 tiles tall');
done();
