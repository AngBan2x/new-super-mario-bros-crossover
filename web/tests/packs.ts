// Phase 9 smoke test: every level of every collection parses and runs two seconds without errors.
// (Level ids that fail are listed with their error.)
import { readFileSync } from 'node:fs';
import { parseLevel, levelIds } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
for (const f of ['Smb', 'LostLevels', 'Special']) {
  const xml = readFileSync(`../assets/documents/levelData${f}.xml`, 'utf8');
  const bad: string[] = [];
  for (const id of levelIds(xml)) {
    try { const lv = parseLevel(xml, id); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: id, areas: lv.areas, mainArea: lv.mainArea }); for (let i = 0; i < 120; i++) g.step(1 / 60, { left: false, right: false, run: false, jump: false }); }
    catch (e) { bad.push(`${id}: ${(e as Error).message.slice(0, 80)}`); }
  }
  console.log(f, levelIds(xml).length, 'levels'); if (bad.length) { console.log('FAIL', f, bad); process.exitCode = 1; } else console.log('OK  ', f, 'all levels load and run');
}
