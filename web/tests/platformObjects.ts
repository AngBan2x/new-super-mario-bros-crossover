// Objects other than Mario on moving platforms: they only ride while they overlap it (AnimatedObject resets onPlatform every
// frame), and Mario's fireball bounces on top of a platform and blows up against its side or underside (MarioFireBall.hitGround).
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { MovingPlatform } from '../src/core/platforms.ts';
import { Koopa } from '../src/core/koopas.ts';
import { Pickup } from '../src/core/pickups.ts';
import { Fireball } from '../src/core/actors.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { idle, ok, done, mkArea } from './helpers.ts';

const fresh = () => { const g = new Game(mkArea([]), {}); g.mario.reset(16, 7 * TILE); g.world.initPlatforms('normal'); return g; };
const plat = (g: Game, type: string, x: number, y: number, width = 4): MovingPlatform => {
  const ent = { kind: 'platform', x: x - 16, y, props: { type, width: String(width) }, removed: false } as never;
  const p = new MovingPlatform(ent, 'normal', 100 * TILE); g.world.platforms.push(p); return p;
};
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.step(SIM_DT, idle); };

{ // a kicked shell slides off a rising platform and falls
  const g = fresh(); const p = plat(g, 'ConstantRise', 160, 150);
  const k = new Koopa({ name: 'enemyKoopaGreen', x: 160 - 16, y: 100 - TILE } as never); g.world.add(k);
  steps(g, 40);
  ok(Math.abs(k.y - p.top) < 0.01, `Koopa rides the platform (y ${k.y.toFixed(1)} top ${p.top.toFixed(1)})`);
  (k as unknown as { state: string }).state = 'kicked'; k.vx = 360;
  steps(g, 20);
  const y0 = k.y;
  ok(k.x - k.halfW > p.right, 'the shell left the platform horizontally');
  steps(g, 6);
  ok(k.y > y0 && k.y > p.top + 4, `the shell falls (y ${k.y.toFixed(1)} top ${p.top.toFixed(1)})`);
}
{ // same for a mushroom
  const g = fresh(); const p = plat(g, 'ConstantRise', 160, 150);
  const m = new Pickup('mushroom', { x: 160 - 16, y: 60 } as never); m.inBox = false; m.vx = 0; g.world.add(m);
  steps(g, 40);
  ok(Math.abs(m.y - p.top) < 0.01, 'mushroom rides the platform');
  m.vx = 120; steps(g, 35);
  ok(m.x - 16 > p.right && m.y > p.top + 16, `mushroom walks off and falls (y ${m.y.toFixed(1)} top ${p.top.toFixed(1)})`);
}
{ // fireball bounces on a platform
  const g = fresh(); const p = plat(g, 'StepFall', 160, 160, 8);
  const f = new Fireball(80, 160, 1); g.world.add(f); // starts above the platform, moving right and down
  let bounced = false, below = false;
  for (let i = 0; i < 20; i++) { g.step(SIM_DT, idle); if (f.vy < 0) bounced = true; if (f.box.bot > p.top + 2) below = true; }
  ok(bounced && !below && !f.exploding, 'fireball bounces on top of the platform');
}
{ // and blows up against its side
  const g = fresh(); plat(g, 'StepFall', 160, 140, 2);
  const f = new Fireball(100, 180, 1); g.world.add(f); f.vy = 0; f.y = 150;
  steps(g, 6);
  ok(f.exploding, 'fireball blows up against the side of a platform');
}
{ // Mario walking off a rising platform falls too
  const g = fresh(); const p = plat(g, 'ConstantRise', 160, 180);
  g.mario.reset(160, 150); steps(g, 30);
  ok(g.mario.onGround && Math.abs(g.mario.y - p.top) < 0.01, 'Mario rides the platform');
  for (let i = 0; i < 30; i++) g.step(SIM_DT, { ...idle, right: true, run: true });
  for (let i = 0; i < 10 && g.mario.x - g.mario.hitW / 2 <= p.right; i++) g.step(SIM_DT, { ...idle, right: true, run: true });
  for (let i = 0; i < 8; i++) g.step(SIM_DT, { ...idle, right: true, run: true });
  ok(g.mario.x - g.mario.hitW / 2 > p.right && g.mario.y > p.top + 4 && !g.mario.onGround, `Mario falls off (y ${g.mario.y.toFixed(1)} top ${p.top.toFixed(1)})`);
}
// Platforms are `Ground` in the original: solid from the sides and from below too (HitTester.groundHitTest).
const still = (g: Game, x: number, y: number, width = 4) => plat(g, 'StepFall', x, y, width);
{ // Mario walks into the side of a platform at body height
  const g = fresh(); const p = still(g, 200, 7 * TILE - 24); // top 200, bottom 216, floor at 224
  g.mario.reset(100, 7 * TILE); steps(g, 3);
  for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, right: true });
  ok(Math.abs(g.mario.x + g.mario.hitW / 2 - p.left) < 0.5 && g.mario.y === 7 * TILE, `side wall stops Mario (x ${g.mario.x.toFixed(1)}, left ${p.left})`);
  g.mario.reset(300, 7 * TILE); steps(g, 3);
  for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, left: true });
  ok(Math.abs(g.mario.x - g.mario.hitW / 2 - p.right) < 0.5, 'and from the other side');
}
{ // a horizontal platform pushes him
  const g = fresh(); const p = still(g, 200, 200);
  g.mario.reset(p.left - 20, 7 * TILE); steps(g, 3);
  p.platType = 'StepConstantRight'; p.x = g.mario.x - g.mario.hitW / 2 - p.width / 2 - 1; (p as unknown as { lastX: number; active: boolean }).lastX = p.x; (p as unknown as { active: boolean }).active = true;
  const x0 = g.mario.x; steps(g, 30);
  ok(g.mario.x > x0 + 30 && g.mario.x - g.mario.hitW / 2 >= p.right - 0.5, 'a moving platform pushes Mario with its side');
}
{ // jumping from below bumps the head
  const g = fresh(); const p = still(g, 200, 130);
  g.mario.reset(200, 7 * TILE); steps(g, 3); g.state.sfx.clear();
  let min = 1e9, bonk = false;
  for (let i = 0; i < 40; i++) { g.step(SIM_DT, { ...idle, jump: true }); min = Math.min(min, g.mario.y - g.mario.hitH); bonk ||= g.state.sfx.has('hitCeiling'); }
  ok(min >= p.top + 16 - 0.01 && bonk, `underside is a ceiling (head ${min.toFixed(1)}, bottom ${p.top + 16})`);
}
{ // corner rounding: clipping the corner by less than 9 px slides him past instead of bumping (CORNER_ROUNDING_AMOUNT)
  const g = fresh(); const p = still(g, 200, 160);
  g.mario.reset(p.left - g.mario.hitW / 2 + 5, 7 * TILE); steps(g, 3);
  let min = 1e9; for (let i = 0; i < 40; i++) { g.step(SIM_DT, { ...idle, jump: true }); min = Math.min(min, g.mario.y - g.mario.hitH); }
  ok(min < p.top && g.mario.x + g.mario.hitW / 2 <= p.left + 0.5, `corner rounding (head ${min.toFixed(1)}, x ${g.mario.x.toFixed(1)})`);
}
{ // enemies and pickups turn around at the side
  const g = fresh(); const p = still(g, 200, 200);
  const k = new Koopa({ name: 'enemyKoopaGreen', x: 290 - 16, y: 6 * TILE } as never); g.world.add(k);
  const m = new Pickup('mushroom', { x: 80 - 16, y: 6 * TILE } as never); m.inBox = false; m.y = 7 * TILE; m.vx = 120; g.world.add(m);
  g.mario.reset(16, 3 * TILE);
  let kMin = 1e9, mMax = 0;
  for (let i = 0; i < 60; i++) { g.step(SIM_DT, idle); kMin = Math.min(kMin, k.x - k.halfW); mMax = Math.max(mMax, m.x + 14); }
  ok(kMin >= p.right - 0.5 && k.vx > 0, `Koopa bounces off the side (min ${kMin.toFixed(1)}, right ${p.right})`);
  ok(mMax <= p.left + 2.5 && m.vx < 0, `mushroom bounces off the side (max ${mMax.toFixed(1)}, left ${p.left})`);
}
{ // real level: a kicked shell thrown across the 1-2 lift shaft never rides above the platform it left
  const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
  const lv = parseLevel(xml, '1-2');
  let checked = 0, bad = 0;
  for (const area of lv.areas.values()) {
    const g = new Game(area, { time: 400, levelId: '1-2' }); g.world.initPlatforms('normal');
    for (const p of g.world.platforms.filter((q) => q.platType === 'ConstantRise')) {
      const k = new Koopa({ name: 'enemyKoopaGreen', x: p.x - 16, y: p.top - 2 * TILE } as never);
      g.mario.reset(p.x - 6 * TILE, 2 * TILE); g.world.viewLeft = null; g.world.add(k);
      steps(g, 20);
      if (Math.abs(k.y - p.top) > 0.01) continue;
      (k as unknown as { state: string }).state = 'kicked'; k.vx = 360; checked++;
      steps(g, 20);
      let prev = k.y;
      for (let i = 0; i < 6; i++) { steps(g, 1); if (k.x - k.halfW > p.right && !k.removed && k.y < prev - 1) bad++; prev = k.y; }
    }
  }
  ok(checked > 0 && bad === 0, `1-2 lifts: shells leave them and never rise (${checked} checked)`);
}
done();
