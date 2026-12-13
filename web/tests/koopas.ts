import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { Enemy, Goomba, ENEMY_WALK_SPEED } from '../src/core/enemies.ts';
import { Koopa } from '../src/core/koopas.ts';
import { StarBurst } from '../src/core/actors.ts';
import { idle, ok, done, mkArea, stand, run } from './helpers.ts';

const koopas = (g: Game) => g.world.actors.filter((a): a is Koopa => a instanceof Koopa);
const enemies = (g: Game) => g.world.actors.filter((a): a is Enemy => a instanceof Enemy);
const green = (c: number, r = 6) => [c, r, 'enemyKoopaGreen'] as [number, number, string];
/** Drops Mario from above onto the Koopa until he stomps it. */
function stompIt(g: Game, k: Koopa): void {
  g.mario.reset(k.x, k.y - 90); g.mario.power = 'small';
  for (let i = 0; i < 120 && k.state !== 'shell'; i++) g.step(SIM_DT, idle);
}
/** Puts a Koopa in the resting-shell state by stomping it from a safe distance. */
function shellOf(g: Game, k: Koopa): void {
  g.mario.reset(k.x, k.y - 90); g.mario.power = 'small';
  for (let i = 0; i < 120 && k.state !== 'shell'; i++) g.step(SIM_DT, idle);
  g.mario.reset(3 * TILE, 7 * TILE); // out of the way
}

