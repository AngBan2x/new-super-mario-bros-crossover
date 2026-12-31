/**
 * Enemies of the later level sets (Phase 4K). AS3 sources: enemies/Barrel.as, Crab.as, Fly.as, FireEnemy.as, Icicle.as,
 * SpikeTop.as, data/HealthValue.as, data/ScoreValue.as; hit boxes are the HRect of each clip.
 * The data has no `barrelSpawner`, so BarrelSpawner.as is not ported.
 */
import { active, damage } from './rules.ts';
import type { Fireball } from './actors.ts';
import { Enemy, Goomba, rng, FIREBALL_DAMAGE } from './enemies.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { DEL, timerPeriod } from './animTiming.ts';

const BOUNCE_AMT = 350, BOUNCE_GRAVITY = 1500;
const CRAB_ANGRY_SPEED = 1.66, CRAB_ANGRY_HEALTH = 400;
const FIRE_ENEMY_TURN = timerPeriod(250) / 1000;
const FLY_GRAVITY = 560, FLY_JUMP = 240, FLY_FRICTION_X = 0.1;
const FLY_WAIT = timerPeriod(150) / 1000;
const ICICLE_GRAVITY = 400, ICICLE_TRIGGER = TILE * 3;

/** Walkers that a block hit from below throws up instead of killing (their `gBounceHit`). */
abstract class Bouncer extends Goomba {
  protected bounced = false;
  private falling = false;
  constructor(cell: LevelEntity) {
    super(cell);
    this.halfW = 13.5; this.h = 31.9;
    this.stompable = false; this.doubleStompable = false;
  }
  protected override bumpedFromBelow(_world: World, block: LevelEntity): void {
    this.vy = -BOUNCE_AMT; this.gravity = BOUNCE_GRAVITY;
    this.onGround = false; this.standingOn = null; this.bounced = true;
    this.y += this.vy / 60; // updateLoc()
    if (this.x < block.x + TILE / 2) this.vx = -this.vx;
    this.updDirection();
  }
  /** `checkState` of Crab / SpikeTop: after a fall (not a bounce) they head for Mario. */
  protected aimAfterFall(world: World, speed: number, wants: boolean): void {
    if (!this.onGround) { this.falling = true; return; }
    if (this.falling && !this.bounced && wants) this.vx = this.x > world.playerX ? -speed : speed;
    else this.bounced = false;
    this.falling = false;
    this.updDirection();
  }
}

export class Barrel extends Bouncer {
  override readonly clip = 'BarrelMc';
  constructor(cell: LevelEntity) {
    super(cell);
    this.walkFrames = 4;
    this.health = 400; this.scoreStar = 200;
  }
  protected override preMove(): void { if (this.onGround) this.bounced = false; }
  /** PR_PIERCE_PAS armored: the fireball is spent and nothing happens. */
  override hitByFireball(_world: World, fb: Fireball): void { if (this.live) fb.hitEnemy(true); }
}

export class SpikeTop extends Bouncer {
  override readonly clip = 'SpikeTopMc';
  constructor(cell: LevelEntity) {
    super(cell);
    this.health = 600; this.scoreStar = 200;
  }
  protected override preMove(_dt: number, world: World): void { this.aimAfterFall(world, active.walkSpeed, true); }
  override hitByFireball(_world: World, fb: Fireball): void { if (this.live) fb.hitEnemy(true); }
}

export class Crab extends Bouncer {
  override readonly clip = 'CrabMc';
  angry = false;
  constructor(cell: LevelEntity) {
    super(cell);
    this.health = 600; this.scoreAttack = 200; this.scoreStar = 200;
  }
  protected override preMove(_dt: number, world: World): void { this.aimAfterFall(world, active.walkSpeed * CRAB_ANGRY_SPEED, this.angry); }
  /** Frames: walk 0-1, angry walk 2-3. */
  override animFrame(): number { return (this.angry ? 2 : 0) + this.walkFrame; }
  private enrage(world: World): void {
    this.angry = true;
    const speed = Math.abs(this.vx) * CRAB_ANGRY_SPEED;
    this.vx = world.playerX < this.x ? -speed : speed;
    this.updDirection();
  }
  /** Crab.takeDamage: the first fireball only angers it and leaves 400 health. */
  override hitByFireball(world: World, fb: Fireball): void {
    if (!this.live) return;
    if (!this.angry) { this.health = CRAB_ANGRY_HEALTH + damage(FIREBALL_DAMAGE); this.enrage(world); }
    super.hitByFireball(world, fb);
  }
  protected override bumpedFromBelow(world: World, block: LevelEntity): void {
    super.bumpedFromBelow(world, block);
    if (!this.angry) this.enrage(world);
  }
}

