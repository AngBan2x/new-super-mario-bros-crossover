// Phase 6E.3b: all ground is bricks (Level.buildLevel), all Hammer Bros (Level, BulletBillSpawner, Canon, CheepFast, Lakitu), water mode.
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { HammerBro, BulletBill } from '../src/core/hammerBro.ts';
import { Enemy, Goomba } from '../src/core/enemies.ts';
import { Bowser } from '../src/core/bowser.ts';
import { FlyingCheep } from '../src/core/spawners.ts';
import { Spiney } from '../src/core/lakitu.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { isUnlocked, unlockAll, newCheats, type CheatFlags } from '../src/core/cheats.ts';
import { ok, done, idle, run } from './helpers.ts';

const load = (id: string, cheats: CheatFlags, area?: string) => {
  const lv = parseLevel(readFileSync('../assets/documents/levelDataSmb.xml', 'utf8'), id);
  const a = lv.areas.get(area ?? lv.mainArea)!;
  return new Game(a, { time: lv.time, levelId: id, areas: lv.areas, mainArea: a.id, cheats });
};
const names = (g: Game, col: number, row: number) => g.world.area.cells[row]![col]!.map((o) => o.name);
const count = (g: Game, cls: Function) => g.world.actors.filter((a) => a instanceof cls && !a.removed).length;

// ---- All ground is bricks ----
const plain = load('1-1', {}), br = load('1-1', { allGroundIsBricks: true });
const floor = br.world.area.rows - 1;
ok(names(br, 2, floor).includes('brick') && br.world.blockAt(2, floor)?.block !== undefined && br.world.solidAt(2, floor), 'the floor is made of bricks, solid');
ok(plain.world.area.cells[floor]![2]!.some((o) => o.name.startsWith('ground')), 'without the cheat it stays ground');
ok(br.world.area.cells.flat(2).some((o) => o.name.startsWith('groundPipe')), 'pipes stay pipes');
const flagCol = br.world.byKind('flagPole')[0]!.col;
ok(br.world.area.cells[floor]![flagCol + 2]!.every((o) => o.name !== 'brick'), 'from the flag on the ground stays');
const castle = load('1-4', { allGroundIsBricks: true }), axe = castle.world.byKind('axe')[0]!, last = castle.world.area.rows - 1;
ok(castle.world.area.cells[last]![axe.col + 2]!.every((o) => o.name !== 'brick') && castle.world.area.cells[last]![1]!.some((o) => o.name === 'brick'), 'nor under or after the axe');
br.restart(); ok(br.world.area.cells[floor]![2]!.some((o) => o.name === 'brick'), 'still bricks after a death');

// ---- All Hammer Bros ----
const hb = load('1-1', { allHammerBros: true });
ok(count(hb, Goomba) === 0 && count(hb, HammerBro) === count(plain, Enemy) && count(hb, HammerBro) > 10, `every enemy of the level is a Hammer Bro (${count(hb, HammerBro)} of ${count(plain, Enemy)})`);
const bow = load('1-4', { allHammerBros: true });
ok(count(bow, Bowser) === 1, 'but not Bowser');
const put = (g: Game, x: number) => { g.mario.reset(x, 5 * TILE); g.world.viewLeft = x - 256; };
const until = (g: Game, cond: () => boolean, secs: number) => { for (let i = 0; i < secs / SIM_DT && !cond(); i++) { g.state.cheats.invincible = true; g.step(SIM_DT, idle); } return cond(); };
const flyers = (g: Game) => g.world.actors.filter((a): a is HammerBro => a instanceof HammerBro && a.spawnedBySomething);
const zone = (g: Game, part: string) => g.world.entities.find((e) => e.name.includes(part))!;

const bills = load('5-3', { allHammerBros: true });
put(bills, zone(bills, 'bulletBillStart').x + 3 * TILE);
ok(until(bills, () => flyers(bills).length > 0, 4) && count(bills, BulletBill) === 0, 'the Bullet Bill zone sends Hammer Bros');
ok(flyers(bills)[0]!.vx < -100, `flying in from the right (vx ${flyers(bills)[0]?.vx.toFixed(0)})`);

const cheeps = load('2-3', { allHammerBros: true });
put(cheeps, zone(cheeps, 'flyingCheepStart').x + 3 * TILE);
ok(until(cheeps, () => flyers(cheeps).length > 0, 4) && count(cheeps, FlyingCheep) === 0, 'flying Cheep Cheeps become Hammer Bros');
ok(flyers(cheeps)[0]!.vy < -500, `launched upwards (vy ${flyers(cheeps)[0]?.vy.toFixed(0)})`);

const laki = load('4-1', { allHammerBros: true });
put(laki, zone(laki, 'lakituStart').x + 3 * TILE);
ok(until(laki, () => flyers(laki).length > 0, 8) && count(laki, Spiney) === 0, 'Lakitu throws Hammer Bros');

const canon = load('5-1', { allHammerBros: true });
const top = canon.world.entities.find((e) => e.name === 'groundBillBlasterTop')!;
put(canon, top.x - 5 * TILE);
ok(until(canon, () => flyers(canon).length > 0, 6) && count(canon, BulletBill) === 0, 'Bill Blasters fire Hammer Bros');

// a flying Hammer Bro lands and starts his usual waving
const land = load('1-1', {}); const bro = HammerBro.sent(land.world, 14 * TILE, 3 * TILE, -170, true);
land.world.add(bro); put(land, 8 * TILE); land.world.viewLeft = 0;
ok(until(land, () => !bro.flying, 4) && Math.abs(bro.vx) <= 60, `it lands (vx ${bro.vx.toFixed(0)}, y ${bro.y.toFixed(0)})`);

// ---- Water mode ----
const wet = load('1-1', { waterMode: true });
wet.mario.reset(100, 13 * TILE); run(wet, 0.1);
ok(wet.mario.waterLevel && wet.mario.underWater, `a land level behaves as water (${wet.mario.waterLevel} ${wet.mario.underWater} y ${wet.mario.y} ${wet.mario.phase})`);
wet.state.cheats.waterMode = false; run(wet, 0.1);
ok(!wet.mario.waterLevel && !wet.mario.underWater && !wet.mario.noStomp, 'switching it off while playing');
wet.state.cheats.waterMode = true; run(wet, 0.1);
ok(wet.mario.waterLevel, 'and on again');
const goom = wet.world.actors.find((a): a is Goomba => a instanceof Goomba)!; goom.die(wet.world);
ok(goom.vx === 0, 'enemies do not hop aside when they die under water');

const c = newCheats(); unlockAll(c);
ok((['allGroundIsBricks', 'allHammerBros', 'waterMode'] as const).every((id) => isUnlocked(c, id)), 'the three can be switched');
done();
