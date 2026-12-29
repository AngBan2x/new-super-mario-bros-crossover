// The original's bitmap fonts (graphics/fontChars, text/TextFieldContainer) plus the Spanish marks composed on top of them.
import { glyphCell, decompose, buildGlyph, layoutText, textWidth, PAD } from '../src/core/bitmapFont.ts';
import { setLanguage, t } from '../src/i18n/index.ts';
import { ok, done } from './helpers.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Cells of the interface sheet (1x), matching the atlas FontCharHudMc / FontCharMenuMc frames.
ok(same(glyphCell('hud', '0'), { x: 127, y: 7, w: 9, h: 9 }), 'HUD "0" cell');
ok(same(glyphCell('hud', 'A'), { x: 227, y: 7, w: 9, h: 9 }) && same(glyphCell('hud', 'a'), glyphCell('hud', 'A')), 'HUD letters; lowercase is uppercase');
ok(same(glyphCell('hud', '*'), { x: 137, y: 37, w: 9, h: 9 }), 'HUD "*" (the coin "x")');
ok(same(glyphCell('menu', ' '), { x: 1, y: 7, w: 8, h: 8 }) && same(glyphCell('menu', 'A'), { x: 46, y: 25, w: 8, h: 8 }), 'menu cells follow ASCII');
ok(glyphCell('hud', ',') === null, 'the HUD font has no comma');

ok(same(decompose('Á'), { base: 'A', mark: 'acute' }) && same(decompose('ñ'), { base: 'n', mark: 'tilde' }) && same(decompose('¿'), { base: '?', flip: true }) && same(decompose('A'), { base: 'A' }), 'decompose');

// A synthetic sheet: every HUD cell of "A" and "?" gets a few pixels of the main color.
const W = 452, H = 133, data = new Uint8ClampedArray(W * H * 4);
const put = (x: number, y: number, c: number) => { const i = (y * W + x) * 4; data[i] = (c >> 16) & 255; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255; };
const a = glyphCell('hud', 'A')!; put(a.x + 1, a.y + 7, 0xfcfcfc); put(a.x + 5, a.y + 1, 0xfcfcfc);
const q = glyphCell('hud', '?')!; put(q.x + 2, q.y + 1, 0xfcfcfc); put(q.x + 3, q.y + 8, 0xfcfcfc);
const sheet = { width: W, height: H, data };
const colors = { main: 0xfffcfcfc, pairs: [] };
const at = (g: { w: number; data: Uint8ClampedArray }, x: number, y: number) => g.data[((y + PAD) * g.w + x) * 4 + 3]! > 0;

const gA = buildGlyph(sheet, 'hud', 'A', colors);
ok(gA.w === 9 && gA.h === 9 + PAD && at(gA, 1, 7) && at(gA, 5, 1), 'glyph copied below the accent padding');
ok(gA.advance === 12, `advance = after the last main-color column, at 2x (${gA.advance})`);
const gAa = buildGlyph(sheet, 'hud', 'Á', colors);
ok(at(gAa, 3, -1) && at(gAa, 4, -2) && at(gAa, 1, 7) && gAa.advance === 12, 'accent above the letter, same advance');
const gq = buildGlyph(sheet, 'hud', '¿', colors);
ok(at(gq, 1, 1) && at(gq, 2, 8) && !at(gq, 3, 1) && !at(gq, 2, 1), 'inverted question mark: the glyph turned 180 degrees, starting at column 1 as the letters do');
// The tilde is centered over the letter.
const n = glyphCell('hud', 'N')!; put(n.x + 1, n.y + 1, 0xfcfcfc); put(n.x + 7, n.y + 7, 0xfcfcfc);
const gN = buildGlyph(sheet, 'hud', 'Ñ', colors);
const row = (y: number) => [...Array(9).keys()].filter((x) => at(gN, x, y)).join();
ok(row(-2) === '2,3,7' && row(-1) === '1,4,5,6', `tilde spans the letter (${row(-2)} / ${row(-1)})`);
ok(buildGlyph(sheet, 'hud', ' ', colors).advance === 10, 'an empty glyph advances 10');
ok(buildGlyph(sheet, 'hud', '*', colors).advance === 12, '" * - get 2 px more');

// The menu font as the game colors it: white letters with a black shadow, and FontChar measures the BLACK (row[1]).
const sh = new Uint8ClampedArray(W * H * 4), m = glyphCell('menu', '?')!;
const put2 = (x: number, y: number, c: number) => { const i = ((m.y + y) * W + m.x + x) * 4; sh[i] = sh[i + 1] = sh[i + 2] = c; sh[i + 3] = 255; };
put2(2, 1, 252); put2(3, 2, 0); put2(3, 6, 252); put2(4, 7, 0);
const mq = buildGlyph({ width: W, height: H, data: sh }, 'menu', '¿', { main: 0xff000000, second: 0xfffcfcfc, pairs: [] });
const px = (x: number, y: number) => { const i = ((y + PAD) * mq.w + x) * 4; return mq.data[i + 3] ? mq.data[i] : -1; };
ok(px(1, 1) === 252 && px(2, 6) === 252 && px(2, 2) === 0 && px(3, 7) === 0, 'flip turns the letter, not its shadow, whatever color is measured');
ok(mq.advance === 10, 'the advance still follows the measured color');