export class FireEnemy extends Bouncer {
  override readonly clip = 'FireEnemyMc';
  private turnIn = FIRE_ENEMY_TURN;
  constructor(cell: LevelEntity) {
    super(cell);
    this.halfW = 15; this.h = 30;
    this.walkFrames = 4;
    this.scoreAttack = 200; this.scoreStar = 200;
  }
  /** Every 250 ms it rolls: left, right or stand still. */
  protected override preMove(dt: number): void {
    if (this.onGround) this.bounced = false;
    this.turnIn -= dt;
    if (this.turnIn > 0) return;
    this.turnIn += FIRE_ENEMY_TURN;
    const r = rng.next();
    this.vx = r < 0.33 ? -active.walkSpeed : r < 0.66 ? active.walkSpeed : 0;
    this.updDirection();
  }
  /** PIERCE 11 and health int.MAX_VALUE: no weapon of Mario's gets through. */
  override hitByFireball(_world: World, fb: Fireball): void { if (this.live) fb.hitEnemy(true); }
}

export class Fly extends Enemy {
  readonly clip = 'FlyMc';
  private wait = -1;
  private jumpStartY = 0;
  constructor(cell: LevelEntity) {
    super(cell);
    this.halfW = 13.5; this.h = 31.9;
    this.health = 350; this.stompable = false; this.gravity = FLY_GRAVITY;
    this.vx = 0;
    this.animDelay = DEL.MIN_FAST;
  }
  protected override preMove(dt: number, world: World): void {
    if (!this.onGround) {
      if (this.y > this.jumpStartY) this.vx *= Math.pow(FLY_FRICTION_X, dt);
      return;
    }
    if (this.wait < 0) { this.land(); return; }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = -1;
    this.facing = world.playerX >= this.x ? 1 : -1;
    this.vx = (active.walkSpeed * 1.25) * this.facing; this.vy = -FLY_JUMP;
    this.jumpStartY = this.y; this.onGround = false; this.standingOn = null;
  }
  private land(): void { this.vx = 0; this.wait = FLY_WAIT; }
  protected override walk(dt: number, world: World): void {
    super.walk(dt, world);
    if (this.onGround && !this.lastOnGround) this.land();
  }
  /** `flyStart` / `flyEnd` in the air, `stand` on the ground. */
  animFrame(): number { return this.onGround && this.state !== 'die' ? 2 : this.walkFrame; }
  protected onStomped(): void { /* not stompable */ }
}

export class Icicle extends Enemy {
  readonly clip = 'IcicleMc';
  private falling = false;
  constructor(cell: LevelEntity) {
    super(cell);
    this.halfW = 13.5; this.h = 31.9;
    this.health = 25; this.stompable = false;
    this.vx = 0; this.facing = 1; this.walkFrames = 4;
  }
  /** removeAllHitTestableItems: only Mario and his projectiles reach it. */
  override get collidesEnemies(): boolean { return false; }
  override get shellProof(): boolean { return true; }
  /** It hangs until Mario is 3 tiles to its left, then falls through everything. */
  protected override walk(dt: number, world: World): void {
    if (!this.falling && world.playerX > this.x - ICICLE_TRIGGER) this.falling = true;
    if (!this.falling) return;
    this.vy += ICICLE_GRAVITY * dt; this.y += this.vy * dt;
  }
  /** Bumping or breaking the brick it hangs from also drops it. */
  override onBlockHit(_world: World, block: LevelEntity): void {
    if (block.kind === 'brick' && block.col === Math.floor((this.x - TILE / 2) / TILE) && block.row === Math.round(this.y / TILE) - 2) this.falling = true;
  }
  animFrame(): number { return this.walkFrame; }
  protected onStomped(): void { /* not stompable */ }
}
