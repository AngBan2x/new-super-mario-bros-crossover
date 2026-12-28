// Corner rounding (HitTester.CORNER_ROUNDING_AMOUNT = 9): a jumping head that clips a block's corner by less than that slides
// past it, unless the block has a neighbour on the side Mario is mostly in.
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { idle, ok, done, mkArea } from './helpers.ts';

const jumpAt = (puts: [number, number, string][], x: (half: number) => number) => {
  const g = new Game(mkArea(puts), {});
  g.mario.reset(x(g.mario.hitW / 2), 7 * TILE); for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
  g.state.sfx.clear();
  let min = 1e9, bonk = false;
  for (let i = 0; i < 30; i++) { g.step(SIM_DT, { ...idle, jump: true }); min = Math.min(min, g.mario.y - g.mario.hitH); bonk ||= g.state.sfx.has('hitCeiling'); }
  return { x: g.mario.x, half: g.mario.hitW / 2, min, bonk };
};
const block: [number, number, string] = [5, 4, 'groundNormal']; // x 160..192, bottom 160
{ const r = jumpAt([block], (h) => 5 * TILE + 5 - h); ok(r.min < 4 * TILE && !r.bonk && r.x + r.half <= 5 * TILE + 0.01, `left corner: slides past (head ${r.min.toFixed(1)}, x ${r.x.toFixed(1)})`); }
{ const r = jumpAt([block], (h) => 6 * TILE - 5 + h); ok(r.min < 4 * TILE && !r.bonk && r.x - r.half >= 6 * TILE - 0.01, `right corner: slides past (x ${r.x.toFixed(1)})`); }
{ const r = jumpAt([block], (h) => 5 * TILE + 10 - h); ok(r.min >= 5 * TILE - 0.01 && r.bonk, `10 px in: bumps (head ${r.min.toFixed(1)})`); }
{ const r = jumpAt([block, [4, 4, 'groundNormal']], (h) => 5 * TILE + 5 - h); ok(r.min >= 5 * TILE - 0.01 && r.bonk, 'no rounding in the middle of a row of blocks'); }
{ const r = jumpAt([[5, 4, 'brick']], (h) => 5 * TILE + 5 - h); ok(r.min < 4 * TILE, 'bricks round too'); }
done();
