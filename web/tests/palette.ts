import { PaletteSheet, COLOR, replacementsFor } from '../src/core/paletteSheet.ts';
import { recolorSheet } from '../src/graphics/recolor.ts';
import { themeFor, themeGroupsOfSkin, NUM_SKINS } from '../src/core/themes.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

// Tablas de tema (extraidas del AS3)
ok(NUM_SKINS === 17, '17 skins con tabla de temas');
ok(themeFor(0, '1-1a', 'normal')?.name === 'TG_OVERWORLD', 'SMB 1-1a -> TG_OVERWORLD');
const u = themeFor(0, '1-2a', 'underGround'); ok(u?.name === 'TG_UNDERGROUND' && u.theme === 1 && u.set === 6, 'subterraneo = tema 1, set 6');
const n3 = themeFor(0, '3-1a', 'normal'); ok(n3?.name === 'TG_OVERWORLD_SNOW_NIGHT' && n3.set === 4, 'mundo 3 normal = nieve de noche (por mundo+tipo)');
ok(themeFor(0, '6-2e', 'water', 'Special')?.name === 'TG_WATER_NIGHT', 'pack Special: clave de nivel concreto');
ok(themeGroupsOfSkin(3).length > 20, 'el skin 3 define varios grupos de tema');

// Hoja de paletas sintetica: 1 columna (68 px), 1 set (100 px) + otro set; item 1 con un color a reemplazar
const W = 68, H = 200;
const px = new Map<string, number>();
const set = (x: number, y: number, c: number) => px.set(`${x},${y}`, c);
// tipo mapa (themeType 0) -> x = 1 + 0*21 + 1 = 2; item 1 -> y = 1 (set 0) y 101 (set 1)
const X = 2;
[COLOR.STANDARD, 0xff112233, 0xff445566].forEach((c, i) => set(X + i, 1, c)); // entrada
[COLOR.NEW_ROW, 0xffaa0000, 0xff00bb00].forEach((c, i) => set(X + i, 101, c)); // salida (set 1)
const sheet = new PaletteSheet((x, y) => px.get(`${x},${y}`) ?? 0, W, H);
ok(sheet.numCols === 1 && sheet.numRows === 2, 'dimensiones de la hoja de paletas');
const rows = sheet.inOut(1, 1, 0).rows;
const pairs = replacementsFor(rows);
ok(pairs?.length === 2 && pairs[0]!.from === 0xff112233 && pairs[0]!.to === 0xffaa0000, 'par entrada/salida del item 1');
ok(replacementsFor([[COLOR.STANDARD, 1], [COLOR.STANDARD, 2]]) === null, 'una fila de salida sin indicador nuevo no recolorea');

// Recoloreado: GroundNormal (item 1) tiene rect [1,24,67,67]; un pixel dentro cambia y uno fuera no
const img = { width: 100, height: 100, data: new Uint8ClampedArray(100 * 100 * 4) };
const put = (x: number, y: number, r: number, g: number, b: number) => { const i = (y * 100 + x) * 4; img.data.set([r, g, b, 255], i); };
put(5, 30, 0x11, 0x22, 0x33); put(5, 5, 0x11, 0x22, 0x33);
const n = recolorSheet(img, sheet, 'theme', 1, 0);
const at = (x: number, y: number) => Array.from(img.data.slice((y * 100 + x) * 4, (y * 100 + x) * 4 + 4));
ok(n === 1, 'solo se recolorea el item con paleta');
ok(at(5, 30).join() === '170,0,0,255', 'pixel dentro del rect recoloreado');
ok(at(5, 5).join() === '17,34,51,255', 'pixel fuera del rect intacto');

// Mario power-up flash: every step of the cycle must recolor (the first flash row starts with a FLASH marker, not NEW_ROW)
{
  const { existsSync, readFileSync } = await import('node:fs');
  const { decodePng } = await import('../src/core/png.ts');
  const { recolorMarioFlash, marioFlashRows } = await import('../src/graphics/recolor.ts');
  const f = 'public/assets/images/BmdInfo_mario_palette.png';
  if (existsSync(f)) {
    const pr = await decodePng(readFileSync(f));
    const mp = new PaletteSheet((x, y) => {
      if (x < 0 || y < 0 || x >= pr.width || y >= pr.height) return 0;
      const i = (y * pr.width + x) * 4, a = pr.data[i + 3]!;
      return a === 0 ? 0 : ((a << 24) | (pr.data[i]! << 16) | (pr.data[i + 1]! << 8) | pr.data[i + 2]!) >>> 0;
    }, pr.width, pr.height, 1);
    const n = marioFlashRows(mp, 0).length;
    let all = n >= 3;
    for (let s = 0; s < n; s++) all = all && recolorMarioFlash({ width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) }, mp, 0, s);
    ok(all, `all ${n} power-up flash steps recolor`);
    // Recolouring is simultaneous (threshold against the ORIGINAL clone): in SNES skin 1 flash row 2 maps 181818 -> f8f8f8 and f8f8f8 -> 282828;
    // a sequential pass would turn the outline pixels into 282828 as well.
    const W2 = 500, px = new Uint8ClampedArray(W2 * 300 * 4); // two pixels inside the Mario rect: outline 181818, white f8f8f8
    const o = (5 * W2 + 40) * 4;
    px.set([0x18, 0x18, 0x18, 255, 0xf8, 0xf8, 0xf8, 255], o);
    recolorMarioFlash({ width: W2, height: 300, data: px }, mp, 1, 1);
    ok(px[o] === 0xf8 && px[o + 4] === 0x28, `flash recolor is simultaneous, no cascade (outline ${px[o]!.toString(16)}, white ${px[o + 4]!.toString(16)})`);
  }
}

console.log(fails ? `\n${fails} fallos` : '\nTodo OK');
process.exit(fails ? 1 : 0);
