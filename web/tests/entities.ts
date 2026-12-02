import { readFileSync } from 'node:fs';
import { parseLevel, levelIds } from '../src/core/levelParser.ts';
import { isSolid, TILE } from '../src/core/tiles.ts';
import { World } from '../src/core/world.ts';
import { makeEntity, classify } from '../src/core/levelEntities.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');

// World solidity equals the old grid check on every area of every SMB level (non-invisible blocks)
let cells = 0, diff = 0;
for (const id of levelIds(xml)) {
  const lv = parseLevel(xml, id);
  for (const a of lv.areas.values()) {
    const w = new World(a);
    a.cells.forEach((row, r) => row.forEach((cell, c) => { cells++; if (w.solidAt(c, r) !== isSolid(cell)) diff++; }));
  }
}
ok(cells > 0 && diff === 0, `World.solidAt matches isSolid on ${cells} cells (${diff} differences)`);

const lv = parseLevel(xml, '1-1'); const w = new World(lv.areas.get(lv.mainArea)!);
ok(lv.hwArea === 'a' && lv.lockedCp === false, `1-1 exposes HW_AREA=${lv.hwArea}, LOCKED_CP=${lv.lockedCp}`);
ok(w.byKind('playerStart').length === 1, 'one playerStart in 1-1');
ok(w.byKind('flagPole').length >= 1 && w.byKind('halfwayPoint').length >= 1, 'flagPole and halfwayPoint become entities');
ok(w.byKind('itemBlock').some((e) => e.contained !== undefined), 'itemBlock keeps ContainedItem');

// Shift props: half a tile, only for non-ground objects
const coin = makeEntity({ name: 'coin', props: { shiftRight: 'true', shiftUp: 'true' } }, 2, 3);
ok(coin.x === 2 * TILE + TILE / 2 && coin.y === 3 * TILE - TILE / 2, 'shiftRight/shiftUp shift a coin by half a tile');
const gr = makeEntity({ name: 'groundNormal', props: { shiftRight: 'true' } }, 2, 3);
ok(gr.x === 2 * TILE, 'ground is not shifted');
const inv = makeEntity({ name: 'itemBlockInvisible', props: {} }, 0, 0);
ok(inv.invisible && !inv.solid, 'invisible block is not solid until revealed');
ok(classify('pipeTransporterGlobalVert') === 'pipe' && classify('teleporterCheckPoint') === 'teleporter', 'classify pipes and teleporters');

// Dynamic add/remove/update
const a = lv.areas.get(lv.mainArea)!; const w2 = new World(a);
let ticks = 0;
const e = makeEntity({ name: 'brick', props: {} }, 0, 0); e.update = () => { ticks++; };
w2.add(e); w2.update(1 / 60);
ok(ticks === 1 && w2.solidAt(0, 0), 'added solid entity updates and blocks');
w2.remove(e); ok(!w2.solidAt(0, 0), 'removed entity stops blocking');
w2.update(1 / 60); ok(!w2.entities.includes(e), 'removed entity is purged on update');
const b = makeEntity({ name: 'itemBlockInvisible', props: {} }, 1, 0); w2.add(b);
w2.setEntitySolid(b, true); ok(w2.solidAt(1, 0), 'setEntitySolid makes an entity block');

console.log(fails ? `\n${fails} FALLOS` : '\nTodo OK'); process.exit(fails ? 1 : 0);
