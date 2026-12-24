/** `?debug&col=N`: Mario must appear standing on something, with room above and no enemy on top of him. */
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { debugStart } from '../src/core/debugStart.ts';
import { ok, done, mkArea } from './helpers.ts';

const at = (puts: [number, number, string][], col: number, holes: number[] = []) => {
  const area = mkArea(puts);
  for (const c of holes) area.cells[7]![c] = [];
  return debugStart(new Game(area).world, col);
};
const px = (c: number) => c * TILE + TILE / 2;
const same = (p: { x: number; y: number } | null, c: number, row: number) => !!p && p.x === px(c) && p.y === row * TILE;

ok(same(at([], 5), 5, 7), 'on open ground: that column, feet on the ground');
ok(same(at([[5, 6, 'groundNormal'], [5, 5, 'groundNormal']], 5), 5, 5), 'inside a wall: on top of it');
ok(same(at([[5, 6, 'groundNormal']], 5), 5, 6), 'one block: on top of it, not inside');
ok(same(at([], 5, [5]), 6, 7), 'over a pit: the nearest column with ground');
ok(same(at([[5, 5, 'brick']], 5), 5, 5), 'no room between ground and a low brick: goes on top');
{
  const p = at([[5, 6, 'enemyGoomba']], 5);
  ok(!!p && Math.abs(p.x - px(5)) >= 6 * TILE, 'an enemy there: moves at least 6 columns away');
}
ok(at([], 3, [...Array(12).keys()]) === null, 'no ground anywhere: no suggestion');
done();
