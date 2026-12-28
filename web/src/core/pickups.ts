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
import { platformCeiling, platformSide, PLATFORM_HEIGHT, type MovingPlatform } from './platforms.ts';
import { TILE } from './tiles.ts';

export type PickupKind = 'mushroom' | 'oneUp' | 'fireFlower' | 'star' | 'poison' | 'clock' | 'atom' | 'bee' | 'rabbit' | 'hammer' | 'wing';

/** Static pickups (Clock/Atom/HudsonBee extend Pickup without moving): 31x31 hit box, MODERATE animation. */
export const STATIC_W = 31;
export const STATIC_H = 31;
export const CLOCK_SCORE = 1000, ATOM_SCORE = 1000, BEE_SCORE = 8000;
/** Clock.TIME_TO_ADD */
export const CLOCK_TIME = 100;

export const PICKUP_RISE_SPEED = 40;
export const PICKUP_WALK_SPEED = 120;
export const PICKUP_FALL_GRAVITY = 5000;
export const PICKUP_BOUNCE_GRAVITY = 1500;
export const PICKUP_BOUNCE_AMT = 350;
export const PICKUP_FALL_SPEED_MAX = 340;
export const POWER_UP_SCORE = 1000;
/** Collision box (feet at y, centred on x): the HRect of MushroomMc (24x30), from the atlas. */
export const PICKUP_W = 24;
export const PICKUP_H = 30;
/** Star.as: ySpeed 500 (it bounces off the ground at this vy); Pickup.setStats gravity 1400, no fall cap. StarMc hit box 28x31. */
export const STAR_BOUNCE = 500;
export const STAR_GRAVITY = 1400;
export const STAR_W = 28;
export const STAR_H = 31;

export class Pickup extends ActorBase {
  readonly type = 'pickup';
  readonly kind: PickupKind;
  readonly w: number;
  readonly h: number;
  /** Still inside the block (drawn behind the ground, no collisions). */
  inBox = true;
  private readonly blockTop: number;

  /** Rises from `block` (top-left corner x, y). */
  constructor(kind: PickupKind, block: LevelEntity) {
    super();
    this.kind = kind;
    const stat = kind === 'clock' || kind === 'atom' || kind === 'bee' || kind === 'rabbit' || kind === 'hammer' || kind === 'wing';
    this.w = kind === 'star' ? STAR_W : stat ? STATIC_W : PICKUP_W; this.h = kind === 'star' ? STAR_H : stat ? STATIC_H : PICKUP_H;
    if (kind === 'star') this.gravity = STAR_GRAVITY;
    this.x = block.x + TILE / 2;
    this.y = block.y + TILE;
    this.blockTop = block.y;
    this.vy = -PICKUP_RISE_SPEED;
  }

  get walks(): boolean { return this.kind !== 'fireFlower' && this.kind !== 'clock' && this.kind !== 'atom' && this.kind !== 'bee' && this.kind !== 'rabbit' && this.kind !== 'hammer' && this.kind !== 'wing'; }

  /** AnimatedObject.onGround / lastOnGround and Mushroom.gravity: gravity stays at BOUNCE_GRAVITY for a whole hop (also while falling) until the landing. */
  private onGround = false;
  private lastOnGround = false;
  private gravity: number = PICKUP_FALL_GRAVITY;
  private touchedWall = false;
  private standingOn: MovingPlatform | null = null;

  protected step(dt: number, world: World): void {
    if (this.inBox) {
      this.y += this.vy * dt;
      if (this.y <= this.blockTop) { this.y = this.blockTop; this.vy = 0; this.inBox = false; if (this.walks) this.vx = PICKUP_WALK_SPEED; }
      return;
    }
    if (!this.walks) return;
    // Mushroom.updateStats
    const star = this.kind === 'star';
    if (!star && this.vy < 0) this.gravity = PICKUP_BOUNCE_GRAVITY;
    if (star && this.onGround) this.vy = -STAR_BOUNCE; // Star.updateStats: bounces whenever it stands on the ground
    this.touchedWall = false;
    // A platform carries what stands on it (AnimatedObject.groundBelow, platform branch).
    const pl = this.standingOn; this.standingOn = null; // reset every frame: the landing test below needs overlap
    if (pl && !pl.removed && world.platforms.includes(pl) && Math.abs(pl.top - this.y) <= 24 && this.vy >= 0 && !this.overlaps(world, this.x + pl.dx, pl.top)) { this.x += pl.dx; this.y = pl.top; }
    // AnimatedObject.gravityPull + updateLoc: no gravity while on the ground; vy is capped (vyMaxPsv) before moving.
    if (!this.onGround) this.vy += this.gravity * dt;
    this.lastOnGround = this.onGround; this.onGround = false;
    if (!star && this.vy > PICKUP_FALL_SPEED_MAX) this.vy = PICKUP_FALL_SPEED_MAX;
    // Horizontal move: groundOnSide turns it around and puts it against the wall.
    const nx = this.x + this.vx * dt, half = this.w / 2;
    if (this.overlaps(world, nx, this.y)) {
      if (!this.touchedWall) {
        this.x = this.vx > 0 ? Math.floor((nx + half) / TILE) * TILE - half : (Math.floor((nx - half) / TILE) + 1) * TILE + half;
        this.vx = -this.vx;
      }
      this.touchedWall = true;
    } else {
      const wall = platformSide(world.platforms, this.x, nx, this.y, half, this.h); // platforms have solid sides
      if (wall && !this.overlaps(world, wall.x, this.y)) {
        this.x = wall.x; this.touchedWall = true;
        this.vx = wall.side === 'right' ? -Math.abs(this.vx) : Math.abs(this.vx);
      } else this.x = nx;
    }
    // Vertical move.
    const prevY = this.y;
    let ny = this.y + this.vy * dt;
    if (this.overlaps(world, this.x, ny)) {
      if (this.vy > 0) { ny = Math.floor(ny / TILE) * TILE; this.land(); }
      else ny = (Math.floor((ny - this.h) / TILE) + 1) * TILE + this.h;
      this.vy = 0;
    } else if (this.vy >= 0) {
      for (const p of world.platforms) {
        if (this.x + half <= p.left || this.x - half >= p.right) continue;
        if (prevY <= p.top + 4 + Math.abs(p.dy) && ny >= p.top - 1e-6) { ny = p.top; this.vy = 0; this.land(); this.standingOn = p; break; }
      }
    }
    if (this.vy < 0) {
      const p = platformCeiling(world.platforms, this.x, this.y - this.h, ny - this.h, half);
      if (p) { ny = p.top + PLATFORM_HEIGHT + this.h; this.vy = 0; }
    }
    // Resting on the ground counts as a ground hit every frame (the original's hit test sees the touching tile).
    if (!this.onGround && this.vy >= 0 && ny % TILE === 0) {
      const c0 = Math.floor((this.x - half) / TILE), c1 = Math.floor((this.x + half - 1e-6) / TILE);
      for (let c = c0; c <= c1; c++) if (world.solidAt(c, ny / TILE)) { this.vy = 0; this.land(); break; }
    }
    this.y = ny;
    if (this.y > (world.area.rows + 2) * TILE || this.x < -TILE || this.x > (world.area.cols + 1) * TILE) this.removed = true;
  }

