/** CoinSymbol.setUpStatics: the empty frames at the end of a skin's coin are skipped. */
import { ok, done } from './helpers.ts';
import { trimmedFrames, cycleFrame } from '../src/core/animTiming.ts';

const empty = (...n: number[]) => (i: number) => n.includes(i);
ok(trimmedFrames(4, empty()) === 4, 'all four drawn');
ok(trimmedFrames(4, empty(3)) === 3, 'SNES: the fourth is blank');
ok(trimmedFrames(4, empty(1, 2, 3)) === 1, 'Super Mario Land 2: one frame');
ok(trimmedFrames(4, empty(0, 1, 2, 3)) === 1, 'invisible skin');
ok(trimmedFrames(4, empty(1)) === 4, 'only trailing blanks go');
ok([0, 1, 2, 3, 4, 5, 6, 7].every((t) => cycleFrame(t, 1, 3) === 0), 'a one-frame coin never changes');
done();
