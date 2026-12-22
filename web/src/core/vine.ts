/**
 * Vine (Phase 4H). AS3 source: pickups/Vine.as (+ VineSegment in the atlas).
 *
 * Two kinds:
 *  - From a brick (`ContainedItem=Vine&&pTransDest=x`): comes out behind the block at 60 px/s and keeps growing one 32 px segment at a time
 *    until its head is 2 tiles above the top of the stage. Mario can grab it while his feet are at or above the block's top (`yStart`).
 *  - From the bottom of the stage (`vineStart` in the destination area): grows 5 tiles up from the bottom edge; when it is done Mario climbs it
 *    (Level watch mode) and walks off at the top.
 * Geometry: `y` is the head's bottom, the head sprite is 32 tall above it, hit box 14 wide; the segments hang below the head, so the vine
 * always ends at the block it came from.
 */
import { ActorBase } from './actors.ts';
import { TILE } from './tiles.ts';
import type { World } from './world.ts';

export const VINE_RISE_SPEED = 60;
export const VINE_HALF_W = 7;
export const VINE_CLIMB_SPEED = 130;
/** Level.GLOB_STG_TOP / the point where watch mode starts (VINE_WATCH_Y = GLOB_STG_TOP + 2 tiles). */
export const VINE_WATCH_Y = TILE * 2;

export class Vine extends ActorBase {
  readonly type = 'vine';
  /** Still growing. */
  growing = true;
  segments = 0;
  readonly dest: string;
  readonly fromBlock: boolean;
  /** Mario can only grab it with his feet at or above this y (the block's top / the stage bottom). */
  readonly yStart: number;
  private readonly targetHeight: number;

  /** From a block at (`bx`,`by`) (top-left corner), or from the stage bottom at column centre `bx` (`by` = stage bottom). */
  constructor(bx: number, by: number, dest: string, fromBlock: boolean) {
    super();
    this.fromBlock = fromBlock; this.dest = dest;
    if (fromBlock) { this.x = bx + TILE / 2; this.y = by + TILE; this.yStart = by; this.targetHeight = -TILE * 2; }
    else { this.x = bx; this.y = by; this.yStart = by; this.targetHeight = by - TILE * 5; }
    this.vy = -VINE_RISE_SPEED;
  }

  get top(): number { return this.y - TILE; }
  /** Hit box bottom: the head plus every segment. */
  get bottom(): number { return this.top + (this.segments + 1) * TILE; }
  get left(): number { return this.x - VINE_HALF_W; }
  get right(): number { return this.x + VINE_HALF_W; }

  protected step(dt: number, _world: World): void {
    if (!this.growing) return;
    this.y += this.vy * dt;
    // Vine.updateStats: a segment is added whenever the head has moved up by the vine's current height.
    while (this.yStart - this.top >= (this.segments + 1) * TILE) this.segments++;
    if (this.top <= this.targetHeight) { this.growing = false; this.vy = 0; this.y = this.targetHeight + TILE; }
  }
}
