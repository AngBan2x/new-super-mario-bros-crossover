/**
 * Level.buildLevel with "all ground is bricks": every ground tile becomes a Brick, except pipes, Bill Blasters,
 * what is already unbreakable and what stands from the flag (or one tile before the axe) on. Cells are built row by row,
 * so the rows above the flag or the axe have not seen them yet.
 */
import type { Area } from './levelParser.ts';
import { TILE } from './tiles.ts';

const GROUND = ['ground', 'block', 'cloudFace', 'platform', 'box'];
const PIPE_SIDE_BOTTOM = 'groundPipeEndLeftBottom';
const COIN = 'Coin'; // Brick.IT_SINGLE_COIN

export function brickGround(area: Area): Area {
  let flagX = Infinity, axeX = Infinity;
  const has = (col: number, row: number, name: string) => area.cells[row]?.[col]?.some((o) => o.name === name) ?? false;
  const cells = area.cells.map((cols, row) => cols.map((cell, col) => cell.map((o) => {
    const x = col * TILE;
    if (o.name === 'flag') flagX = x + (o.props['shiftRight'] !== undefined ? TILE / 2 : 0);
    if (o.name === 'bowserAxe') axeX = x;
    if (!GROUND.some((g) => o.name.includes(g)) || /BillBlaster|UnbreakableBrick|Pipe/.test(o.name) || x >= flagX || x >= axeX - TILE) return o;
    // Level.getSpawnedBrickItem: the brick under the side of a pipe keeps a coin.
    const props: Record<string, string> = has(col + 1, row - 1, PIPE_SIDE_BOTTOM) ? { ContainedItem: COIN } : {};
    return { name: 'brick', props };
  })));
  return { ...area, cells };
}