// Outlined fonts (SMB SNES, SMB3, SMW): the marks take the letter's color, not the outline's, and get an outline of their own.
{
  const out = new Uint8ClampedArray(W * H * 4), c = glyphCell('menu', 'N')!;
  const dot = (x: number, y: number, v: number) => { const i = ((c.y + y) * W + c.x + x) * 4; out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255; };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) dot(x, y, x === 0 || x === 7 || y === 0 || y === 7 ? 16 : 252); // body 1..6
  const g = buildGlyph({ width: W, height: H, data: out }, 'menu', 'Ñ', { main: 0xff101010, second: 0xfffcfcfc, pairs: [] });
  const v = (x: number, y: number) => { const i = ((y + PAD) * g.w + x) * 4; return g.data[i + 3] ? g.data[i] : -1; };
  const body = (y: number) => [...Array(g.w).keys()].filter((x) => v(x, y) === 252);
  ok(body(-2).length > 0 && body(-1).length > 0, 'outlined font: the tilde is drawn with the body color');
  const xs = [...body(-2), ...body(-1)];
  ok(Math.min(...xs) === 1 && Math.max(...xs) === 6, `and centered over the body (${Math.min(...xs)}..${Math.max(...xs)})`);
  ok(v(2, -3) === 16 && v(0, -1) === 16, 'with its own outline, above and beside');
}
// SML2 menu: black letters with a light accent. The letter is the dark color.
{
  const two = new Uint8ClampedArray(W * H * 4), c = glyphCell('menu', 'N')!;
  const dot = (x: number, y: number, r: number, gr: number, b: number) => { const i = ((c.y + y) * W + c.x + x) * 4; two[i] = r; two[i + 1] = gr; two[i + 2] = b; two[i + 3] = 255; };
  for (let y = 1; y < 8; y++) for (let x = 1; x < 7; x++) if (y < 7) dot(x, y, 0, 0, 0); else dot(x, y, 104, 192, 248);
  const g = buildGlyph({ width: W, height: H, data: two }, 'menu', 'Ñ', { main: 0xff000000, second: 0xff68c0f8, pairs: [], darkInk: true });
  const rgb = (x: number, y: number) => { const i = ((y + PAD) * g.w + x) * 4; return g.data[i + 3] ? `${g.data[i]},${g.data[i + 2]}` : ''; };
  const colors = new Set([...Array(g.w).keys()].flatMap((x) => [rgb(x, -1), rgb(x, -2)]).filter(Boolean));
  ok(colors.size === 1 && colors.has('0,0'), `dark-inked font: black marks (${[...colors].join(' ')})`);
  // Its "!" is a solid bar whose stripes mark the dot: ¡ must carry them to the top.
  const bang = glyphCell('menu', '!')!;
  for (let y = 1; y < 8; y++) { const i = ((bang.y + y) * W + bang.x + 1) * 4; two.set(y === 5 || y === 7 ? [104, 192, 248, 255] : [0, 0, 0, 255], i); }
  const inv = buildGlyph({ width: W, height: H, data: two }, 'menu', '¡', { main: 0xff000000, second: 0xff68c0f8, pairs: [], darkInk: true });
  const blue = [...Array(inv.h).keys()].filter((y) => inv.data[((y * inv.w) + 1) * 4 + 2] === 248).map((y) => y - PAD);
  ok(blue.join() === '1,3', `two-tone ¡ has its stripes on top (${blue})`);
}

const adv = (c: string) => (c === 'i' ? 8 : 16);
const l = layoutText('ab\ni', adv);
ok(same(l.map((g) => [g.ch, g.x, g.y]), [['a', 0, 0], ['b', 16, 0], ['i', 0, 24]]), 'layout: advances and 24 px lines');
ok(textWidth('ab\ni', adv) === 32, 'width of the widest line');
// TextFieldContainer wrapping: a character starting past the block width takes its whole word to the next line.
const w = layoutText('aaa b', adv, 70);
ok(same(w.map((g) => [g.ch, g.x, g.y]), [['a', 0, 0], ['a', 16, 0], ['a', 32, 0], [' ', 48, 0], ['b', 64, 0]]), 'wrap: a word starting inside the width stays');
const w2 = layoutText('aaa bbb', adv, 70);
ok(same(w2.slice(4).map((g) => [g.ch, g.x, g.y]), [['b', 0, 24], ['b', 16, 24], ['b', 32, 24]]), 'wrap: the word that passes it moves whole');
// Messages drawn with the HUD font in both languages: every character must have a glyph (the font has no comma).
const HUD_KEYS = ['hud.world', 'hud.time', 'game.timeUp', 'game.gameOver', 'game.levelClear', 'castle.thanks', 'castle.princess', 'castle.ourPrincess', 'castle.questOver'] as const;
for (const lang of ['en', 'es'] as const) {
  setLanguage(lang);
  const missing = HUD_KEYS.flatMap((k) => [...t(k, { name: 'Mario', princess: 'the Subcon' })].filter((c) => !glyphCell('hud', decompose(c).base)));
  ok(missing.length === 0, `HUD font covers the ${lang} messages (${missing.join('')})`);
}
done();
