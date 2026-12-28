// FontChar.calcPos / FlagPole: the score digits are placed by the width of their colored part, not the 12 px cell.
import { readFileSync } from 'node:fs';
import { glyphAdvance, scoreLayout } from '../src/core/scoreFont.ts';
import { decodePng } from '../src/core/png.ts';
import { ok, done } from './helpers.ts';

const W = 0xfffcfcfc;
/** 6x2 glyph: white in columns 1..3, black outline around. */
const img = { width: 6, height: 2, data: new Uint8Array(6 * 2 * 4) };
for (let x = 0; x < 6; x++) img.data.set(x >= 1 && x <= 3 ? [252, 252, 252, 255] : [0, 0, 0, 255], x * 4);
ok(glyphAdvance(img, 0, 0, 6, 2, [W]) === 8, 'advance = (left + width of the main color) x 2');
ok(glyphAdvance(img, 0, 0, 6, 2, [0xff123456]) === 10, 'a glyph without the color advances 10');
ok(glyphAdvance(img, 0, 0, 6, 2, [W, 0xff000000]) === 12, 'two colors: both widen the glyph (SMB3 SNES, Blaster Master)');
{ const l = scoreLayout([8, 10, 8]);
  ok(l.xs.join() === '0,8,18' && l.width === 30, 'digits follow each other; the box ends with the last 12 px cell'); }

const load = async (n: string) => { const b = readFileSync(`public/assets/images/BmdInfo_${n}.png`); return decodePng(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); };
for (const skin of ['000', '001']) {
  const sheet = await load(`Interface${skin}`);
  const adv = [...Array(10).keys()].map((d) => glyphAdvance(sheet, 177 + d * 7, 47, 6, 10, [skin === '000' ? 0xfffcfcfc : 0xfff8f8f8]));
  ok(adv.every((a) => a >= 4 && a <= 12), `skin ${skin}: digits overlap their cells (${adv.join(' ')})`);
}
done();
