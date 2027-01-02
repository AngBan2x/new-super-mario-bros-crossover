// data/Cheats.as + the unlock conditions of StatManager / Level, and what each ported cheat does in the game.
import { readFileSync } from 'node:fs';
import { newCheats, newProgress, isUnlocked, unlockAll, levelBeaten, gameBeaten, absorb, konami, marioAlpha } from '../src/core/cheats.ts';
import { GameState } from '../src/core/gameState.ts';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { bounce } from '../src/core/blocks.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { TILE } from '../src/core/tiles.ts';
import { ok, done, idle } from './helpers.ts';
import { t, setLanguage, type StringKey } from '../src/i18n/index.ts';
import { CHEAT_IDS } from '../src/core/cheats.ts';

const c = newCheats(), p = newProgress();
ok(isUnlocked(c, 'classicScroll') && !isUnlocked(c, 'invincible') && !isUnlocked(c, 'levelSelect'), 'most cheats start locked');
ok(levelBeaten(c, 1).join() === 'infiniteTime' && levelBeaten(c, 1).length === 0, 'beat any level: infinite time, once');
ok(levelBeaten(c, 4).join() === 'extraCheckpoints', 'beat a castle: extra checkpoints');
const tally = (o: Partial<Record<'defeated' | 'stomped' | 'armored' | 'bricks' | 'cheeps' | 'hammerBros', number>>) => ({ defeated: 0, stomped: 0, armored: 0, bricks: 0, cheeps: 0, hammerBros: 0, ...o });
ok(absorb(c, p, tally({ hammerBros: 49, stomped: 300 })).length === 0, '49 Hammer Bros are not enough; stomps wait for the game to be beaten');
const last = tally({ hammerBros: 1 });
ok(absorb(c, p, last).join() === 'evilHammerBros' && last.hammerBros === 0, 'the 50th: evil Hammer Bros (the tally is taken)');
ok(gameBeaten(c, p, 'Smb', 'normal').sort().join() === 'allGroundIsBricks,bouncyPits,infiniteLives', 'beating SMB without continues');
p.continues = 1;
ok(gameBeaten(c, p, 'Special', 'hard').join() === 'allHammerBros', 'Special: all Hammer Bros');
ok(gameBeaten(c, p, 'Smb', 'hard').length === 0 && gameBeaten(c, p, 'LostLevels', 'hard').join() === 'levelSelect', 'every map set on hard: level select');
ok(absorb(c, p, tally({ bricks: 1000 })).join() === 'alwaysBreakBricks', 'after the game is beaten a threshold unlocks at once');
unlockAll(c); ok(isUnlocked(c, 'waterMode'), 'the code unlocks everything');

const keys = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'cancel', 'confirm'] as const;
let at = 0, result = '';
for (const k of keys) { const r = konami(at, k); at = r.index; result = r.state; }
ok(result === 'done', 'Konami code: B is attack, A is jump');
ok(konami(1, 'down').state === 'wrong', 'a wrong key ends it');

const s = new GameState(); s.cheats = { infiniteLives: true }; s.loseLife(); ok(s.lives === 3, 'infinite lives');

const load = (id: string, cheats: object) => {
  const lv = parseLevel(readFileSync('../assets/documents/levelDataSmb.xml', 'utf8'), id);
  const state = new GameState(); state.cheats = cheats as any;
  return new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: id, areas: lv.areas, mainArea: lv.mainArea, state, lockedCp: lv.lockedCp } as any);
};
const run = (g: Game, secs: number, inp = idle) => { for (let i = 0; i < secs / SIM_DT; i++) g.step(SIM_DT, inp); };

const inv = load('1-1', { invincible: true }); inv.mario.reset(100, 13 * TILE); inv.mario.hit();
ok(inv.mario.alive, 'invincible');
const time = load('1-1', { infiniteTime: true }); time.mario.reset(100, 13 * TILE); time.state.time = 2; run(time, 3);
ok(time.mario.alive && !time.timeUp, 'infinite time: the clock running out does not kill');
const brick = load('1-1', { alwaysBreakBricks: true });
const b = brick.world.entities.find((e) => e.kind === 'brick' && !e.block?.item)!;
bounce(brick.world, b); ok(brick.state.tally.bricks === 1, 'always break bricks (and the broken ones are counted)');
const plain = load('1-1', {}); const b2 = plain.world.entities.find((e) => e.kind === 'brick' && !e.block?.item)!;
bounce(plain.world, b2); ok(plain.state.tally.bricks === 0, 'without the cheat small Mario only bounces it');
const cp = load('5-1', {}); ok(!cp.extraCheckpoints, 'extra checkpoints off'); cp.state.cheats.extraCheckpoints = true; ok(cp.extraCheckpoints, 'switched on while playing');

const pit = load('1-1', { bouncyPits: true }); pit.mario.reset(100, 13 * TILE);
const col = 69; // the first pit of 1-1
pit.mario.reset(col * TILE + TILE / 2, 13 * TILE); run(pit, 0.6);
ok(pit.mario.alive && pit.mario.vy < 0, `bouncy pits throw Mario back up (y ${pit.mario.y.toFixed(0)}, vy ${pit.mario.vy.toFixed(0)})`);
ok(marioAlpha(false, false) === 1 && marioAlpha(true, false) === 0.65, 'Mario is opaque, translucent after a hit');
ok(marioAlpha(false, true) === 0.75 && marioAlpha(true, true) === 0.75, 'with the invincibility cheat: forceTakeNoDamage alpha');

// StatManager.convertTimeToScore: with infinite time the flag is raised at once and the seconds left are not counted
const inf = load('1-1', { infiniteTime: true });
const pole = inf.world.pole!;
inf.mario.reset(pole.x - 20, pole.base);
for (let i = 0; i < 60 * 2 && inf.stage !== 'flag'; i++) inf.step(SIM_DT, { ...idle, right: true });
for (let i = 0; i < 60 * 5 && inf.stage !== 'walk'; i++) inf.step(SIM_DT, idle);
const score = inf.state.score, left = inf.state.time;
for (let i = 0; i < 60 * 15 && inf.stage === 'walk'; i++) inf.step(SIM_DT, idle);
for (let i = 0; i < 120; i++) inf.step(SIM_DT, idle);
ok(left > 0 && (inf.stage as string) !== 'walk' && (inf.stage as string) !== 'timeScore' && inf.state.score === score, `infinite time: no time bonus (${inf.stage}, +${inf.state.score - score}, ${left} left)`);

const keysUsed = [...CHEAT_IDS.map((id) => `menu.${id}`), ...CHEAT_IDS.filter((id) => !isUnlocked(newCheats(), id)).map((id) => `lock.${id}`),
  ...['enterCode', 'worldNumber', 'levelNumber', 'goToWorld', 'backToMain'].map((id) => `menu.${id}`), 'cheat.unlocked'];
const missing = (['en', 'es'] as const).flatMap((l) => { setLanguage(l); return keysUsed.filter((k) => { try { return !t(k as StringKey); } catch { return true; } }); });
ok(missing.length === 0, `every cheat line has its texts (${missing.join()})`);
done();
