// L17: all 16 Mario skins x every power-up flash step vs an independent literal model of the original (needs the local assets; skipped without them).
import { existsSync, readFileSync } from 'node:fs';
import { decodePng } from '../src/core/png.ts';
import { PaletteSheet } from '../src/core/paletteSheet.ts';
import { marioFlashRows, recolorMario, recolorMarioFlash, MARIO_PAL_COL } from '../src/graphics/recolor.ts';
import { ok, done } from './helpers.ts';
const PAL = 'public/assets/images/BmdInfo_mario_palette.png';
if (!existsSync(PAL)) { console.log('SKIP skinsFlash (no assets)'); process.exit(0); }
const pr = await decodePng(readFileSync(PAL));
const mp = new PaletteSheet((x, y) => { if (x < 0 || y < 0 || x >= pr.width || y >= pr.height) return 0; const i = (y * pr.width + x) * 4, a = pr.data[i + 3]!; return a === 0 ? 0 : ((a << 24) | (pr.data[i]! << 16) | (pr.data[i + 1]! << 8) | pr.data[i + 2]!) >>> 0; }, pr.width, pr.height, 1);
const argb = (d: Uint8ClampedArray | Uint8Array, i: number) => d[i + 3] === 0 ? 0 : (((d[i + 3]! << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0);
// Literal model of GraphicsManager.recolorSingleBitmap over the whole bitmap (threshold from a clone, last write wins).
function modelPass(px: number[], inRow: number[], outRow: number[], n: number): number[] {
  const out = px.slice();
  for (let i = 1; i < n; i++) { const a = (inRow[i] ?? 0) >>> 0, b = (outRow[i] ?? 0) >>> 0; for (let k = 0; k < px.length; k++) if (px[k] === a) out[k] = b; }
  return out;
}
let bad = 0, steps = 0, featherChanged = 0;
for (let skin = 0; skin < 16; skin++) {
  const raw = await decodePng(readFileSync(`public/assets/images/BmdInfo_Mario${String(skin).padStart(3, '0')}.png`));
  const base = mp.box(1, skin, 0, 0)!, normal = mp.box(1, skin, MARIO_PAL_COL.normal, 0)!;
  const rows = marioFlashRows(mp, skin);
  const src: number[] = []; for (let i = 0; i < raw.width * raw.height; i++) src.push(argb(raw.data, i * 4));
  const n = Math.max(base.length, normal.length);
  rows.forEach((flash, step) => {
    steps++;
    const img = { width: raw.width, height: raw.height, data: new Uint8ClampedArray(raw.data) };
    recolorMarioFlash(img, mp, skin, step);
    let expect: number[];
    if ((flash[1] ?? 0) >>> 0 === 0xFFFF00FF) { const ref = { width: raw.width, height: raw.height, data: new Uint8ClampedArray(raw.data) }; recolorMario(ref, mp, skin, MARIO_PAL_COL.normal); expect = []; for (let i = 0; i < raw.width * raw.height; i++) expect.push(argb(ref.data, i * 4)); }
    else expect = modelPass(modelPass(src, base, normal, n), normal, flash, n);
    for (let i = 0; i < expect.length; i++) if (argb(img.data, i * 4) !== expect[i]) { bad++; console.log(`  skin ${skin} step ${step}: pixel ${i} ${argb(img.data, i * 4).toString(16)} != ${expect[i]!.toString(16)}`); break; }
    // the SML2 feather (sheet 1x (176,257) 34x24) must change with the rest of Mario on a real flash step
    if (skin === 2 || skin === 14) { let changed = false; for (let y = 257; y < 281 && !changed; y++) for (let x = 176; x < 210; x++) { const fi = (y * raw.width + x) * 4; if (raw.data[fi + 3] && argb(img.data, fi) !== argb(raw.data, fi)) { changed = true; break; } } if (changed) featherChanged++; }
  });
}
ok(bad === 0, `${steps} flash steps over 16 skins match the original's two-pass whole-bitmap recolour`);
ok(featherChanged > 0, `SML2 feather alternates palette with Mario (${featherChanged} steps changed it)`);
done();
