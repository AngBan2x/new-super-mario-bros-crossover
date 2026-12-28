/**
 * Dynamic world objects ("actors"): short-lived effects and, later, pickups/enemies.
 * Pure logic (no Phaser); the view layer mirrors `world.actors` by id.
 * AS3 sources: projectiles/FlyingCoin.as, projectiles/BrickPiece.as, graphics/ScorePop.as, graphics/CoinExplosion.as.
 */
import { TILE } from './tiles.ts';
import { timerPeriod, DEL } from './animTiming.ts';
import type { World } from './world.ts';

/** Height of a moving platform's hit box (here so platforms.ts, which imports this module, does not form a cycle). */
export const PLATFORM_HEIGHT = 16;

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
  protected step(dt: number, world: World): void {
    this.vy = Math.min(this.vy + BRICK_PIECE_GRAVITY * dt, BRICK_PIECE_VY_MAX);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.y > (world.area.rows + 1) * TILE) this.removed = true;
  }
}

// ---- Mario's fireball (projectiles/MarioFireBall.as) ----
const FIREBALL_BOUNCE = 270;
const FIREBALL_GRAVITY = 1350;
const FIREBALL_VY_MAX = 300;
const FIREBALL_SPEED = 475;
const FIREBALL_X_OFFSET = 10;
const FIREBALL_Y_OFFSET = 42;
const FIREBALL_HALF = 8; // 16x16 hit box
const FIREBALL_FLY_FRAMES = 5; // frames start..end
const FIREBALL_LAST_FRAME = 9; // 'destroy' label: the actor disappears when it is reached
/** MAX_FIREBALLS_ON_SCREEN: exploding fireballs still count until they vanish. */
export const MAX_FIREBALLS = 2;
/** Bitmap size of MarioFireBallMc; the original removes the fireball when all of it is off screen. */
const FIREBALL_CLIP_W = 68, FIREBALL_CLIP_H = 48;
const SCREEN_W = 512;
/** Without a camera (tests) fireballs vanish after travelling about one screen. */
const FIREBALL_MAX_TRAVEL = 540;

export class Fireball extends ActorBase {
  readonly type = 'fireball';
  readonly dir: 1 | -1;
  private readonly x0: number;
  private blown = false;
  private blowAge = 0;
  private clank = false; // MarioFireBall plays HIT_CEILING only on walls, ceilings and armored enemies
  private readonly period = timerPeriod(DEL.MIN_FAST) / 1000;

  /** `x`,`y` = Mario's feet; `dir` = the way he faces. */
  constructor(x: number, y: number, dir: 1 | -1) {
    super();
    this.dir = dir;
    this.x = x + dir * FIREBALL_X_OFFSET; this.y = y - FIREBALL_Y_OFFSET;
    this.x0 = this.x;
    this.vx = dir * FIREBALL_SPEED; this.vy = FIREBALL_VY_MAX; // starts falling at the passive max speed
  }

  get exploding(): boolean { return this.blown; }
  /** The fireball hit an enemy and blows up. `armored`: it did no harm (MarioFireBall.attackObjNonPiercing). */
  hitEnemy(armored = false): void { if (!this.blown) this.blowUp(armored); }
  /** Hit box (16x16, centred). */
  get box(): { top: number; bot: number; lft: number; rht: number } { return { top: this.y - FIREBALL_HALF, bot: this.y + FIREBALL_HALF, lft: this.x - FIREBALL_HALF, rht: this.x + FIREBALL_HALF }; }
  /** Sprite frame: 0-4 fly loop, 5-9 explosion. */
  get frame(): number {
    return this.blown ? Math.min(FIREBALL_LAST_FRAME, FIREBALL_FLY_FRAMES + Math.floor(this.blowAge / this.period))
      : Math.floor(this.age / this.period) % FIREBALL_FLY_FRAMES;
  }

  private blowUp(clank: boolean): void { this.clank = clank; this.blown = true; this.blowAge = 0; this.vx = 0; this.vy = 0; }

  private hitsSolid(world: World): boolean {
    const c0 = Math.floor((this.x - FIREBALL_HALF) / TILE), c1 = Math.floor((this.x + FIREBALL_HALF - 1e-6) / TILE);
    const r0 = Math.floor((this.y - FIREBALL_HALF) / TILE), r1 = Math.floor((this.y + FIREBALL_HALF - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (world.solidAt(c, r)) return true;
    return false;
  }

  /** MarioFireBall.hitGround against a platform: bounces when it comes from above, otherwise blows up. */
  private hitPlatforms(world: World, prevBot: number): void {
    for (const p of world.platforms) {
      const b = this.box;
      if (b.rht <= p.left || b.lft >= p.right || b.bot <= p.top || b.top >= p.top + PLATFORM_HEIGHT) continue;
      if (this.vy > 0 && prevBot <= p.top + 4 + Math.abs(p.dy)) { this.y = p.top - FIREBALL_HALF; this.vy = -FIREBALL_BOUNCE; }
      else this.blowUp(true);
      return;
    }
  }

  protected step(dt: number, world: World): void {
    if (this.blown) {
      if (this.clank) { this.clank = false; world.state.sfx.add('hitCeiling'); }
      this.blowAge += dt;
      if (this.frame >= FIREBALL_LAST_FRAME) this.removed = true;
      return;
    }
    const prevBot = this.y + FIREBALL_HALF;
    this.x += this.vx * dt;
    if (this.hitsSolid(world)) { this.x -= this.vx * dt; this.blowUp(true); return; } // wall: explodes
    this.vy = Math.min(FIREBALL_VY_MAX, this.vy + FIREBALL_GRAVITY * dt);
    this.y += this.vy * dt;
    if (this.hitsSolid(world)) {
      if (this.vy > 0) { this.y = Math.floor((this.y + FIREBALL_HALF) / TILE) * TILE - FIREBALL_HALF; this.vy = -FIREBALL_BOUNCE; } // lands: bounces
      else { this.blowUp(true); return; } // ceiling: explodes
    }
    this.hitPlatforms(world, prevBot);
    if (this.blown) return;
    // Projectile.checkDosSides: destroyed once its whole clip (68x48) is outside the screen.
    const left = world.viewLeft;
    const offScreen = left === null ? Math.abs(this.x - this.x0) > FIREBALL_MAX_TRAVEL
      : this.x + FIREBALL_CLIP_W / 2 < left || this.x - FIREBALL_CLIP_W / 2 > left + SCREEN_W;
    if (offScreen || this.y - FIREBALL_CLIP_H / 2 > world.area.rows * TILE || this.y + FIREBALL_CLIP_H / 2 < 0) this.removed = true;
  }
}

// ---- StarBurst (graphics/StarBurst.as): the burst shown where an enemy is hit ----
export const STAR_BURST_FRAMES = 6; // StarBurstMc: 'start' .. 'end', destroyed on reaching 'end'
export const STAR_BURST_OFFSET = 12; // StarBurst.ENEMY_OFS
export class StarBurst extends ActorBase {
  readonly type = 'starBurst';
  private readonly period = timerPeriod(DEL.FAST) / 1000;
  constructor(x: number, y: number) { super(); this.x = x; this.y = y; }
  get frame(): number { return Math.min(STAR_BURST_FRAMES - 1, Math.floor(this.age / this.period)); }
  protected step(): void { if (this.age / this.period >= STAR_BURST_FRAMES - 1) this.removed = true; }
}
