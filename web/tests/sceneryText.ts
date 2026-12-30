// Scenery.as `sceneryText_*`: the warp zone message and the number over each pipe.
import { sceneryText } from '../src/core/sceneryText.ts';
import { setLanguage, t } from '../src/i18n/index.ts';
import { ok, done } from './helpers.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
ok(same(sceneryText('sceneryText_4', true), { text: '4', cx: 24, dy: -16 }), 'pipe number: half a tile up, shifted right over the pipe');
ok(same(sceneryText('sceneryText_?', false), { text: '?', cx: 8, dy: -16 }), 'the "?" of the Special collection');
ok(same(sceneryText('sceneryText_WelcomeToWarpZone', false), { text: t('scenery.warpZone'), cx: 168, dy: 0 }), 'message: centered where the English one ends up');
ok(t('scenery.warpZone') === 'Welcome to Warp Zone!', 'the original sentence');
setLanguage('es');
ok(sceneryText('sceneryText_WelcomeToWarpZone', false)!.text === '¡Bienvenido a la zona warp!', 'translated');
ok(sceneryText('bushGreen', false) === null, 'other scenery has no text');
done();
