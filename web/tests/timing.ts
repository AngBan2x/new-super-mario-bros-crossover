import { ANIM_FRAME_MS, DEL, timerPeriod, cycleFrame, tickAt } from '../src/core/animTiming.ts';
import { PaletteSheet, frameDelay } from '../src/core/paletteSheet.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// Un Timer de Flash a 30 fps solo dispara en limites de frame: periodo = retardo redondeado hacia arriba
ok(near(timerPeriod(DEL.FAST), ANIM_FRAME_MS), 'FAST (33.3) = 1 frame');
ok(near(timerPeriod(DEL.MIN_FAST), 2 * ANIM_FRAME_MS), 'MIN_FAST (50) = 2 frames (66.7 ms)');
ok(near(timerPeriod(DEL.MODERATE), 3 * ANIM_FRAME_MS), 'MODERATE (75) = 3 frames (100 ms)');
ok(near(timerPeriod(DEL.SLOW), 4 * ANIM_FRAME_MS), 'SLOW (100) = 4 frames (measured in the original: Goomba toggles every 133 ms)');
ok(near(timerPeriod(DEL.VERY_SLOW), 4 * ANIM_FRAME_MS), 'VERY_SLOW (115) = 4 frames (133 ms)');
ok(near(timerPeriod(DEL.SLOWEST), 4 * ANIM_FRAME_MS), 'SLOWEST (130) = 4 frames');
ok(near(timerPeriod(DEL.SUPER_SLOWEST), 9 * ANIM_FRAME_MS), 'SUPER_SLOWEST (280) = 9 frames (300 ms)');

// Ciclo: el primer frame se mantiene startDelay ticks extra
const seq = (n: number, d: number, len: number) => Array.from({ length: len }, (_, t) => cycleFrame(t, n, d)).join('');
ok(seq(4, 0, 9) === '012301230', 'ciclo de 4 frames sin retardo');
ok(seq(4, 2, 12) === '000123000123', 'ciclo de 4 frames con 2 ticks extra en el primero');
ok(cycleFrame(-1, 4, 0) === 3, 'tick negativo no rompe el ciclo');

// Tick segun el tiempo de juego
const p = timerPeriod(DEL.SLOWEST);
ok(tickAt(0, DEL.SLOWEST) === 0 && tickAt(p - 1, DEL.SLOWEST) === 0 && tickAt(p, DEL.SLOWEST) === 1, 'tickAt cambia en cada periodo');

// frameDelay: la fila turquesa de la hoja de paletas da los ticks extra del primer frame
const px = new Map<string, number>();
const sheet = new PaletteSheet((x, y) => px.get(`${x},${y}`) ?? 0, 68, 100);
ok(frameDelay(sheet, 55) === 0, 'frameDelay sin fila turquesa = 0');

console.log(fails ? `\n${fails} fallos` : '\nTodo OK');
if (fails) process.exit(1);
