// InformativeBlackScreen (game over): GAME OVER, then CONTINUE? YES / NO; StatManager.changeToFirstWorldLevel.
import { ContinueScreen, continueLevel } from '../src/core/continueScreen.ts';
import { ok, done } from './helpers.ts';

const after = (secs: number) => { const c = new ContinueScreen(); for (let i = 0; i < Math.round(secs * 60); i++) c.step(1 / 60); return c; };
ok(after(4.4).phase === 'over' && after(4.6).phase === 'ask', 'GAME OVER lasts 4.5 s, then it asks to continue');
ok(after(600).phase === 'ask', 'it waits for the player as long as needed');
{ const c = after(1); ok(c.toggle() === null && c.confirm() === null && c.yes, 'no input while GAME OVER is up'); }
{ const c = after(5); ok(c.yes, 'YES is selected first');
  ok(c.toggle() === 'fireball' && !c.yes && c.toggle() === 'fireball' && c.yes, 'up/down switch the answer');
  const r = c.confirm(); ok(r?.yes === true && r.sfx === 'coin', 'YES sounds like a coin'); }
{ const c = after(5); c.toggle(); const r = c.confirm(); ok(r?.yes === false && r.sfx === 'hitCeiling', 'NO sounds like a hit block');
  ok(c.confirm() === null, 'only one choice'); }
const ids = ['1-1', '1-2', '2-1', '3-1', '3-3'];
ok(continueLevel(ids, '3-3', true) === '3-1' && continueLevel(ids, '1-2', true) === '1-1', 'YES goes back to the first level of the world');
ok(continueLevel(ids, '3-3', false) === '1-1', 'NO starts again from 1-1 (no title screen yet)');
done();
