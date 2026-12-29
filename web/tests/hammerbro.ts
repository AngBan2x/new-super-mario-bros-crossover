import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { HammerBro, Hammer, BulletBill, Canon } from '../src/core/hammerBro.ts';
import { rng } from '../src/core/enemies.ts';
import { idle, ok, done, mkArea, run } from './helpers.ts';

const all = <T>(g: Game, c: new (...a: never[]) => T): T[] => g.world.actors.filter((a): a is T & typeof a => a instanceof c) as T[];
const half = rng.next;

// 1. Hammer Bro waves within one tile around its spot and throws hammers
{
  const g = new Game(mkArea([[6, 6, 'enemyHamBro']]));
  const hb = all(g, HammerBro)[0]!; g.mario.reset(2 * TILE, 7 * TILE);
  let min = 1e9, max = -1e9, hammers = 0, seen = new Set<number>();
  for (let i = 0; i < 60 * 12; i++) {
    g.step(SIM_DT, idle); min = Math.min(min, hb.x); max = Math.max(max, hb.x);
    for (const h of all(g, Hammer)) if (!seen.has(h.id)) { seen.add(h.id); hammers++; }
  }
  ok(min >= 6 * TILE + 16 - 17 && max <= 6 * TILE + 16 + 17, `waves +-16 px (${min.toFixed(0)}..${max.toFixed(0)})`);
  ok(hammers >= 6 && hammers <= 40, `throws hammers (${hammers} in 12 s)`);
  ok(hb.facing === -1, 'faces Mario (on its left)');
}
// 2. Hammer: arc to the Mario side, hurts Mario
{
  const g = new Game(mkArea([[6, 6, 'enemyHamBro']]));
  const hb = all(g, HammerBro)[0]!; g.mario.reset(1 * TILE, 7 * TILE);
  let h: Hammer | undefined; for (let i = 0; i < 60 * 5 && !h; i++) { g.step(SIM_DT, idle); h = all(g, Hammer)[0]; }
  ok(!!h, 'a hammer appears'); if (h) {
    ok(h.vx === -120 && h.vy === -200, 'thrown to the left at 120 px/s, up at 200');
    ok(hb.vy !== 0 || Math.abs(h.y - (hb.y - 48 * 1.2)) < 4, 'starts 1.2 body heights above the feet');
    const y0 = h.y; run(g, 0.2); ok(h.y < y0 || h.removed, 'it rises first');
    h.x = g.mario.x; h.y = g.mario.y - 10; g.mario.power = 'small'; g.step(SIM_DT, idle);
    ok(!g.mario.alive || g.mario.phase !== 'normal', 'a hammer hurts Mario');
  }
}
// 3. Stomp = +1000
{
  const g = new Game(mkArea([[6, 6, 'enemyHamBro']]));
  const hb = all(g, HammerBro)[0]!; run(g, 0.1);
  g.mario.reset(hb.x, hb.y - 100);
  for (let i = 0; i < 120 && hb.live; i++) g.step(SIM_DT, idle);
  ok(!hb.live && g.state.score >= 1000, `stomping a Hammer Bro gives 1000 (${g.state.score})`);
}
// 4. Chase variant walks towards Mario at once; the plain one after 27 s
{
  const g = new Game(mkArea([[8, 6, 'enemyHamBroChase']]));
  const hb = all(g, HammerBro)[0]!; g.mario.reset(1 * TILE, 7 * TILE); const x0 = hb.x; run(g, 1);
  ok(hb.x < x0 - 40, `Chase walks left (${(hb.x - x0).toFixed(0)})`);
  const g2 = new Game(mkArea([[8, 6, 'enemyHamBro']])); const h2 = all(g2, HammerBro)[0]!; g2.mario.reset(1 * TILE, 7 * TILE); const y0 = h2.x; run(g2, 5);
  ok(Math.abs(h2.x - y0) <= 17, 'the normal one stays put at first');
}
// 5. Jumps: with a floor above it is a high jump and it passes up through
{
  const g = new Game(mkArea([[6, 6, 'enemyHamBro']])); const hb = all(g, HammerBro)[0]!; g.mario.reset(2 * TILE, 7 * TILE);
  let jumped = false; for (let i = 0; i < 60 * 8; i++) { g.step(SIM_DT, idle); if (hb.y < 7 * TILE - 20) jumped = true; }
  ok(jumped, 'jumps at random');
}
// 6. Bullet Bill zone: one at a time at the right edge, flying left at 170 px/s, stomp +200
{
  const a = mkArea([[1, 1, 'bulletBillStart'], [11, 1, 'bulletBillEnd']]);
  const g = new Game(a); g.mario.reset(5 * TILE, 7 * TILE); g.world.viewLeft = 0; run(g, 0.6);
  const b = all(g, BulletBill); ok(b.length === 1, 'a Bullet Bill appears in the zone');
  const bb = b[0]!; ok(bb.x > 440 && bb.x <= 512 + 16, `entered at the right edge (${bb.x.toFixed(0)})`);
  ok(bb.y % TILE === 0 && bb.y >= 3 * TILE && bb.y <= 7 * TILE, `on a tile row (${bb.y})`);
  const x0 = bb.x; run(g, 0.5); ok(Math.abs((x0 - bb.x) - 85) < 3, 'flies left at 170 px/s');
  run(g, 0.3); ok(all(g, BulletBill).length === 1, 'only one at a time');
  g.mario.reset(bb.x, bb.y - 100); for (let i = 0; i < 90 && bb.live; i++) { bb.x = g.mario.x; g.step(SIM_DT, idle); }
  ok(!bb.live && g.state.score >= 200, 'stomp gives 200');
}
void half;
// 7. Bill Blaster: fires towards Mario from behind the cannon, at most 2, not when Mario is next to it
{
  const g = new Game(mkArea([[6, 5, 'groundBillBlasterTop'], [6, 6, 'groundBillBlasterMiddle'], [6, 7, 'groundBillBlasterBottom']]));
  g.mario.reset(1 * TILE, 7 * TILE);
  let seen = 0, firstDir = 0, behind = false; const ids = new Set<number>();
  for (let i = 0; i < 60 * 12; i++) { g.step(SIM_DT, idle); for (const b of all(g, BulletBill)) if (!ids.has(b.id)) { ids.add(b.id); seen++; if (!firstDir) { firstDir = b.vx; behind = b.behindGround; } } }
  ok(seen >= 2, `the cannon fires (${seen} bills in 12 s)`);
  ok(firstDir === -170 && behind, 'the first goes left (Mario is on its left), starting behind the blaster');
  const g2 = new Game(mkArea([[6, 5, 'groundBillBlasterTop'], [6, 6, 'groundBillBlasterMiddle'], [6, 7, 'groundBillBlasterBottom']]));
  g2.mario.reset(6 * TILE + 16 + 40, 7 * TILE); let n2 = 0;
  for (let i = 0; i < 60 * 8; i++) { g2.step(SIM_DT, idle); n2 += all(g2, BulletBill).length; }
  ok(n2 === 0, 'it does not fire while Mario is within 2 tiles');
}
// Canon is a Ground: the original pauses its timer while it is off screen (Ground.checkStgPos: 3 tiles left, 2 right).
{
  const billsAfter = (col: number, view: number, secs: number) => {
    const g = new Game(mkArea([])); g.world.viewLeft = view; g.mario.reset(2 * TILE, 7 * TILE);
    g.world.add(new Canon(col, 5));
    let fired = 0; const seen = new Set<number>();
    for (let i = 0; i < 60 * secs; i++) { g.step(SIM_DT, idle); for (const b of all(g, BulletBill)) if (!seen.has(b.id)) { seen.add(b.id); fired++; } }
    return fired;
  };
  ok(billsAfter(40, 0, 10) === 0, 'a blaster far ahead never fires');
  ok(billsAfter(10, 20 * TILE, 10) === 0, 'nor one left behind');
  ok(billsAfter(17, 0, 10) > 0, 'one just past the right edge (2 tiles) does');
  ok(billsAfter(10, 0, 10) > 0, 'and one on screen does');
}
done();
