/** Level.as: the enemy object a cell stands for (null = not ported yet). */
import type { LevelEntity } from './levelEntities.ts';
import { Enemy, Goomba } from './enemies.ts';
import { Koopa } from './koopas.ts';

export function makeEnemy(cell: LevelEntity): Enemy | null {
  if (cell.name.startsWith('enemyGoomba')) return new Goomba(cell);
  if (cell.name.includes('Koopa')) return new Koopa(cell);
  return null;
}
