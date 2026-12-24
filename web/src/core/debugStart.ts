/** Debug only (`?debug&col=N`): a safe place to drop Mario near a column, not in the ground, on an enemy or over a pit. */
import type { World } from './world.ts';
import { TILE } from './tiles.ts';

const ENEMY_CLEARANCE = 6; // about 3 s of walking: columns on each side without enemies or fire bars
const HAZARD = /^(enemy|firebar)/i;

/** Feet position on the lowest floor of the nearest usable column (right first), or null if there is none. */
export function debugStart(world: World, col: number): { x: number; y: number } | null {
  const { cols, rows, cells } = world.area;
  const danger = (c: number): boolean => cells.some((line) => line[c]?.some((o) => HAZARD.test(o.name)));
  const clear = (c: number): boolean => {
    for (let i = c - ENEMY_CLEARANCE + 1; i < c + ENEMY_CLEARANCE; i++) if (i >= 0 && i < cols && danger(i)) return false;
    return true;
  };
  /** Row of the floor under two free cells (room for big Mario), from the bottom up. */
  const floor = (c: number): number | null => {
    for (let r = rows - 1; r >= 2; r--) if (world.solidAt(c, r) && !world.solidAt(c, r - 1) && !world.solidAt(c, r - 2)) return r;
    return null;
  };
  for (let d = 0; d < cols; d++) {
    for (const c of d ? [col + d, col - d] : [col]) {
      if (c < 0 || c >= cols || !clear(c)) continue;
      const r = floor(c);
      if (r !== null) return { x: c * TILE + TILE / 2, y: r * TILE };
    }
  }
  return null;
}
