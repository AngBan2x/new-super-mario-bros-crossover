/** Sheets each skin loads (BmdInfo.as) and depth of the foreground layers. */
import { existsSync } from 'node:fs';
import { ok, done } from './helpers.ts';
import { skinFiles } from '../src/graphics/skinSheets.ts';
import { FG_DEPTH } from '../src/graphics/backgrounds.ts';

const all = (n: number) => skinFiles({ map: n, char: n, enemy: n, iface: n });
const enemyOf = (n: number): string => all(n).find(([k]) => k === `src:enemy${n}`)![1];
const keys = (m: number, c: number, e: number, i: number) => skinFiles({ map: m, char: c, enemy: e, iface: i }).map(([k]) => k).sort().join();
ok(keys(1, 7, 2, 3) === 'src:enemy2,src:iface3,src:map1,src:mario7,src:pal1,src:pal2,src:pal3,src:theme1', 'map, character, enemy and interface skins are chosen apart');
ok(keys(16, 0, 16, 16).includes('src:mario0') && !keys(16, 0, 16, 16).includes('src:mario16'), 'a map skin does not ask for a Mario sheet');
ok(enemyOf(1) === 'assets/images/BmdInfo_Enemy001.png', 'every skin draws its own enemy sheet');
ok(enemyOf(11) === 'assets/images/BmdInfo_Enemy000.png', 'Lost Levels shares the SMB enemy bitmap (SymbolClass alias)');
if (existsSync('public/assets/images')) {
  // 16 selectable skins: Mario has no sheet for skin 16 (All Night Nippon is a map skin only).
  const missing = Array.from({ length: 16 }, (_, n) => all(n)).flat().filter(([, f]) => !existsSync(`public/${f}`));
  ok(missing.length === 0, `every skin file exists (${missing.map(([, f]) => f).join(' ')})`);
}
ok(FG_DEPTH > 12 && FG_DEPTH < 20, 'foreground layers (water haze) cover enemies, Mario and effects, but not the HUD');
done();
