/** Level.as: the enemy object a cell stands for (null = not ported yet). */
import type { LevelEntity } from './levelEntities.ts';
import { Enemy, Goomba, rng } from './enemies.ts';
import { Cheep, Bloopa } from './swimmers.ts';
import { Koopa, Beetle } from './koopas.ts';
import { Piranha } from './piranha.ts';
import { HammerBro } from './hammerBro.ts';
import { Barrel, Crab, Fly, FireEnemy, Icicle, SpikeTop } from './specialEnemies.ts';

export function makeEnemy(cell: LevelEntity, areaType = 'normal'): Enemy | null {
  if (cell.name.startsWith('enemyGoomba')) return new Goomba(cell);
  if (cell.name.startsWith('enemyPiranha')) return new Piranha(cell);
  if (cell.name.includes('Beetle')) return new Beetle(cell);
  if (cell.name.includes('Koopa')) return new Koopa(cell);
  if (cell.name.startsWith('enemyCheep')) return new Cheep(cell, rng.next() > 0.5); // Level.as: a coin decides red (fast) or green (slow)
  if (cell.name.startsWith('enemyBlooper')) return new Bloopa(cell, areaType === 'water');
  if (cell.name.includes('HamBro')) return new HammerBro(cell, areaType);
  if (cell.name.startsWith('enemyBarrel')) return new Barrel(cell);
  if (cell.name.startsWith('enemyCrab')) return new Crab(cell);
  if (cell.name.startsWith('enemyFireEnemy')) return new FireEnemy(cell);
  if (cell.name.startsWith('enemyFly')) return new Fly(cell);
  if (cell.name.startsWith('enemyIcicle')) return new Icicle(cell);
  if (cell.name.startsWith('enemySpikeTop')) return new SpikeTop(cell);
  return null;
}
