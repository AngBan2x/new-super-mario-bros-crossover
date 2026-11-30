import { existsSync, readFileSync } from 'node:fs';
import { parseLevel, levelIds } from '../src/core/levelParser.ts';
import { groundLabel } from '../src/graphics/groundLabels.ts';
import { themeShift, themeForAreaType } from '../src/graphics/themes.ts';

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

// groundLabel: casos del AS3
const all = { above: true, below: true, left: true, right: true, aboveLeft: true, aboveRight: true, belowLeft: true, belowRight: true };
ok(groundLabel('groundNormal', all) === 'groundNormalMidMid', 'rodeado -> MidMid');
ok(groundLabel('groundNormal', { ...all, above: false, aboveLeft: false, aboveRight: false }) === 'groundNormalTopMid', 'sin nada arriba -> TopMid');
ok(groundLabel('groundNormal', { above: false, below: false, left: false, right: false, aboveLeft: false, aboveRight: false, belowLeft: false, belowRight: false }) === 'groundNormalSinSin', 'aislado -> SinSin');
ok(groundLabel('groundNormal', { ...all, belowRight: false, aboveLeft: true }).startsWith('groundNormalMidMidCor'), 'esquina -> *Cor*');
ok(groundLabel('groundNormal', { ...all, above: false, aboveLeft: false, aboveRight: false, left: false }) === 'groundNormalTopLft', 'borde izquierdo -> TopLft');

// Temas
ok(themeShift(1).dx === 0 && themeShift(1).dy === 0, 'tema 1 sin desplazamiento');
ok(themeShift(2).dx === 442 && themeShift(5).dy === 476 && themeShift(16).dx === 1326, 'desplazamientos de tema (px a 2x)');
ok(themeForAreaType('underGround') === 3 && themeForAreaType('normal') === 1 && themeForAreaType('water') === 4, 'tema por tipo de area');

// Dificultad: no hay objetos duplicados por variante en 1-1 (normal)
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const dup = (d: 'easy' | 'normal' | 'hard') => {
  const l = parseLevel(xml, '1-1', { difficulty: d }); const a = l.areas.get(l.mainArea)!; let n = 0;
  for (const r of a.cells) for (const c of r) { const names = c.map((o) => o.name); if (new Set(names).size !== names.length) n++; }
  return n;
};
ok(dup('normal') === 0 && dup('easy') === 0 && dup('hard') === 0, '1-1: sin objetos duplicados en ninguna dificultad');

// Atlas (requiere assets extraidos; se omite si faltan)
const atlasPath = 'public/assets/atlas.json';
if (!existsSync(atlasPath)) console.log('SKIP atlas (ejecuta tools/extract_atlas.py)');
else {
  const atlas = JSON.parse(readFileSync(atlasPath, 'utf8')).clips as Record<string, { frames: { label: string | null; layers: unknown[] }[] }>;
  const has = (clip: string, label: string) => atlas[clip]?.frames.some((f) => f.label === label && f.layers.length > 0) ?? false;
  const mario = atlas['MarioMc']!.frames;
  ok(has('MarioMc', 'stand_1') && has('MarioMc', 'stand_2') && has('MarioMc', 'die_1'), 'MarioMc: stand_1, stand_2, die_1');
  ok(mario.some((f) => f.label === 'growStart') && mario.some((f) => f.label === 'growEnd') && mario.some((f) => f.label === 'takeDamageEnd'), 'MarioMc: secuencias de crecer y dano');

  // Cada objeto con grafico de TODOS los niveles de Smb.xml debe resolver a una etiqueta del atlas
  const sceneryNames = new Set(atlas['SceneryMc']!.frames.map((f) => f.label).filter(Boolean) as string[]);
  const simple = new Set(atlas['SimpleGroundMc']!.frames.map((f) => f.label).filter(Boolean) as string[]);
  const problems = new Set<string>();
  let checked = 0;
  for (const id of levelIds(xml)) {
    const lv = parseLevel(xml, id);
    for (const a of lv.areas.values()) {
      a.cells.forEach((row, r) => row.forEach((cell, c) => cell.forEach((o) => {
        const n = o.name;
        if (n === 'groundNormal') {
          const at = (rr: number, cc: number) => cc < 0 || cc >= a.cols || rr >= a.rows ? true : rr < 0 ? false : a.cells[rr]![cc]!.some((x) => x.name === n || x.name.startsWith('box'));
          const lab = groundLabel(n, { above: at(r - 1, c), below: at(r + 1, c), left: at(r, c - 1), right: at(r, c + 1), aboveLeft: at(r - 1, c - 1), aboveRight: at(r - 1, c + 1), belowLeft: at(r + 1, c - 1), belowRight: at(r + 1, c + 1) });
          checked++; if (!has('GroundThemeMc', lab)) problems.add(`label ${lab}`);
        } else if (n === 'groundBillBlasterTop') { /* cañon: objeto con logica propia (fases 3/4) */ }
        else if (n.startsWith('groundPipe') || n.startsWith('groundBillBlaster') || n === 'groundUnbreakableBrick') {
          checked++; if (!simple.has(n)) problems.add(`simple ${n}`);
        }
      })));
    }
  }
  ok(problems.size === 0, `suelo/tuberias de todos los niveles resuelven a un frame (${checked} comprobados${problems.size ? '; faltan: ' + [...problems].slice(0, 6).join(', ') : ''})`);
  void sceneryNames;
}
console.log(fails ? `\n${fails} fallos` : '\nTodo OK'); process.exit(fails ? 1 : 0);
