/** Level.as: the enemy object a cell stands for (null = not ported yet). */
import { makeEntity, type LevelEntity } from './levelEntities.ts';
import { DEFAULT_RULES, type Rules } from './rules.ts';
import { Spiney } from './lakitu.ts';
import { Enemy, Goomba, rng } from './enemies.ts';
import { Cheep, Bloopa } from './swimmers.ts';
import { Koopa, Beetle } from './koopas.ts';
import { Piranha } from './piranha.ts';
import { HammerBro } from './hammerBro.ts';
import { Barrel, Crab, Fly, FireEnemy, Icicle, SpikeTop } from './specialEnemies.ts';

/** Level.forcePiranhaType. */
function recolored(cell: LevelEntity, rules: Rules): LevelEntity {
  const to = rules.piranhas.startsWith('green') ? 'Green' : rules.piranhas.startsWith('red') ? 'Red' : null;
  return to ? { ...cell, name: cell.name.replace(/Green|Red/, to) } : cell;
}

/** "All Pipes": Level.addPiranhaAtLocationIfNotThere for every pipe mouth without a piranha of its own. */
export function extraPiranhas(entities: readonly LevelEntity[], rules: Rules, allHammerBros = false): Piranha[] {
  if (rules.piranhas !== 'allPipes' && !rules.piranhas.endsWith('All')) return [];
  const out: Piranha[] = [];
  for (const e of entities) {
    const up = e.name.includes('PipeBottomLeft');
    if (!up && !e.name.includes('PipeTopLeft')) continue;
    // The level puts an upright piranha one row above the pipe mouth and an upside-down one in the mouth's own cell.
    const row = up ? e.row : e.row - 1;
    // With "all Hammer Bros" the map's piranhas are not there, so every pipe mouth gets one.
    const own = !allHammerBros && entities.some((o) => o.col === e.col && o.row === row && o.name.startsWith('enemyPiranha') && o.name.includes('UpsideDown') === up);
    if (own) continue;
    const name = `enemyPiranha${rules.piranhas.startsWith('red') ? 'Red' : 'Green'}${up ? 'UpsideDown' : ''}`;
    out.push(new Piranha(makeEntity({ name, props: { shiftRight: 'true' } }, e.col, row)));
  }
  return out;
}

export function makeEnemy(cell: LevelEntity, areaType = 'normal', rules: Rules = DEFAULT_RULES, allHammerBros = false): Enemy | null {
  if (allHammerBros && cell.name.startsWith('enemy') && !cell.name.includes('Bowser')) return new HammerBro(cell, areaType); // Level.buildLevel
  if (cell.name.startsWith('enemyGoomba')) {
    if (rules.goombas === 'buzzy') return new Beetle({ ...cell, name: 'enemyBeetle' }); // Koopa takes its clip from the name
    if (rules.goombas === 'spiny') return Spiney.walking(cell);
    if (rules.goombas === 'spikeTop') return new SpikeTop(cell);
    return new Goomba(cell);
  }
  if (cell.name.startsWith('enemyPiranha')) return new Piranha(recolored(cell, rules));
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
