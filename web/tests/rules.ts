import { mkArea, stand, run, ok, done } from './helpers.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { DEFAULT_RULES, type Rules } from '../src/core/rules.ts';
import { Goomba } from '../src/core/enemies.ts';
import { Beetle } from '../src/core/koopas.ts';
import { Spiney } from '../src/core/lakitu.ts';
import { SpikeTop } from '../src/core/specialEnemies.ts';
import { Piranha } from '../src/core/piranha.ts';

const game = (puts: [number, number, string][], r: Partial<Rules> = {}) => new Game(mkArea(puts), { rules: { ...DEFAULT_RULES, ...r } });
const enemies = (g: Game) => g.world.actors.filter((a) => 'clip' in a && 'health' in a) as any[];
const piranhas = (g: Game) => g.world.actors.filter((a): a is Piranha => a instanceof Piranha);

// Lives
ok(game([]).state.lives === 3, 'three lives by default');
const g1 = game([], { lives: 1 });
ok(g1.state.lives === 1, 'Lives setting gives the initial lives');
ok(g1.onMarioDied() === 'gameOver' && g1.state.lives === 1, 'game over resets to the configured lives');

// When Hit
const hurt = (whenHit: Rules['whenHit'], fire: boolean) => { const g = game([], { whenHit }); stand(g, 100, true); g.mario.fire = fire; g.mario.hit(); run(g, 1.9); return g.mario; };
let m = hurt('previousState', true);
ok(m.power === 'big' && !m.fire && m.phase === 'normal', 'previous state: fire Mario stays big without fire');
m = hurt('previousState', false);
ok(m.power === 'small', 'previous state: big Mario shrinks');
m = hurt('loseEverything', true);
ok(m.power === 'small' && !m.fire, 'lose everything: fire Mario becomes small');
m = hurt('instantDeath', false);
ok(!m.alive, 'instant death kills a big Mario');
const g2 = game([]); stand(g2, 100, true); g2.mario.fire = true; g2.mario.hit();
ok(g2.mario.translucent && g2.mario.freezesWorld, 'losing the flower freezes the game and makes Mario translucent');
run(g2, 1.05); ok(g2.mario.invuln > 0, 'and then he cannot be hit for a while');

// Goombas
const put: [number, number, string][] = [[9, 6, 'enemyGoomba']];
ok(enemies(game(put))[0] instanceof Goomba, 'goomba by default');
ok(enemies(game(put, { goombas: 'buzzy' }))[0] instanceof Beetle, 'replaced by a Buzzy Beetle');
ok(enemies(game(put, { goombas: 'buzzy' }))[0].clip === 'BeetleMc', 'and drawn as one');
ok(enemies(game(put, { goombas: 'spiny' }))[0].clip.includes('Spiney'), 'the Spiny has its own clip');
ok(enemies(game(put, { goombas: 'spikeTop' }))[0].clip.includes('SpikeTop'), 'so has the Spike Top');
const sp = enemies(game(put, { goombas: 'spiny' }))[0];
ok(sp instanceof Spiney && sp.vx === -65 && sp.x === 9 * TILE + 16 && sp.y === 7 * TILE, 'replaced by a walking Spiny');
ok(enemies(game(put, { goombas: 'spikeTop' }))[0] instanceof SpikeTop, 'replaced by a Spike Top');

// Enemy speed
ok(enemies(game(put, { fastEnemies: true }))[0].vx === -90, 'fast enemies walk at 90');
ok(enemies(game(put))[0].vx === -65, 'and back to 65 on the next game');

// Piranhas
const pipe: [number, number, string][] = [[4, 5, 'groundPipeTopLeft'], [5, 5, 'groundPipeTopRight']];
ok(piranhas(game(pipe)).length === 0, 'some pipes: only the ones in the level');
let p = piranhas(game(pipe, { piranhas: 'allPipes' }));
ok(p.length === 1 && p[0]!.x === 5 * TILE && !p[0]!.red && !p[0]!.upsideDown, 'all pipes: a green one in the middle of the pipe');
ok(piranhas(game(pipe, { piranhas: 'redAll' }))[0]!.red, 'red all pipes');
const own: [number, number, string][] = [...pipe, [4, 4, 'enemyPiranhaGreen&&shiftRight']];
ok(piranhas(game(own, { piranhas: 'allPipes' })).length === 1, 'a pipe that has its own piranha gets no second one');
ok(piranhas(game(own, { piranhas: 'redSome' }))[0]!.red, 'red some pipes recolours the level ones');
ok(!piranhas(game([...pipe, [4, 4, 'enemyPiranhaRed&&shiftRight']], { piranhas: 'greenSome' }))[0]!.red, 'green some pipes');
p = piranhas(game([[4, 3, 'groundPipeBottomLeft']], { piranhas: 'allPipes' }));
ok(p.length === 1 && p[0]!.upsideDown, 'bottom openings get an upside down one');

// Attack strength (Enemy.takeDamage: int(dmg * dmgMult))
const bowserHealth = (strength: Rules['strength']) => {
  const g = game([[9, 6, 'enemyBowser']], { strength });
  const b = enemies(g)[0]; b.hitByFireball(g.world, { x: 0, hitEnemy() {} }); return b.health;
};
ok(bowserHealth('normal') === 4000, 'normal fireball takes 1000');
ok(bowserHealth('veryStrong') === 2000, 'very strong takes 3000');
ok(bowserHealth('veryWeak') === 4340, 'very weak takes 660');
done();
