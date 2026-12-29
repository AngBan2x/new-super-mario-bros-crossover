// Level.as determineHelperVisibility / getPropertyVisibility: which objects a level spawns for Mario.
import { parseLevel } from '../src/core/levelParser.ts';
import { ok, done } from './helpers.ts';

const cells = ['a', 'b&&charVert=Hide', 'c&&charVert=Show', 'd&&charHorz=Hide', 'e&&charHorz=Show', 'f&&charHorz=Show&&charVert=Show',
  'g&&BadSwimmer=Show', 'h&&BadSwimmer=Hide', 'i&&WideCharacter=Show', 'j&&WideCharacter=Hide'];
const xml = `<LEVEL ID="1-1" TIME="400" MAIN_AREA="a"><AREA ID="a" TYPE="normal">\n<MAP>\n${cells.join(',')}]\n</MAP>\n</AREA></LEVEL>`;
const names = (traits = {}) => parseLevel(xml, '1-1', { traits }).areas.get('a')!.cells[0]!.flatMap((c) => c.map((o) => o.name)).join('');

ok(names() === 'abdgj', `Mario (no helpers, bad swimmer, narrow): ${names()}`);
ok(names({ usesHorzObjs: true, usesVertObjs: true }) === 'acefgj', `a character with both helpers: ${names({ usesHorzObjs: true, usesVertObjs: true })}`);
ok(names({ goodSwimmer: true, wide: true }) === 'abdhi', `good swimmer, wide: ${names({ goodSwimmer: true, wide: true })}`);
done();
