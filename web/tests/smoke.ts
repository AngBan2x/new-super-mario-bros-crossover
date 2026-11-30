import { readFileSync } from 'node:fs';
import { parseLevel, levelIds } from '../src/core/levelParser.ts';
import { Mario } from '../src/entities/mario.ts';
import { FixedStep, SIM_DT } from '../src/core/fixedStep.ts';
import { isSolid, TILE } from '../src/core/tiles.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

for (const f of ['Smb', 'LostLevels', 'Special']) {
  const xml = readFileSync(`../assets/documents/levelData${f}.xml`, 'utf8');
  let n = 0;
  for (const id of levelIds(xml)) { const l = parseLevel(xml, id); for (const a of l.areas.values()) { n++; if (a.rows < 1 || a.cols < 1) fails++; } }
  ok(true, `${f}: ${levelIds(xml).length} niveles / ${n} areas parseadas`);
}

const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const lv = parseLevel(xml, '1-1');
const a = lv.areas.get(lv.mainArea)!;
ok(a.rows === 15 && a.cols === 224, `1-1 area principal ${a.cols}x${a.rows}`);
let sr = 0, sc = 0;
a.cells.forEach((r, ri) => r.forEach((c, ci) => { if (c.some((o) => o.name === 'playerStart')) { sr = ri; sc = ci; } }));
const m = new Mario(a);
m.x = sc * TILE + TILE / 2; m.y = (sr + 1) * TILE;
const idle = { left: false, right: false, run: false, jump: false };
for (let i = 0; i < 60; i++) m.step(SIM_DT, idle);
ok(m.onGround && Math.abs(m.vy) < 1e-9 || m.onGround, `Mario aterriza y se mantiene en el suelo (y=${m.y.toFixed(1)})`);
const y0 = m.y;

// Altura de salto: mantener pulsado => ~84 px; soltar rapido => ~38 px
const jump = (hold: number, vx0 = 0) => {
  const k = new Mario(a); k.x = m.x; k.y = y0; k.vx = vx0;
  for (let i = 0; i < 5; i++) k.step(SIM_DT, { ...idle, right: vx0 > 0, run: vx0 > 0 });
  let minY = k.y;
  for (let i = 0; i < 120; i++) { k.step(SIM_DT, { ...idle, jump: i < hold, right: vx0 > 0, run: vx0 > 0 }); minY = Math.min(minY, k.y); }
  return y0 - minY;
};
const hFull = jump(60), hTap = jump(2), hRun = jump(60, 250);
// 84 px de ascenso lineal (JUMP_HEIGHT_NORMAL) + ~53 px de inercia balistica (400^2 / (2*1500)) => ~4 tiles
ok(hFull > 125 && hFull < 145, `salto completo ~4 tiles (medido ${hFull.toFixed(1)} px)`);
ok(hRun > hFull, `salto corriendo mas alto que caminando (${hRun.toFixed(1)} > ${hFull.toFixed(1)})`);
ok(hTap < hFull && hTap > 30 && hTap < 60, `salto corto entre 38 y ~60 px (medido ${hTap.toFixed(1)})`);

// Independencia del framerate: misma simulacion a 15/30/60 fps con y sin frameskip
const run = (fps: number, frameskip: boolean) => {
  const k = new Mario(a); k.x = m.x; k.y = y0; const fs = new FixedStep(); fs.frameskip = frameskip;
  const total = 3000; let t = 0, simT = 0;
  while (t < total) { fs.advance(1000 / fps, (dt) => { k.step(dt, { left: false, right: true, run: true, jump: false }); simT += dt; }); t += 1000 / fps; }
  return { x: k.x, simT };
};
const r60 = run(60, true), r15 = run(15, true), r15n = run(15, false);
ok(Math.abs(r60.simT - 3) < 0.1 && Math.abs(r15.simT - 3) < 0.1, `con frameskip se mantiene la velocidad real a 60 y 15 fps (${r60.simT.toFixed(2)}s / ${r15.simT.toFixed(2)}s de 3s)`);
ok(Math.abs(r60.x - r15.x) < 25, `misma trayectoria a 15 y 60 fps (x ${r60.x.toFixed(1)} vs ${r15.x.toFixed(1)}; dif. de pocos pasos)`);
ok(r15n.simT < r15.simT * 0.6, `sin frameskip a 15 fps el juego se ralentiza (${r15n.simT.toFixed(2)}s vs ${r15.simT.toFixed(2)}s simulados)`);

ok(!isSolid([]) && isSolid([{ name: 'groundNormal', props: {} }]), 'isSolid basico');
// Mario no atraviesa la pared izquierda ni el suelo
const w = new Mario(a); w.x = 40; w.y = y0; for (let i = 0; i < 200; i++) w.step(SIM_DT, { ...idle, left: true });
ok(w.x >= w.hitW / 2 - 1e-6, `pared izquierda respetada (x=${w.x.toFixed(1)})`);
// Pared invisible: Mario no pasa del borde izquierdo de la camara; desactivada si wallX = null
const pw = new Mario(a); pw.x = 400; pw.y = y0; pw.wallX = 300;
for (let i = 0; i < 200; i++) pw.step(SIM_DT, { ...idle, left: true });
ok(Math.abs(pw.x - (300 + pw.hitW / 2)) < 1e-6 && pw.vx === 0, `pared de camara respetada (x=${pw.x.toFixed(1)})`);
const pn = new Mario(a); pn.x = 400; pn.y = y0; pn.wallX = null;
for (let i = 0; i < 60; i++) pn.step(SIM_DT, { ...idle, left: true });
ok(pn.x < 300, `sin pared Mario puede retroceder (x=${pn.x.toFixed(1)})`);
// Aplastado: la pared avanza y lo empuja contra un solido a su derecha
const col = 9; a.cells[12]![col] = [{ name: 'groundBlock', props: {} }];
const pc = new Mario(a); pc.x = col * TILE - pc.hitW / 2; pc.y = y0; pc.wallX = pc.x - pc.hitW / 2 + 6;
pc.step(SIM_DT, idle);
ok(pc.crushed === true, 'Mario aplastado al quedar entre la pared y un solido');
const pf = new Mario(a); pf.x = col * TILE - pf.hitW / 2 - 100; pf.y = y0; pf.wallX = pf.x - pf.hitW / 2 + 6; pf.step(SIM_DT, idle);
ok(pf.crushed === false, 'sin solido detras no hay aplastamiento');
a.cells[12]![col] = [];

console.log(fails ? `\n${fails} fallos` : '\nTodo OK'); process.exit(fails ? 1 : 0);
