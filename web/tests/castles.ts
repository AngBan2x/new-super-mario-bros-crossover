import { castleHidden } from '../src/graphics/castles.ts';
import { ok, done } from './helpers.ts';
for (const s of [5, 6, 9, 10, 12, 13, 15]) ok(castleHidden('castleSmall', 6, s), `skin ${s}: top castle hidden`);
ok(!castleHidden('castleSmall', 12, 5), 'ground castle always drawn');
ok(!castleHidden('castleSmall', 6, 0) && !castleHidden('castleSmall', 6, 1), 'skins 0/1 keep the top castle');
ok(!castleHidden('castleBig', 6, 5), 'castleBig is never hidden');
done();