  /** Mushroom.groundBelow: after a hop that has been through the air gravity goes back to FALL_GRAVITY once it has stood on the ground. */
  private land(): void {
    if (this.kind !== 'star' && (this.onGround || this.lastOnGround)) this.gravity = PICKUP_FALL_GRAVITY;
    this.onGround = true;
  }

  private overlaps(world: World, x: number, y: number): boolean {
    const c0 = Math.floor((x - this.w / 2) / TILE), c1 = Math.floor((x + this.w / 2 - 1e-6) / TILE);
    const r0 = Math.floor((y - this.h) / TILE), r1 = Math.floor((y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (world.solidAt(c, r)) return true;
    return false;
  }

  /** The block under it was hit (Mushroom.gBounceHit): hop up, turn around if on the block's left half. */
  onBlockHit(block: LevelEntity): void {
    if (this.inBox || !this.walks || this.kind === 'star') return;
    const standing = Math.abs(this.y - block.y) < 1 && Math.abs(this.x - (block.x + TILE / 2)) < TILE / 2 + this.w / 2;
    if (!standing) return;
    this.vy = -PICKUP_BOUNCE_AMT; this.gravity = PICKUP_BOUNCE_GRAVITY; this.onGround = false; this.lastOnGround = false; this.standingOn = null;
    if (this.x < block.x + TILE / 2) this.vx = -this.vx;
  }

  /** Marks the pickup as collected and returns its pop-up. */
  collect(world: World): void {
    this.removed = true;
    if (this.kind === 'oneUp') {
      world.state.addLife();
      const p = new ScorePop(0, this.x, this.y - TILE / 2, true); p.kind = '1up'; world.add(p);
    } else if (this.kind === 'poison') {
      // Character.hitPickup POISON_MUSHOOM: no score, Mario just takes damage (unless star power; the caller handles that).
    } else if (this.kind === 'hammer' || this.kind === 'wing') {
      world.state.sfx.add('powerUp');
      world.state.addPoints(1000); // HammerPickup.SCORE_VALUE / Wing.SCORE_VALUE
      world.add(new ScorePop(1000, this.x, this.y - TILE / 2, true));
    } else if (this.kind === 'clock' || this.kind === 'atom' || this.kind === 'bee') {
      world.state.sfx.add('powerUp');
      const pts = this.kind === 'clock' ? CLOCK_SCORE : this.kind === 'atom' ? ATOM_SCORE : BEE_SCORE;
      world.state.addPoints(pts);
      world.add(new ScorePop(pts, this.x, this.y - TILE / 2, true));
    } else { // mushroom, flower and star: P_UP_SCORE_VAL
      world.state.sfx.add('powerUp');
      world.state.addPoints(POWER_UP_SCORE);
      world.add(new ScorePop(POWER_UP_SCORE, this.x, this.y - TILE / 2, true));
    }
  }
}

/** Maps a block's ContainedItem to a pickup kind (null = not supported yet). `big` = Mario is big. */
export function pickupKindFor(item: string, big: boolean): PickupKind | null {
  if (item === 'Mushroom') return big ? 'fireFlower' : 'mushroom'; // Pickup.generateNextUpgrade for Mario
  if (item === 'OneUpMushroom') return 'oneUp';
  if (item === 'Star') return 'star';
  if (item === 'PoisonMushroom') return 'poison';
  if (item === 'Clock') return 'clock';
  if (item === 'Atom') return 'atom';
  if (item === 'HudsonBee') return 'bee';
  if (item === 'ExplodingRabbit') return 'rabbit';
  if (item === 'Hammer') return 'hammer';
  if (item === 'Wing') return 'wing';
  return null;
}
