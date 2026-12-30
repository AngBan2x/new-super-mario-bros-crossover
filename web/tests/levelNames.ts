// LevelID.ToDisplay, the levels the player can pick, and the timers of the black screens (InformativeBlackScreen).
import { levelLabel, selectableLevels } from '../src/core/names.ts';
import { BlackScreen } from '../src/core/blackScreen.ts';
import { ok, done } from './helpers.ts';

ok(levelLabel('1-1') === '1-1' && levelLabel('9-4') === '9-4', 'worlds up to 9 keep their number');
ok(levelLabel('10-1') === 'A-1' && levelLabel('11-2') === 'B-2' && levelLabel('12-3') === 'C-3' && levelLabel('13-4') === 'D-4', 'worlds 10-13 are A-D');
ok(selectableLevels('Smb', ['8-4', '9-1']).join() === '8-4', 'SMB 9-1 (the character select map) cannot be picked nor reached');
ok(selectableLevels('LostLevels', ['8-4', '9-1']).join() === '8-4,9-1', 'world 9 of the Lost Levels is a real world');

for (const kind of ['preLevel', 'timeUp'] as const) {
  const s = new BlackScreen(kind);
  ok(!s.step(2.4) && s.step(0.11), `${kind} lasts 2.5 s`);
}
done();
