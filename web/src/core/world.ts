/**
 * World = the entities of one area plus a solid-tile index (Phase 3A).
 * Replaces the old `isSolid(cell)` check; Mario asks the world instead of the raw grid.
 */
import type { Area } from './levelParser.ts';
import { buildEntities, type EntityKind, type LevelEntity } from './levelEntities.ts';

export class World {
  readonly area: Area;
  readonly entities: LevelEntity[];
  private readonly solidCount: Uint8Array;

  constructor(area: Area) {
    this.area = area;
    this.entities = buildEntities(area);
    this.solidCount = new Uint8Array(area.cols * area.rows);
    for (const e of this.entities) if (e.solid) this.solidCount[e.row * area.cols + e.col]!++;
  }

  /** True if the tile blocks movement. Out-of-range cells are the caller's business (walls, pits). */
  solidAt(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.area.cols || row >= this.area.rows) return false;
    return this.solidCount[row * this.area.cols + col]! > 0;
  }

  add(e: LevelEntity): void {
    this.entities.push(e);
    if (e.solid) this.setSolid(e, 1);
  }

  remove(e: LevelEntity): void {
    if (e.removed) return;
    e.removed = true;
    if (e.solid) this.setSolid(e, -1);
  }

  /** Changes whether an entity blocks (e.g. an emptied invisible block becoming solid). */
  setEntitySolid(e: LevelEntity, solid: boolean): void {
    if (e.removed || e.solid === solid) return;
    this.setSolid(e, solid ? 1 : -1);
    e.solid = solid;
  }

  private setSolid(e: LevelEntity, d: 1 | -1): void {
    const i = e.row * this.area.cols + e.col;
    if (i >= 0 && i < this.solidCount.length) this.solidCount[i]! += d;
  }

  byKind(kind: EntityKind): LevelEntity[] { return this.entities.filter((e) => !e.removed && e.kind === kind); }

  /** Fixed-step update of dynamic entities and removal of the dead ones. */
  update(dt: number): void {
    let dead = false;
    for (const e of this.entities) { if (e.removed) dead = true; else e.update?.(dt); }
    if (dead) { for (let i = this.entities.length - 1; i >= 0; i--) if (this.entities[i]!.removed) this.entities.splice(i, 1); }
  }
}
