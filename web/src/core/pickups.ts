/**
 * Pickups that come out of blocks (Phase 3D): mushroom, 1UP mushroom and fire flower.
 * AS3 sources: pickups/Pickup.as, Mushroom.as, FireFlower.as. Other items (star, clock, poison mushroom, ...) are Phase 4.
 *
 * Behaviour ported:
 *  - Rises out of the block at 40 px/s behind the ground until its feet reach the block's top.
 *  - Mushrooms then walk at 120 px/s, reverse on walls, fall (gravity 5000, vy max 340) and bounce (vy -350,
 *    gravity 1500) when the block they stand on is hit. The fire flower stays put.
 *  - Collecting: mushroom/flower +1000 points; 1UP gives a life (and a "1UP" pop-up).
 */
import { ActorBase, ScorePop } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';

export type PickupKind = 'mushroom' | 'oneUp' | 'fireFlower';

export const PICKUP_RISE_SPEED = 40;
export const PICKUP_WALK_SPEED = 120;
export const PICKUP_FALL_GRAVITY = 5000;
export const PICKUP_BOUNCE_GRAVITY = 1500;
export const PICKUP_BOUNCE_AMT = 350;
export const PICKUP_FALL_SPEED_MAX = 340;
export const POWER_UP_SCORE = 1000;
/** Collision box (feet at y, centred on x). The original sizes are not extracted; 26x28 fits a 32 px sprite. */
export const PICKUP_W = 26;
export const PICKUP_H = 28;

export class Pickup extends ActorBase {
  readonly type = 'pickup';
  readonly kind: PickupKind;
  /** Still inside the block (drawn behind the ground, no collisions). */
  inBox = true;
  private readonly blockTop: number;

  /** Rises from `block` (top-left corner x, y). */
  constructor(kind: PickupKind, block: LevelEntity) {
    super();
    this.kind = kind;
    this.x = block.x + TILE / 2;
    this.y = block.y + TILE;
    this.blockTop = block.y;
    this.vy = -PICKUP_RISE_SPEED;
  }

  get walks(): boolean { return this.kind !== 'fireFlower'; }

  protected step(dt: number, world: World): void {
    if (this.inBox) {
      this.y += this.vy * dt;
      if (this.y <= this.blockTop) { this.y = this.blockTop; this.vy = 0; this.inBox = false; if (this.walks) this.vx = PICKUP_WALK_SPEED; }
      return;
    }
    if (!this.walks) return;
    // Horizontal move: reverse on walls.
    const nx = this.x + this.vx * dt;
    if (this.overlaps(world, nx, this.y)) {
      this.vx = -this.vx;
    } else this.x = nx;
    // Vertical move.
    const g = this.vy < 0 ? PICKUP_BOUNCE_GRAVITY : PICKUP_FALL_GRAVITY;
    this.vy = Math.min(this.vy + g * dt, PICKUP_FALL_SPEED_MAX);
    let ny = this.y + this.vy * dt;
    if (this.overlaps(world, this.x, ny)) {
      if (this.vy > 0) ny = Math.floor(ny / TILE) * TILE;
      else ny = (Math.floor((ny - PICKUP_H) / TILE) + 1) * TILE + PICKUP_H;
      this.vy = 0;
    }
    this.y = ny;
    if (this.y > (world.area.rows + 2) * TILE || this.x < -TILE || this.x > (world.area.cols + 1) * TILE) this.removed = true;
  }

  private overlaps(world: World, x: number, y: number): boolean {
    const c0 = Math.floor((x - PICKUP_W / 2) / TILE), c1 = Math.floor((x + PICKUP_W / 2 - 1e-6) / TILE);
    const r0 = Math.floor((y - PICKUP_H) / TILE), r1 = Math.floor((y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (world.solidAt(c, r)) return true;
    return false;
  }

  /** The block under it was hit (Mushroom.gBounceHit): hop up, turn around if on the block's left half. */
  onBlockHit(block: LevelEntity): void {
    if (this.inBox || !this.walks) return;
    const standing = Math.abs(this.y - block.y) < 1 && Math.abs(this.x - (block.x + TILE / 2)) < TILE / 2 + PICKUP_W / 2;
    if (!standing) return;
    this.vy = -PICKUP_BOUNCE_AMT;
    if (this.x < block.x + TILE / 2) this.vx = -this.vx;
  }

  /** Marks the pickup as collected and returns its pop-up. */
  collect(world: World): void {
    this.removed = true;
    if (this.kind === 'oneUp') {
      world.state.addLife();
      const p = new ScorePop(0, this.x, this.y - TILE / 2, true); p.kind = '1up'; world.add(p);
    } else {
      world.state.addPoints(POWER_UP_SCORE);
      world.add(new ScorePop(POWER_UP_SCORE, this.x, this.y - TILE / 2, true));
    }
  }
}

/** Maps a block's ContainedItem to a pickup kind (null = not supported until Phase 4). `big` = Mario is big. */
export function pickupKindFor(item: string, big: boolean): PickupKind | null {
  if (item === 'Mushroom') return big ? 'fireFlower' : 'mushroom'; // Pickup.generateNextUpgrade for Mario
  if (item === 'OneUpMushroom') return 'oneUp';
  return null;
}
