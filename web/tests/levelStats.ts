/** StatManager.startLevelStats: what a level was entered with (restart level) and what a level change keeps (level select). */
import { ok, done } from './helpers.ts';
import { GameState } from '../src/core/gameState.ts';
import { levelStats, restoreState } from '../src/core/levelStats.ts';

const state = new GameState(5);
state.score = 4200; state.coins = 37;
const entry = levelStats(state, { power: 'big', fire: true });
state.addCoin(); state.loseLife();
ok(entry.lives === 5 && entry.coins === 37 && entry.score === 4200 && entry.power === 'big' && entry.fire, 'the snapshot does not follow the game');
const back = restoreState(entry);
ok(back !== state && back.lives === 5 && back.coins === 37 && back.score === 4200, 'a restarted level gets the values it was entered with');
const now = restoreState(levelStats(state, { power: 'small', fire: false }));
ok(now.lives === 4 && now.coins === 38 && now.score === 4400, 'level select keeps the current values');
done();
