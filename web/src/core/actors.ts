/**
 * Dynamic world objects ("actors"): short-lived effects and, later, pickups/enemies.
 * Pure logic (no Phaser); the view layer mirrors `world.actors` by id.
 * AS3 sources: projectiles/FlyingCoin.as, projectiles/BrickPiece.as, graphics/ScorePop.as, graphics/CoinExplosion.as.
 */
import { TILE } from './tiles.ts';
import { timerPeriod, DEL } from './animTiming.ts';
import type { World } from './world.ts';

export interface Actor {
  readonly id: number;
  readonly type: string;
  x: number; y: number; vx: number; vy: number;
  age: number;
  removed: boolean;
  update(dt: number, world: World): void;
}

let nextActorId = 1;

export abstract class ActorBase implements Actor {
  readonly id = nextActorId++;
  abstract readonly type: string;
  x = 0; y = 0; vx = 0; vy = 0; age = 0; removed = false;
  update(dt: number, world: World): void { this.age += dt; this.step(dt, world); }
  protected abstract step(dt: number, world: World): void;
}

// ---- FlyingCoin (coin that pops out of a block) ----
export const FLYING_COIN_GRAVITY = 1550;
export const FLYING_COIN_JUMP = 620;
export const FLYING_COIN_END_OFFSET = 70;
export const FLYING_COIN_EXPLODE_OFFSET = 120;
const SCORE_POP_OFFSET = 8;
const FLYING_COIN_SCORE = 200;
const SCORE_POP_DELAY = 0.3;

export class FlyingCoin extends ActorBase {
  readonly type = 'flyingCoin';
  /** Drawn behind the ground until it clears the block it came out of. */
  behindGround = true;
  hidden = false;
  private readonly blockTop: number;
  private readonly endY: number;
  private readonly explodeY: number;
  private popTimer = -1;

  /** @param blockX/blockY top-left corner of the block (Brick.as getFlyingCoinInfo). */
  constructor(blockX: number, blockY: number) {
    super();
    this.x = blockX + TILE / 2;
    this.blockTop = blockY;
    this.y = blockY + TILE / 2;
    this.endY = this.y - FLYING_COIN_END_OFFSET;
    this.explodeY = this.y - FLYING_COIN_EXPLODE_OFFSET;
    this.vy = -FLYING_COIN_JUMP;
  }

  protected step(dt: number, world: World): void {
    if (this.popTimer >= 0) {
      this.popTimer -= dt;
      if (this.popTimer <= 0) { world.add(new ScorePop(FLYING_COIN_SCORE, this.x, this.endY + SCORE_POP_OFFSET, true)); this.removed = true; }
      return;
    }
    this.vy += FLYING_COIN_GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.behindGround && this.y + TILE / 2 < this.blockTop) this.behindGround = false;
    // The default skin has a CoinExplosion graphic, so the coin explodes when it reaches the peak (explodeY)
    // and the score appears 300 ms later; otherwise it would explode on the way down at endY.
    if (this.y < this.explodeY) {
      world.add(new CoinExplosion(this.x, this.y));
      this.hidden = true; this.popTimer = SCORE_POP_DELAY;
    } else if (this.y >= this.endY && this.vy > 0) {
      world.add(new CoinExplosion(this.x, this.y));
      world.add(new ScorePop(FLYING_COIN_SCORE, this.x, this.endY + SCORE_POP_OFFSET, true));
      this.removed = true;
    }
  }
}

// ---- CoinExplosion ----
export const COIN_EXPLOSION_FRAMES = 8; // CoinExplosionMc: frames start..end, destroyed on reaching "end"
export class CoinExplosion extends ActorBase {
  readonly type = 'coinExplosion';
  private readonly period = timerPeriod(DEL.MODERATE) / 1000;
  constructor(x: number, y: number) { super(); this.x = x; this.y = y; }
  get frame(): number { return Math.min(COIN_EXPLOSION_FRAMES - 1, Math.floor(this.age / this.period)); }
  protected step(): void { if (this.age / this.period >= COIN_EXPLOSION_FRAMES - 1) this.removed = true; }
}

// ---- ScorePop ----
export const SCORE_POP_RISE_SPEED = 125;
export const SCORE_POP_RISE_SPEED_SLOW = 58;
export const SCORE_POP_RISE_DIST = 80;
export const SCORE_POP_RISE_DIST_SLOW = 42;
export class ScorePop extends ActorBase {
  readonly type = 'scorePop';
  /** '1up' shows the 1UP graphic instead of digits. */
  kind: 'points' | '1up' = 'points';
  /** Follows the flag pole's flag (mirrored) instead of rising. */
  tracksFlag = false;
  readonly points: number;
  private readonly endY: number;
  constructor(points: number, x: number, y: number, slow = false) {
    super();
    this.points = points;
    this.x = x; this.y = y;
    this.vy = -(slow ? SCORE_POP_RISE_SPEED_SLOW : SCORE_POP_RISE_SPEED);
    this.endY = y - (slow ? SCORE_POP_RISE_DIST_SLOW : SCORE_POP_RISE_DIST);
  }
  protected step(dt: number, world: World): void {
    if (this.tracksFlag) { if (world.pole) this.y = world.pole.scoreTextY(); return; }
    this.y += this.vy * dt; if (this.y < this.endY) this.removed = true;
  }
}

// ---- BrickPiece ----
export type PieceCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export const BRICK_PIECE_GRAVITY = 1600;
export const BRICK_PIECE_VY_MAX = 700;
const PIECE_VX = 100, PIECE_VY_TOP = 600, PIECE_VY_BOT = 300;
export class BrickPiece extends ActorBase {
  readonly type = 'brickPiece';
  readonly corner: PieceCorner;
  constructor(corner: PieceCorner, bx: number, by: number) {
    super();
    this.corner = corner;
    const right = corner.endsWith('right'), top = corner.startsWith('top');
    this.x = bx + (right ? TILE * 0.75 : TILE / 4);
    this.y = by + (top ? TILE / 4 : TILE * 0.75);
    this.vx = right ? PIECE_VX : -PIECE_VX;
    this.vy = -(top ? PIECE_VY_TOP : PIECE_VY_BOT);
  }
  /** Which of the two alternating frames is shown (changes every 100 ms). */
  get flip(): boolean { return Math.floor(this.age / 0.1) % 2 === 1; }
  protected step(dt: number, world: World): void {
    this.vy = Math.min(this.vy + BRICK_PIECE_GRAVITY * dt, BRICK_PIECE_VY_MAX);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.y > (world.area.rows + 1) * TILE) this.removed = true;
  }
}
