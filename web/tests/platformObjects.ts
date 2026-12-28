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
