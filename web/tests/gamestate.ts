import { GameState, COIN_SCORE, COINS_FOR_NEW_LIFE, LIVES_MAX, SCORE_MAX } from '../src/core/gameState.ts';
import { t, setLanguage } from '../src/i18n/index.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

const s = new GameState();
s.addCoin();
ok(s.coins === 1 && s.score === COIN_SCORE, 'a coin gives +1 coin and 200 points');
for (let i = 1; i < COINS_FOR_NEW_LIFE; i++) s.addCoin();
ok(s.coins === 0 && s.lives === 4, '100 coins give a life and reset the counter');
s.score = SCORE_MAX - 10; s.addPoints(500);
ok(s.score === SCORE_MAX, 'score is capped');
for (let i = 0; i < 200; i++) s.addLife();
ok(s.lives === LIVES_MAX, 'lives are capped at 99');
const g = new GameState(); for (let i = 0; i < 10; i++) g.loseLife();
ok(g.lives === 0, 'lives do not go below 0');
const ev: string[] = []; g.onEvent = (e) => ev.push(e.type); g.addCoin();
ok(ev.join() === 'coin,points', 'events: coin then points');
ok(t('hud.time') === 'TIME', 'default language is English');
setLanguage('es'); ok(t('hud.time') === 'TIEMPO', 'Spanish strings'); setLanguage('en');

console.log(fails ? `\n${fails} FALLOS` : '\nTodo OK'); process.exit(fails ? 1 : 0);
