/** Level.as: the enemy object a cell stands for (null = not ported yet). */
import type { LevelEntity } from './levelEntities.ts';
import { Enemy, Goomba } from './enemies.ts';
import { Koopa, Beetle } from './koopas.ts';
import { Piranha } from './piranha.ts';

export function makeEnemy(cell: LevelEntity): Enemy | null {
  if (cell.name.startsWith('enemyGoomba')) return new Goomba(cell);
  if (cell.name.startsWith('enemyPiranha')) return new Piranha(cell);
  if (cell.name.includes('Beetle')) return new Beetle(cell);
  if (cell.name.includes('Koopa')) return new Koopa(cell);
  return null;
}
