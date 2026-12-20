import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Bowser, BowserFake, BowserFireBall } from '../src/core/bowser.ts';
import { Hammer } from '../src/core/hammerBro.ts';
import { idle, ok, done, mkArea, run } from './helpers.ts';

const all = <T>(g: Game, c: new (...a: never[]) => T): T[] => g.world.actors.filter((a): a is T & typeof a => a instanceof c) as T[];
const arena = (bowser = 'enemyBowser&&BowserType=Fireball', col = 9): Game => {
  const puts: [number, number, string][] = [[col, 6, bowser]];
  for (let c = 1; c <= 10; c++) puts.push([c, 7, 'bowserBridge']);
  return new Game(mkArea(puts));
};

// 1. Walks left (30 px/s) inside the bridge limits and faces left
{
  const g = arena(); const b = all(g, Bowser)[0]!; g.mario.reset(1 * TILE, 7 * TILE);
  let min = 1e9;
  for (let i = 0; i < 60 * 6; i++) { g.step(SIM_DT, idle); min = Math.min(min, b.x - 14.5); }
  ok(b.facing === -1, 'faces left while Mario is on his left');
  ok(min >= TILE + 3 * TILE - 1, `never goes left of bridge start + 3 tiles (${min.toFixed(0)})`);
}
// 2. Chases Mario when he is behind him
{
  const g = arena(); const b = all(g, Bowser)[0]!; g.mario.reset(11 * TILE, 7 * TILE); run(g, 0.3);
  ok(b.facing === 1 && b.vx > 30, `runs right after Mario (vx ${b.vx})`);
}
// 3. Breathes fire: at most 2 alive, flies left at 160, hurts Mario
{
  const g = arena(); g.mario.reset(1 * TILE, 7 * TILE); const seen = new Set<number>(); let maxAlive = 0;
  for (let i = 0; i < 60 * 14; i++) { g.step(SIM_DT, idle); const f = all(g, BowserFireBall); maxAlive = Math.max(maxAlive, f.length); for (const x of f) seen.add(x.id); }
  ok(seen.size >= 2, `breathes fire (${seen.size} in 14 s)`); ok(maxAlive <= 2, `max 2 alive (${maxAlive})`);
  const g2 = arena(); g2.mario.reset(1 * TILE, 7 * TILE);
  let fb: BowserFireBall | undefined; for (let i = 0; i < 60 * 8 && !fb; i++) { g2.step(SIM_DT, idle); fb = all(g2, BowserFireBall)[0]; }
  ok(!!fb && fb.vx === -160, 'the fire ball flies left at 160 px/s');
  if (fb) { fb.x = g2.mario.x; fb.y = g2.mario.y - 10; g2.mario.power = 'small'; g2.step(SIM_DT, idle); ok(!g2.mario.alive || g2.mario.phase !== 'normal', 'the fire ball hurts Mario'); }
}
// 4. Hammer type throws hammers (max 6), no fire
{
  const g = arena('enemyBowser&&BowserType=Hammer'); g.mario.reset(1 * TILE, 7 * TILE); let maxH = 0, fires = 0, seen = new Set<number>();
  for (let i = 0; i < 60 * 8; i++) { g.step(SIM_DT, idle); maxH = Math.max(maxH, all(g, Hammer).length); for (const f of all(g, BowserFireBall)) seen.add(f.id); }
  fires = seen.size;
  ok(maxH >= 3 && maxH <= 6, `throws hammers, max 6 alive (${maxH})`); ok(fires === 0, 'no fire in the Hammer variant');
}
// 5. Five fire balls kill him (+5000); a fire ball is spent each time
{
  const g = arena(); const b = all(g, Bowser)[0]!; g.mario.reset(1 * TILE, 7 * TILE); let spent = 0;
  const fb = { x: 0, hitEnemy: () => { spent++; } } as never;
  for (let i = 0; i < 4; i++) b.hitByFireball(g.world, fb);
  ok(b.live, 'alive after 4 fire balls'); b.hitByFireball(g.world, fb);
  ok(!b.live && g.state.score >= 5000, `dies with the 5th (${g.state.score})`); ok(spent === 5, 'each fire ball is spent');
  ok(b.animFrame() === 18, 'world 1 shows die_1 (frame 18)');
}
// 6. Stomping does not work; head box hurts
{
  const g = arena(); const b = all(g, Bowser)[0]!; run(g, 0.2);
  g.mario.reset(b.x, b.y - 100); g.mario.power = 'small'; for (let i = 0; i < 90; i++) g.step(SIM_DT, idle);
  ok(b.live && (!g.mario.alive || g.mario.phase !== 'normal'), 'Bowser is not stompable and hurts');
  const g2 = arena(); const b2 = all(g2, Bowser)[0]!; run(g2, 0.2); const hb = b2.extraBoxes[0]!;
  ok(hb.rht <= b2.x - 14 + 1e-6 && hb.lft >= b2.x - 44 - 1e-6, 'head box sticks out in front (left)');
  g2.mario.reset((hb.lft + hb.rht) / 2, hb.bot + 2); g2.mario.power = 'small'; g2.step(SIM_DT, idle);
  ok(!g2.mario.alive || g2.mario.phase !== 'normal', 'touching the head hurts');
}
// 7. Fake Bowser walks +-5 tiles around its spot and has its own sprites
{
  const g = new Game(mkArea([[6, 6, 'enemyBowserFake&&BowserType=Fireball']])); const f = all(g, BowserFake)[0]!; g.mario.reset(1 * TILE, 7 * TILE);
  let min = 1e9, max = -1e9; for (let i = 0; i < 60 * 10; i++) { g.step(SIM_DT, idle); min = Math.min(min, f.x); max = Math.max(max, f.x); }
  ok(f.clip === 'BowserFakeMc', 'uses BowserFakeMc'); ok(min >= 6 * TILE + 16 - 5 * TILE - 20 && max <= 6 * TILE + 16 + 5 * TILE + 20, `range +-5 tiles (${min.toFixed(0)}..${max.toFixed(0)})`);
}
done();
