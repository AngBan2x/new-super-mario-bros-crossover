/**
 * Level entities (Phase 3A). Turns parsed grid cells into typed objects with a position
 * and a collision box. AS3 source: Level.as (cell loop) and the LevObj/Ground classes.
 */
import type { Area, LevObject } from './levelParser.ts';
import { TILE } from './tiles.ts';
import type { BlockState } from './blocks.ts';

export type EntityKind =
  | 'ground' | 'brick' | 'itemBlock' | 'coin' | 'flagPole' | 'halfwayPoint' | 'levelExit'
  | 'pipe' | 'teleporter' | 'platform' | 'spring' | 'playerStart' | 'axe' | 'vineStart' | 'other';

export interface LevelEntity {
  readonly id: number;
  readonly kind: EntityKind;
  readonly name: string;
  readonly col: number;
  readonly row: number;
  /** Top-left corner in pixels, after shiftRight/shiftUp (half a tile each). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Blocks Mario (the Phase 1 approximation: ground*, brick, itemBlock). */
  solid: boolean;
  /** `itemBlockInvisible` / `Invisible`: collides only when hit from below (Phase 3B). */
  invisible: boolean;
  removed: boolean;
  props: Record<string, string>;
  /** Cell properties used later: ContainedItem, number, pTransDest, type, width. */
  contained?: string;
  number?: number;
  pTransDest?: string;
  /** Brick / item block state (Phase 3B), set by initBlocks. */
  block?: BlockState;
  /** Optional per-step hook (dynamic entities). */
  update?(dt: number): void;
}

export function classify(name: string): EntityKind {
  // Level.as: any name containing ground / block / cloudFace / platform / box becomes a SimpleGround (in the data: ground*, boxGray = fire bar block).
  if (name.startsWith('ground') || name === 'boxGray') return 'ground';
  // BowserBridge extends Ground (solid); BowserAxe is the pickup that ends castle levels.
  if (name === 'bowserBridge') return 'ground';
  if (name === 'bowserAxe') return 'axe';
  if (name === 'brick') return 'brick';
  if (name === 'itemBlock' || name === 'itemBlockInvisible') return 'itemBlock';
  if (name === 'coin') return 'coin';
  if (name === 'flagPole') return 'flagPole';
  if (name === 'halfwayPoint') return 'halfwayPoint';
  if (name === 'levelExit') return 'levelExit';
  if (name.startsWith('pipeTransporter') || name.startsWith('pitTransfer') || name === 'pipeBonus') return 'pipe';
  if (name.startsWith('teleporter')) return 'teleporter';
  if (name === 'movingPlatform') return 'platform';
  if (name.startsWith('spring')) return 'spring';
  if (name === 'playerStart') return 'playerStart';
  if (name === 'vineStart') return 'vineStart';
  return 'other';
}

const SOLID_KINDS: ReadonlySet<EntityKind> = new Set(['ground', 'brick', 'itemBlock']);

let nextId = 1;

export function makeEntity(o: LevObject, col: number, row: number): LevelEntity {
  const kind = classify(o.name);
  const p = o.props;
  const invisible = o.name === 'itemBlockInvisible' || p['Invisible'] !== undefined;
  // In the original the shift props move non-ground objects half a tile (Level.as, shiftRight/shiftUp).
  const shiftable = kind !== 'ground' && kind !== 'brick' && kind !== 'itemBlock';
  const dx = shiftable && p['shiftRight'] !== undefined ? TILE / 2 : 0;
  const dy = shiftable && p['shiftUp'] !== undefined ? -TILE / 2 : 0;
  const e: LevelEntity = {
    id: nextId++, kind, name: o.name, col, row,
    x: col * TILE + dx, y: row * TILE + dy, w: TILE, h: TILE,
    solid: SOLID_KINDS.has(kind) && !invisible, invisible, removed: false, props: p,
  };
  if (p['ContainedItem']) e.contained = p['ContainedItem'];
  if (p['number'] !== undefined) e.number = Number(p['number']);
  if (p['pTransDest']) e.pTransDest = p['pTransDest'];
  return e;
}

export function buildEntities(area: Area): LevelEntity[] {
  const out: LevelEntity[] = [];
  area.cells.forEach((row, r) => row.forEach((cell, c) => { for (const o of cell) out.push(makeEntity(o, c, r)); }));
  return out;
}
