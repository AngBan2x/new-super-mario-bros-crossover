/**
 * Teleporters (Phase 3G.3). AS3 source: pickups/Teleporter.as and Level.setUpTeleporters.
 * Maze / loop levels: a `start` column sends Mario horizontally to its `end` (same `number`) once its `checkPoint`
 * columns have been touched (all of them, or any one for `startOne`). A start without checkpoints is always active.
 * Tiles of the same type/number/column are merged into one tall teleporter.
 */
import type { LevelEntity } from './levelEntities.ts';
import { TILE } from './tiles.ts';

export type TeleType = 'start' | 'checkPoint' | 'end';

export class Teleporter {
  readonly type: TeleType;
  readonly num: number;
  /** Centre x of the column; bottom edge of its lowest tile; total height. */
  readonly x: number; readonly bottom: number; readonly height: number;
  readonly oneCP: boolean;
  active = false;
  dest: Teleporter | null = null;
  start: Teleporter | null = null;
  /** Checkpoint columns (x) of this start and whether Mario touched each. */
  cps: { x: number; hit: boolean }[] = [];

  constructor(type: TeleType, num: number, x: number, bottom: number, height: number, oneCP: boolean) {
    this.type = type; this.num = num; this.x = x; this.bottom = bottom; this.height = height; this.oneCP = oneCP;
  }

  overlaps(x0: number, y0: number, x1: number, y1: number): boolean {
    return x0 < this.x + TILE / 2 && x1 > this.x - TILE / 2 && y0 < this.bottom && y1 > this.bottom - this.height;
  }
}

function typeOf(name: string): { type: TeleType; one: boolean } {
  if (name.includes('Start')) return { type: 'start', one: name.includes('One') };
  if (name.includes('End')) return { type: 'end', one: false };
  return { type: 'checkPoint', one: false };
}

export function buildTeleporters(entities: LevelEntity[]): Teleporter[] {
  const raw = entities.filter((e) => e.kind === 'teleporter' && !e.removed).map((e) => {
    const t = typeOf(e.name);
    return { ...t, num: e.number ?? 0, x: e.x + TILE / 2, bottom: e.y + TILE };
  });
  const order = { checkPoint: 0, start: 1, end: 2 } as const;
  raw.sort((a, b) => order[a.type] - order[b.type] || a.num - b.num || a.x - b.x || a.bottom - b.bottom);
  const out: Teleporter[] = [];
  for (let i = 0; i < raw.length;) {
    let j = i;
    const a = raw[i]!;
    if (a.type === 'end') { out.push(new Teleporter('end', a.num, a.x, a.bottom, TILE, false)); i++; continue; }
    while (j + 1 < raw.length && raw[j + 1]!.type === a.type && raw[j + 1]!.num === a.num && raw[j + 1]!.x === a.x) j++;
    const last = raw[j]!;
    out.push(new Teleporter(a.type, a.num, a.x, last.bottom, last.bottom + TILE - a.bottom, a.one));
    i = j + 1;
  }
  for (const s of out) {
    if (s.type !== 'start') continue;
    for (const e of out) {
      if (e.num !== s.num) continue;
      if (e.type === 'end') s.dest = e;
      else if (e.type === 'checkPoint') { s.cps.push({ x: e.x, hit: false }); e.start = s; }
    }
    s.active = s.cps.length === 0;
  }
  return out;
}

/** Teleporter.hitCharacter for every teleporter touching the box; returns the horizontal offset to teleport by, or null. */
export function touchTeleporters(list: Teleporter[], x0: number, y0: number, x1: number, y1: number): number | null {
  for (const t of list) {
    if (!t.overlaps(x0, y0, x1, y1)) continue;
    if (t.type === 'checkPoint') { const c = t.start?.cps.find((k) => k.x === t.x); if (c) c.hit = true; continue; }
    if (t.type !== 'start' || !t.dest) continue;
    if (!t.active) {
      t.active = t.oneCP ? t.cps.some((c) => c.hit) : t.cps.every((c) => c.hit);
      if (!t.active) continue;
      t.active = false;
    }
    for (const o of list) for (const c of o.cps) c.hit = false; // Level.resetTeleporters
    return t.dest.x - t.x;
  }
  return null;
}
