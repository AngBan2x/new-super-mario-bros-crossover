/** GridMenuBox.modifySelection / setSelection: the grid of skin previews. */
import { ok, done } from './helpers.ts';
import { GridState } from '../src/core/gridMenu.ts';

// 17 items, 5 per row, 3 rows visible: rows 0-2 hold 5, row 3 holds 2
const g = new GridState(17, 5, 3, 0);
const at = (dc: number, dr: number) => { g.move(dc, dr); return g.index; };
ok(at(1, 0) === 1 && at(-1, 0) === 0, 'sideways');
ok(at(-1, 0) === 4 && at(1, 0) === 0, 'wraps inside the row');
ok(at(0, 1) === 5 && at(0, -1) === 0, 'up and down');
g.index = 14; ok(at(0, 1) === 16, 'down into a short last row goes to its last item');
ok(at(1, 0) === 15, 'and wraps inside it');
g.index = 16; ok(at(0, 1) === 1, 'down from the last row returns to the first, same column');
g.index = 4; ok(at(0, -1) === 16, 'up from a column the last row lacks: the last item');
g.index = 0; ok(at(0, -1) === 15, 'up from a column the last row has');
g.index = 0; g.top = 0; g.move(0, 1); g.move(0, 1); ok(g.top === 0, 'three rows fit');
g.move(0, 1); ok(g.top === 1, 'scrolls down to show the selection');
g.move(0, -1); g.move(0, -1); ok(g.top === 1, 'still visible: no scroll');
g.move(0, -1); ok(g.top === 0, 'scrolls up');
ok(new GridState(17, 5, 3, 16).top === 1, 'opens showing the current skin');
done();
