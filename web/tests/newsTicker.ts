// The banner above the title (NewsTicker): the text comes in from the right at 75 px/s and repeats 10 px behind itself.
import { tickerPositions } from '../src/core/newsTicker.ts';
import { ok, done } from './helpers.ts';

const same = (a: number[], b: number[]) => JSON.stringify(a) === JSON.stringify(b);
ok(same(tickerPositions(0, 600), []), 'starts just outside the right edge');
ok(same(tickerPositions(2, 600), [300]), 'moves 75 px a second');
ok(same(tickerPositions(10, 600), [-300, 310]), 'the next copy follows 10 px behind');
ok(same(tickerPositions(100, 100), [-10, 100, 210, 320, 430]), 'short texts repeat across the box; gone copies are dropped');
done();
