/** Level.as: the enemy object a cell stands for (null = not ported yet). */
import type { LevelEntity } from './levelEntities.ts';
import { Enemy, Goomba, rng } from './enemies.ts';
import { Cheep, Bloopa } from './swimmers.ts';
import { Koopa, Beetle } from './koopas.ts';
import { Piranha } from './piranha.ts';
import { HammerBro } from './hammerBro.ts';

export function makeEnemy(cell: LevelEntity, areaType = 'normal'): Enemy | null {
  if (cell.name.startsWith('enemyGoomba')) return new Goomba(cell);
  if (cell.name.startsWith('enemyPiranha')) return new Piranha(cell);
  if (cell.name.includes('Beetle')) return new Beetle(cell);
  if (cell.name.includes('Koopa')) return new Koopa(cell);
  if (cell.name.startsWith('enemyCheep')) return new Cheep(cell, rng.next() > 0.5); // Level.as: a coin decides red (fast) or green (slow)
  if (cell.name.startsWith('enemyBlooper')) return new Bloopa(cell, areaType === 'water');
  if (cell.name.includes('HamBro')) return new HammerBro(cell, areaType);
  return null;
}
