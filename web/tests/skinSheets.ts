/** Sheets each skin loads (BmdInfo.as) and depth of the foreground layers. */
import { existsSync } from 'node:fs';
import { ok, done } from './helpers.ts';
import { skinFiles } from '../src/graphics/skinSheets.ts';
import { FG_DEPTH } from '../src/graphics/backgrounds.ts';

const enemyOf = (n: number): string => skinFiles(n).find(([k]) => k === `src:enemy${n}`)![1];
ok(enemyOf(1) === 'assets/images/BmdInfo_Enemy001.png', 'every skin draws its own enemy sheet');
ok(enemyOf(11) === 'assets/images/BmdInfo_Enemy000.png', 'Lost Levels shares the SMB enemy bitmap (SymbolClass alias)');
if (existsSync('public/assets/images')) {
  // 16 selectable skins: Mario has no sheet for skin 16 (All Night Nippon is a map skin only).
  const missing = Array.from({ length: 16 }, (_, n) => skinFiles(n)).flat().filter(([, f]) => !existsSync(`public/${f}`));
  ok(missing.length === 0, `every skin file exists (${missing.map(([, f]) => f).join(' ')})`);
}
ok(FG_DEPTH > 12 && FG_DEPTH < 20, 'foreground layers (water haze) cover enemies, Mario and effects, but not the HUD');
done();
