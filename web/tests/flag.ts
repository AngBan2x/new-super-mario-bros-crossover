import { HammerWeapon } from '../src/core/hammer.ts';
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { FLAG_DROP_SPEED } from '../src/core/flag.ts';
import { ScorePop, Fireball } from '../src/core/actors.ts';
import { makeEnemy } from '../src/core/enemyFactory.ts';
import { idle, ok, done } from './helpers.ts';

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1'); const area = lv.areas.get(lv.mainArea)!;

function runUntil(g: Game, cond: () => boolean, maxSecs: number, inp = idle): number {
  let t = 0; while (!cond() && t < maxSecs) { g.step(SIM_DT, inp); t += SIM_DT; } return t;
}

{
  const g = new Game(area, { time: lv.time }); const p = g.world.pole!;
  ok(!!p && p.base === 12 * TILE && !!g.world.castle, `1-1 has a flag pole (base ${p?.base}) and a castle flag`);
  ok(p.pointsAt(p.base - 10) === 100 && p.pointsAt(p.base - 0.3 * 297.6) === 400 && p.pointsAt(p.base - 0.5 * 297.6) === 800 && p.pointsAt(p.base - 0.7 * 297.6) === 2000 && p.pointsAt(p.base - 0.95 * 297.6) === 5000, 'pole scores by height (100/400/800/2000/5000)');
}
// Full sequence from a low touch with a walk to the castle
{
  const g = new Game(area, { time: lv.time }); const p = g.world.pole!;
  g.mario.reset(p.x - 20, p.base); g.mario.vx = 0;
  const startScore = g.state.score;
  runUntil(g, () => g.stage === 'flag', 2, { ...idle, right: true });
  ok(g.stage === 'flag' && g.mario.phase === 'flagSlide' && !g.clockRunning, 'touching the pole starts the sequence and stops the clock');
  ok(g.state.score - startScore === 100, 'touching at the base gives 100 points');
  const timeAtFlag = g.state.time;
  runUntil(g, () => g.stage === 'walk', 5);
  ok(g.stage === 'walk' && g.mario.phase === 'normal', 'Mario lets go after the flag lands plus 300 ms');
  ok(Math.abs(p.flagY - p.flagStopY) < 0.01, 'the flag reached the bottom');
  runUntil(g, () => g.stage === 'timeScore', 15);
  ok(g.stage === 'timeScore' && !g.mario.visible, 'Mario walks into the castle and disappears');
  const sc = g.state.score;
  runUntil(g, () => g.stage === 'castle' || g.stage === 'complete', 30);
  ok(g.state.time === 0 && g.state.score - sc === timeAtFlag * 50, `remaining time (${timeAtFlag}) converts to ${timeAtFlag * 50} points`);
  runUntil(g, () => g.stage === 'complete', 10);
  ok(g.stage === 'complete' && g.world.castle!.y <= g.world.castle!.endY + 0.01, 'castle flag raised and the level is complete');
}
// High touch scores more; score text mirrors the flag
{
  const g = new Game(area, { time: lv.time }); const p = g.world.pole!;
  g.mario.reset(p.x - 20, p.base - 250); g.mario.vy = 0; g.mario.onGround = false;
  runUntil(g, () => g.stage === 'flag', 2, { ...idle, right: true });
  ok(g.state.score >= 2000, `a high touch scores a lot (${g.state.score})`);
  const pop = g.world.actors.find((a): a is ScorePop => a instanceof ScorePop && a.tracksFlag)!;
  g.step(SIM_DT, idle);
  const y0 = pop.y, f0 = p.flagY; for (let i = 0; i < 20; i++) g.step(SIM_DT, idle);
  ok(pop.y < y0 && p.flagY > f0, 'the points text rises while the flag drops');
  ok(Math.abs(p.flagY - f0 - FLAG_DROP_SPEED * 20 * SIM_DT) < 0.01, 'the flag drops at 220 px/s');
}
// Touching the level exit stops Mario dead (Character.touchLevelExit): no sliding after he disappears
{
  const g = new Game(area, { time: lv.time }); const ex = g.world.byKind('levelExit')[0]!;
  g.mario.reset(ex.x - 160, ex.y + TILE); g.stage = 'walk';
  runUntil(g, () => g.stage === 'timeScore', 5);
  const x0 = g.mario.x; for (let i = 0; i < 30; i++) g.step(SIM_DT, idle);
  ok(g.mario.vx === 0 && g.mario.x === x0 && !g.mario.visible, 'Mario stops dead at the exit');
}
// Touching the pole destroys the enemies and projectiles on screen, the hammer included (EventManager.touchedFlagPole)
{
  const g = new Game(area, { time: lv.time }); const p = g.world.pole!;
  g.mario.reset(p.x - 20, p.base); g.viewLeft = p.x - 256;
  const goomba = () => makeEnemy({ name: 'enemyGoomba', col: 0, row: 0, x: 0, y: 0, props: {} } as never, area.type)!;
  const near = goomba(); near.x = p.x + 64; near.y = p.base; g.world.add(near);
  const far = goomba(); far.x = p.x + 900; far.y = p.base; g.world.add(far);
  const fire = new Fireball(p.x + 40, p.base - 64, 1); g.world.add(fire);
  g.hammer = new HammerWeapon(g.mario); g.world.add(g.hammer);
  const score = g.state.score;
  runUntil(g, () => g.stage === 'flag', 2, { ...idle, right: true });
  ok(near.removed && fire.removed, 'enemies and projectiles on screen vanish at the touch');
  ok(g.hammer === null && !g.world.actors.some((a) => a instanceof HammerWeapon && !a.removed), 'so does the hammer');
  ok(!far.removed, 'an enemy off screen is left alone');
  ok(g.state.score - score === 100, 'they give no points');
}
// Castle flag position: first visit (exit row) vs area entered again (Level.rebuildLevel, from the stage bottom)
{
  const g = new Game(area, { time: lv.time, areas: lv.areas, mainArea: lv.mainArea }); const ex = g.world.byKind('levelExit')[0]!;
  const first = g.world.castle!;
  const other = [...lv.areas.keys()].find((k) => k !== lv.mainArea)!;
  ok(first.startY === ex.y - TILE * 4 && first.endY === ex.y - TILE * 4.85, 'first visit: flag from the exit row');
  g.changeArea(other, 0); g.changeArea(lv.mainArea, 0);
  const again = g.world.castle!;
  ok(again.startY === area.rows * TILE - TILE * 7 && again.endY === again.startY - TILE * 0.85 && again.x === first.x, 'revisited area: flag from the stage bottom');
}
// Dying resets the sequence
{
  const g = new Game(area, { time: lv.time }); const p = g.world.pole!;
  g.mario.reset(p.x - 20, p.base); runUntil(g, () => g.stage === 'flag', 2, { ...idle, right: true });
  g.restart(); ok(g.stage === 'play' && g.mario.visible && g.mario.phase === 'normal', 'restart clears the sequence');
}
done();
