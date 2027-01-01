// Title screen (TitleLevel + StartMenu): prompt timing, the start menu and the demo that walks Mario.
import { TitleScreen } from '../src/core/titleScreen.ts';
import { TitleDemo } from '../src/core/titleDemo.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { ok, done, mkArea, stand } from './helpers.ts';

const s = new TitleScreen();
const wait = (secs: number) => { for (let i = 0; i < Math.round(secs / SIM_DT); i++) s.step(SIM_DT); };
wait(5.3);
ok(!s.prompt && s.version, 'the version shows alone at first');
wait(0.4);
ok(s.prompt && !s.version, 'at 5.5 s the prompt appears and the version goes for good');
wait(0.5);
ok(!s.prompt && !s.version, 'the prompt blinks every half second');

ok(s.press('confirm') === null && s.menuOpen && s.cursor === 0, 'any key opens the start menu');
ok(!s.prompt, 'no prompt under the menu');
ok(s.press('confirm') === null, 'it cannot be used while it grows');
wait(0.2);
ok(s.press('down')?.sfx === 'fireball' && s.cursor === 1, 'down moves the mushroom');
ok(s.press('confirm') === null, 'load game is not there yet');
s.press('down'); s.press('down');
ok(s.cursor === 0, 'the list wraps');
s.press('up');
ok(s.cursor === 2, 'also upwards');
ok(s.press('cancel')?.sfx === undefined && !s.menuOpen, 'attack closes the menu');
s.press('other'); wait(0.2);
const c = s.press('confirm');
ok(c?.sfx === 'coin' && s.lines[0]!.id === 'mapPack', 'new game opens its options (tests/newGameMenu.ts)');
{
  const o = new TitleScreen(); o.press('other'); o.step(0.2);
  o.press('down'); o.press('down');
  const r = o.press('confirm');
  ok(r?.openOptions === true && r.sfx === 'coin' && o.menuOpen, 'options opens the options menus (tests/pauseMenu.ts)');
  o.step(1); o.optionsClosed();
  ok(o.menuOpen && o.cursor === 2 && o.boxScale === 0, 'back from the options the start menu grows again');
}

// Demo: Mario waits 5 s, walks right no faster than 110 px/s, jumps walls and gaps and nothing hurts him.
const area = mkArea([[7, 6, 'groundNormal']]);
const g = new Game(area, { start: { x: 48, y: 7 * TILE } });
stand(g, 48);
const demo = new TitleDemo(g);
const play = (secs: number) => { for (let i = 0; i < Math.round(secs / SIM_DT); i++) demo.step(SIM_DT); };
play(4.9);
ok(g.mario.x === 48, 'he stands still for 5 seconds');
let top = 0, jumped = false;
for (let i = 0; i < 240; i++) { demo.step(SIM_DT); top = Math.max(top, g.mario.vx); jumped ||= g.mario.vy < 0; }
ok(top > 100 && top <= 110, `walks at 110 px/s (top ${top.toFixed(0)})`);
ok(jumped && g.mario.x > 8 * TILE, `jumps over the wall (x ${g.mario.x.toFixed(0)})`);
g.mario.power = 'big'; g.mario.hit();
ok(g.mario.phase === 'normal' && g.mario.power === 'big', 'takes no damage');
ok(!demo.over, 'the level goes on');
g.stage = 'flag';
ok(!demo.over, 'and while he slides down the pole');
g.stage = 'walk';
ok(demo.over, 'it ends when he lets go of the pole, without walking to the castle');
done();
