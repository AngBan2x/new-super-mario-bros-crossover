import { type Area, type Cell } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import type { Input } from '../src/entities/mario.ts';

export const idle: Input = { left: false, right: false, run: false, jump: false };
export let fails = 0;
export const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
export const done = () => { console.log(fails ? `\n${fails} FALLOS` : '\nTodo OK'); process.exit(fails ? 1 : 0); };

/** Synthetic area: 12 columns x 8 rows, ground on row 7. `put(col,row,'brick&&ContainedItem=Mushroom')` adds objects. */
export function mkArea(puts: [number, number, string][], id = 'a'): Area {
  const rows = 8, cols = 12;
  const cells: Cell[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [] as Cell));
  for (let c = 0; c < cols; c++) cells[7]![c] = [{ name: 'groundNormal', props: {} }];
  for (const [c, r, spec] of puts) {
    const [name, ...kv] = spec.split('&&'); const props: Record<string, string> = {};
    for (const p of kv) { const [k, v] = p.split('='); props[k!] = v ?? 'true'; }
    cells[r]![c]!.push({ name: name!, props });
  }
  return { id, type: 'test', cols, rows, cells };
}

/** Mario standing on the ground at x (a few idle steps so onGround is real). */
export function stand(g: Game, x: number, big = false): void {
  g.mario.reset(x, 7 * TILE); if (big) g.mario.power = 'big';
  for (let i = 0; i < 3; i++) g.step(SIM_DT, idle);
}
/** Mario under (col, row) with his head just below the block, jumping. */
export function bump(g: Game, x: number, steps = 60): void {
  stand(g, x);
  for (let i = 0; i < steps; i++) g.step(SIM_DT, { ...idle, jump: true });
}
export const run = (g: Game, secs: number) => { for (let i = 0; i < secs / SIM_DT; i++) g.step(SIM_DT, idle); };