// 1. Placement, box and walk (28x28, 65 px/s like the Goomba)
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!;
  ok(k.x === 8 * TILE + 16 && k.y === 7 * TILE && k.box.top === 7 * TILE - 28 && k.box.rht - k.box.lft === 28, 'Koopa placed on its tile with a 28x28 hit box');
  ok(k.vx === -ENEMY_WALK_SPEED && k.state === 'walk', 'walks left at 65 px/s');
  run(g, 0.5); ok(k.y === 7 * TILE && k.x < 8 * TILE + 16 - 30, 'walks on the ground');
  ok(k.animFrame() >= 2 && k.animFrame() <= 3, 'uses the walk frames');
}
// 2. Stomp: 100 points, shell, stopped; Mario bounces
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!; stompIt(g, k);
  ok(k.state === 'shell' && k.vx === 0 && g.state.score === 100, 'stomping a Koopa makes a still shell (+100)');
  ok(g.mario.vy < 0, 'Mario bounces');
  ok(k.animFrame() === 4, 'shown with the shell frame');
}
// 3. Shell timers: legs after 3.8 s, walks again about 4.95 s after the stomp
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!; shellOf(g, k);
  run(g, 3.5); ok(k.state === 'shell' && k.animFrame() === 4, 'still a plain shell after 3.5 s');
  const seen = new Set<number>(); for (let i = 0; i < 1.0 / SIM_DT; i++) { g.step(SIM_DT, idle); seen.add(k.animFrame()); }
  ok(seen.has(10) && k.state === 'shell', 'the legs flicker (shellFeet) before it walks again');
  run(g, 0.9); ok(k.state === 'walk' && k.animFrame() >= 2 && k.animFrame() <= 3, 'it comes out of the shell and walks (~5 s)');
}
// 4. Kick: touching a resting shell kicks it away at 360 px/s without hurting Mario (+400)
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!; shellOf(g, k); k.vx = 0;
  const x0 = k.x;
  g.mario.reset(x0 - 60, 7 * TILE); for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
  const s0 = g.state.score;
  for (let i = 0; i < 90 && k.state === 'shell'; i++) g.step(SIM_DT, { ...idle, right: true });
  ok(k.state === 'kicked', 'walking into a shell kicks it');
  ok(g.state.score - s0 === 400, 'kick from the ground without a stomp streak: +400');
  ok(g.mario.alive && g.mario.phase === 'normal' && g.mario.power === 'small', 'Mario is not hurt by the shell he kicked');
  ok(g.world.actors.some((a) => a instanceof StarBurst), 'a star burst appears at the kick');
  run(g, 0.1); ok(Math.abs(k.vx) === 360 && k.vx > 0, 'it slides away from Mario at 360 px/s');
  ok(k.animFrame() >= 5 && k.animFrame() <= 8, 'spin frames');
}
// 5. A kicked shell kills what it hits: 500, then 800
{
  const g = new Game(mkArea([green(3), [7, 6, 'enemyGoomba'], [9, 6, 'enemyGoomba']]));
  const k = koopas(g)[0]!; shellOf(g, k);
  g.mario.reset(1 * TILE, 7 * TILE); k.x = 4 * TILE; k.vx = 0;
  for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
  g.mario.reset(k.x - 24, 7 * TILE);
  const s0 = g.state.score; g.step(SIM_DT, { ...idle, right: true });
  for (let i = 0; i < 90 && k.state !== 'kicked'; i++) g.step(SIM_DT, { ...idle, right: true });
  g.mario.reset(1 * TILE, 7 * TILE);
  for (const e of enemies(g)) if (e instanceof Goomba) e.vx = 0;
  run(g, 1.2);
  const goombas = enemies(g).filter((e) => e instanceof Goomba);
  ok(goombas.every((e) => e.state === 'die'), 'both Goombas were killed by the shell');
  ok(g.state.score - s0 === 400 + 500 + 800, 'kick 400, then 500 and 800 for the chain');
}
// 6. Kicked shell bounces off walls and breaks bricks
{
  const g = new Game(mkArea([green(8), [3, 6, 'brick']]));
  const k = koopas(g)[0]!; shellOf(g, k);
  k.x = 6 * TILE; k.vx = 0; for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
  g.mario.reset(k.x + 40, 7 * TILE); g.step(SIM_DT, idle);
  for (let i = 0; i < 120 && k.state !== 'kicked'; i++) g.step(SIM_DT, { ...idle, left: true });
  g.mario.reset(10 * TILE, 7 * TILE);
  ok(k.state === 'kicked' && k.vx < 0, 'kicked towards the brick');
  const bricks = () => g.world.entities.filter((e) => e.kind === 'brick' && !e.removed).length;
  run(g, 1.0);
  ok(bricks() === 0, 'a kicked shell breaks a brick it hits from the side');
  ok(k.vx > 0, 'and it turns around');
}
// 7. Mario stomps a kicked shell once the grace period is over: it stops
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!; shellOf(g, k);
  k.x = 5 * TILE; k.vx = 0; for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
  g.mario.reset(k.x - 24, 7 * TILE);
  for (let i = 0; i < 90 && k.state !== 'kicked'; i++) g.step(SIM_DT, { ...idle, right: true });
  g.mario.reset(10 * TILE, 7 * TILE); run(g, 0.4);
  const s0 = g.state.score;
  g.mario.reset(k.x + 40, k.y - 31); g.mario.power = 'small'; // just above the path of the moving shell, falling onto it
  for (let i = 0; i < 120 && k.state === 'kicked'; i++) g.step(SIM_DT, idle);
  ok(k.state === 'shell' && k.vx === 0, 'stomping a kicked shell stops it');
  ok(g.state.score - s0 === 100, 'the stomp gives the streak value');
}
// 8. A red Koopa turns around at a ledge; a green one walks off
{
  const puts: [number, number, string][] = [[3, 6, 'groundNormal'], [4, 6, 'groundNormal'], [5, 6, 'groundNormal'], [6, 6, 'groundNormal']];
  const g = new Game(mkArea([...puts, [5, 5, 'enemyKoopaRed']]));
  const r = koopas(g)[0]!; run(g, 4);
  ok(r.y === 6 * TILE && r.x > 3 * TILE && r.x < 7 * TILE, 'the red Koopa stays on its platform');
  const g2 = new Game(mkArea([...puts, [5, 5, 'enemyKoopaGreen']]));
  const gr = koopas(g2)[0]!; run(g2, 2.2);
  ok(gr.y === 7 * TILE, 'the green Koopa walks off the ledge');
}
// 9. Winged green jumps; stomped it loses the wings and walks (+400)
{
  const g = new Game(mkArea([[8, 6, 'enemyWingedKoopaGreen']]));
  const k = koopas(g)[0]!; ok(k.state === 'fly', 'starts flying');
  let top = k.y; for (let i = 0; i < 2 / SIM_DT; i++) { g.step(SIM_DT, idle); top = Math.min(top, k.y); }
  ok(7 * TILE - top > 50 && 7 * TILE - top < 75, 'the green Paratroopa jumps ~61 px');
  ok(k.animFrame() <= 1, 'wing frames');
  g.mario.reset(k.x, k.y - 120); g.mario.power = 'small';
  for (let i = 0; i < 150 && k.state === 'fly'; i++) g.step(SIM_DT, idle);
  ok(k.state === 'walk' && g.state.score === 400, 'a stomped Paratroopa walks and gives 400');
}
// 10. Red vertical flyer: sine wave +-85 around its start; stomped it becomes a walker that no longer avoids ledges
{
  const g = new Game(mkArea([[8, 4, 'enemyWingedKoopaRed']]));
  const k = koopas(g)[0]!; const y0 = k.y; let lo = y0, hi = y0;
  for (let i = 0; i < 6 / SIM_DT; i++) { g.step(SIM_DT, idle); lo = Math.min(lo, k.y); hi = Math.max(hi, k.y); }
  ok(Math.abs(y0 - lo - 85) < 3 && Math.abs(hi - y0 - 85) < 3 && k.x === 8 * TILE + 16, 'sweeps 85 px up and down in place');
  ok(k.facing === -1, 'faces left');
}
// 11. Horizontal flyer: x swings +-85 around its start, y sweeps +-16
{
  const g = new Game(mkArea([[6, 4, 'enemyWingedKoopaHorizontalGreen']]));
  const k = koopas(g)[0]!; const x0 = k.x, y0 = k.y; let xl = x0, xh = x0, yl = y0, yh = y0;
  for (let i = 0; i < 8 / SIM_DT; i++) { g.step(SIM_DT, idle); xl = Math.min(xl, k.x); xh = Math.max(xh, k.x); yl = Math.min(yl, k.y); yh = Math.max(yh, k.y); }
  ok(Math.abs(x0 - xl - 85) < 3 && Math.abs(xh - x0 - 85) < 3, 'swings 85 px each way');
  ok(Math.abs(y0 - yl) <= 17 && Math.abs(yh - y0) <= 17 && yh - yl > 20, 'and drifts vertically within half a tile');
}
// 12. Fireball: +200 and flipped
{
  const g = new Game(mkArea([green(8)]));
  stand(g, 4 * TILE, true); g.mario.fire = true;
  const k = koopas(g)[0]!; k.vx = 0;
  g.step(SIM_DT, { ...idle, run: true }); g.step(SIM_DT, idle);
  for (let i = 0; i < 300 && k.state !== 'die'; i++) g.step(SIM_DT, idle);
  ok(k.state === 'die' && g.state.score === 200 && k.animFrame() === 4, 'a fireball kills a Koopa (+200), shown as its flipped shell');
}
// 13. Block bump under a Koopa: it is thrown up as a shell (no points)
{
  const g = new Game(mkArea([[4, 5, 'brick'], [4, 4, 'enemyKoopaGreen']]));
  const k = koopas(g)[0]!; k.vx = 0;
  stand(g, 4 * TILE + 16); const s0 = g.state.score;
  for (let i = 0; i < 60 && k.state === 'walk'; i++) g.step(SIM_DT, { ...idle, jump: true });
  ok(k.state === 'shell' && g.state.score - s0 <= 50, 'the bumped Koopa becomes a shell without dying');
  ok(Math.abs(k.vx) === ENEMY_WALK_SPEED, 'and slides away from the block while it falls');
}
// 14. Kick points depend on the timers and on the stomp streak
{
  const g = new Game(mkArea([green(8)]));
  const k = koopas(g)[0]!; shellOf(g, k); k.vx = 0;
  run(g, 4.2); // legs showing: bonus window
  g.mario.reset(k.x - 24, 7 * TILE); const s0 = g.state.score;
  for (let i = 0; i < 90 && k.state === 'shell'; i++) g.step(SIM_DT, { ...idle, right: true });
  ok(k.state === 'kicked' && g.state.score - s0 === 500, 'kicking it while the legs are out gives 500');
}
done();
