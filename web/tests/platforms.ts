import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { MovingPlatform } from '../src/core/platforms.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { idle, ok, done } from './helpers.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1'); const area = lv.areas.get(lv.mainArea)!;

// Synthetic platforms placed into a level with open space: land on top, ride along, jump through from below.
const g = new Game(area, { time: lv.time });
const mk = (type: string, x: number, y: number, width = 4): MovingPlatform => {
  const ent = { kind: 'platform', col: Math.floor((x - 16) / 32), row: Math.floor(y / 32), x: x - 16, y, w: 32, h: 16, props: { type, width: String(width) }, removed: false } as never;
  const p = new MovingPlatform(ent, 'normal', 480); g.world.platforms.push(p); return p;
};
const p = mk('WaveHorizontal', 300, 200);
g.mario.reset(300, 120); g.mario.vx = 0;
for (let i = 0; i < 120; i++) g.step(SIM_DT, idle);
ok(g.mario.onGround && Math.abs(g.mario.y - p.top) < 0.01, `Mario lands on the platform (y ${g.mario.y.toFixed(2)} top ${p.top})`);
const x0 = g.mario.x - p.x;
for (let i = 0; i < 90; i++) g.step(SIM_DT, idle);
ok(Math.abs(g.mario.x - p.x - x0) < 0.5, 'Mario is carried horizontally');
g.world.platforms.length = 0;

// StepFall only falls while someone stands on it
const q = mk('StepFall', 600, 200, 2);
for (let i = 0; i < 30; i++) g.step(SIM_DT, idle);
ok(q.y === 200, 'StepFall stays put with nobody on it');
g.mario.reset(600, 150); g.mario.vx = 0;
for (let i = 0; i < 50; i++) g.step(SIM_DT, idle);
ok(q.y > 200 && Math.abs(g.mario.y - q.y) < 0.5, `StepFall drops with Mario (y ${q.y.toFixed(1)})`);
g.world.platforms.length = 0;

// One-way: rising from below passes through
let cx = 40; while ([...Array(14).keys()].some((rw) => g.world.solidAt(cx, rw)) || [...Array(14).keys()].some((rw) => g.world.solidAt(cx + 1, rw))) cx++;
const r = mk('StepFall', cx * 32 + 16, 300, 2);
g.mario.reset(cx * 32 + 16, 400); g.mario.vx = 0; g.mario.vy = -600;
let min = 1e9; for (let i = 0; i < 40; i++) { g.step(SIM_DT, idle); min = Math.min(min, g.mario.y); }
ok(min < r.top, 'platform does not block Mario from below');

// Springs: Mario is held while the spring compresses, then launched (500 px/s, 1000 with a jump press)
{
  const lv2 = parseLevel(xml, '2-1'); const a2 = lv2.areas.get('a')!;
  for (const boost of [false, true]) {
    const g2 = new Game(a2, { time: 400 }); const sp = g2.world.springs[0]!;
    g2.mario.reset(sp.x + 16, sp.top - 40); g2.mario.vx = 0;
    let launched = 0, minY = 1e9, t = 0;
    for (let i = 0; i < 120; i++) {
      g2.step(SIM_DT, boost && g2.mario.onSpring && !launched ? { ...idle, jump: true } : idle);
      if (g2.mario.vy < -400 && !launched) launched = g2.mario.vy;
      if (launched) minY = Math.min(minY, g2.mario.y); t++;
    }
    ok(launched !== 0 && Math.abs(launched + (boost ? 1000 : 500) - 1550 * SIM_DT) < 60, `spring launches Mario (vy ${launched.toFixed(0)}, boost ${boost})`);
    ok(minY < sp.y, 'Mario rises above the spring');
  }
}
// Springs are solid like ground: they block Mario from the sides and from below
{
  const lv2 = parseLevel(xml, '2-1'); const a2 = lv2.areas.get('a')!;
  const g2 = new Game(a2, { time: 400 }); const sp = g2.world.springs[0]!;
  g2.mario.reset(sp.x - 40, sp.y + 32 - 1); g2.mario.vx = 0; // standing beside it, feet at the tile bottom
  for (let i = 0; i < 90; i++) g2.step(SIM_DT, { ...idle, right: true });
  ok(g2.mario.x + g2.mario.hitW / 2 <= sp.left + 1e-6, `spring blocks Mario walking into its side (x ${g2.mario.x.toFixed(1)}, left ${sp.left})`);
  const g3 = new Game(a2, { time: 400 }); const s3 = g3.world.springs[0]!;
  g3.mario.reset(s3.x + 16, s3.y + 32 + 60); g3.mario.vy = -600;
  let minHead = 1e9; for (let i = 0; i < 12; i++) { g3.step(SIM_DT, idle); minHead = Math.min(minHead, g3.mario.y - g3.mario.hitH); }
  ok(minHead >= s3.y + 32 - 1e-6, 'spring blocks Mario rising into its underside');
}
// Pulley: standing on the lowest platform snaps the rope (+1000) and both platforms fall, accelerating to 350 px/s
{
  const lv3 = parseLevel(xml, '3-3'); const g3 = new Game(lv3.areas.get(lv3.mainArea)!, { time: 400 });
  const pu = g3.world.pulleys[0]!; const pa = pu.a; const score0 = g3.state.score;
  g3.mario.reset(pa.x, pa.top - 20);
  let maxVy = 0;
  for (let i = 0; i < 60 * 4; i++) { g3.step(SIM_DT, idle); if (pa.platType === 'PullyFalling') maxVy = Math.max(maxVy, pa.vy); }
  ok(pa.platType === 'PullyFalling' && pu.b.platType === 'PullyFalling', 'both platforms fall after the rope snaps');
  ok(maxVy > 340, `falling platforms accelerate to ~350 px/s (max ${maxVy.toFixed(0)})`);
  ok(g3.state.score - score0 >= 1000, 'PULLY_FALL awards 1000 points');
}
done();
