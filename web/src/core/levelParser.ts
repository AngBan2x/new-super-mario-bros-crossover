/** Parser del formato de niveles XML de SMBC (sin dependencias de DOM: corre en navegador y Node). */

export interface LevObject { name: string; props: Record<string, string> }
export type Cell = LevObject[];
export interface Area { id: string; type: string; cols: number; rows: number; cells: Cell[][] }
export interface Level { id: string; time: number; mainArea: string; hwArea: string; lockedCp: boolean; areas: Map<string, Area> }

const EMPTY: Cell = [];

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface ParseOptions { difficulty?: Difficulty }

/** Los niveles traen variantes por dificultad: `HideOnDifficulties=easynormal` oculta el objeto en facil y normal. */
function visible(o: LevObject, d: Difficulty): boolean {
  // Level.as: objects marked poorBowserFighter are only for characters that struggle against Bowser (Simon, Ryu), never Mario.
  if (o.props['poorBowserFighter'] !== undefined) return false;
  const h = o.props['HideOnDifficulties'];
  return !h || !h.includes(d);
}

function parseCell(raw: string, d: Difficulty): Cell {
  const t = raw.trim();
  if (t === '' || t === '0') return EMPTY;
  const objs = t.split('()').map((o) => {
    const [name = '', ...kv] = o.split('&&');
    const props: Record<string, string> = {};
    for (const p of kv) { const i = p.indexOf('='); props[i < 0 ? p : p.slice(0, i)] = i < 0 ? 'true' : p.slice(i + 1); }
    return { name, props };
  }).filter((o) => visible(o, d));
  return objs.length ? objs : EMPTY;
}

function parseMap(map: string, d: Difficulty): { cells: Cell[][]; cols: number } {
  // Las filas terminan en "]"; las filas posteriores a la primera empiezan con una coma sobrante.
  const rows = map.trim().split(']').map((r, i) => (i > 0 && r.startsWith(',') ? r.slice(1) : r));
  const cells = rows.filter((r) => r.length > 0).map((r) => r.split(',').map((c) => parseCell(c, d)));
  const cols = Math.max(...cells.map((r) => r.length));
  for (const r of cells) while (r.length < cols) r.push(EMPTY);
  return { cells, cols };
}

export function parseLevel(xml: string, levelId: string, opts: ParseOptions = {}): Level {
  const difficulty = opts.difficulty ?? 'normal';
  const start = xml.indexOf(`<LEVEL ID="${levelId}"`);
  if (start < 0) throw new Error(`Nivel ${levelId} no encontrado`);
  const end = xml.indexOf('</LEVEL>', start);
  const body = xml.slice(start, end);
  const head = /<LEVEL ([^>]*)>/.exec(body)![1]!;
  const attr = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(head)?.[1] ?? '';
  const areas = new Map<string, Area>();
  const re = /<AREA ID="([^"]*)" TYPE="([^"]*)">\s*<MAP>([\s\S]*?)<\/MAP>/g;
  for (let m; (m = re.exec(body)); ) {
    const { cells, cols } = parseMap(m[3]!, difficulty);
    areas.set(m[1]!, { id: m[1]!, type: m[2]!, cols, rows: cells.length, cells });
  }
  return { id: levelId, time: Number(attr('TIME')), mainArea: attr('MAIN_AREA'), hwArea: attr('HW_AREA') || attr('MAIN_AREA'), lockedCp: attr('LOCKED_CP') === 'True', areas };
}

export function levelIds(xml: string): string[] {
  return [...xml.matchAll(/<LEVEL ID="([^"]*)"/g)].map((m) => m[1]!);
}
