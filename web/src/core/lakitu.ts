/**
 * Lakitu and Spiny (Phase 4D, part 3).
 * AS3 sources: enemies/Lakitu.as, enemies/Spiney.as (extends Goomba), level/LakituSpawner.as (in spawners.ts).
 */
import { active } from './rules.ts';
import { Enemy, Goomba, ACTIVE_MARGIN, SCREEN_W } from './enemies.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import type { Difficulty } from './levelParser.ts';
import { TILE } from './tiles.ts';
import { HammerBro } from './hammerBro.ts';
import { timerPeriod } from './animTiming.ts';

const MAX_SPINEYS: Record<Difficulty, number> = { easy: 2, normal: 4, hard: 6 };
const DEF_VX_MAX = 200, VX_MAX_INCREASE = 100, EXIT_SPEED = 100, AX = 200;
const THROW = timerPeriod(250) / 1000, HIDE = timerPeriod(1500) / 1000, START_FOLLOW = timerPeriod(800) / 1000;
const EDGE = TILE * 2;
const MIDDLE_Y = 240; // ScreenSize.SCREEN_HEIGHT / 2

export interface LakituHost { readonly endX: number; readonly difficulty: Difficulty }

export class Spiney extends Goomba {
  override readonly clip: string = 'SpineyMc';
  private mode: 'ball' | 'neutral' = 'neutral';
  private falling = false;
  private bounced = false;
  constructor(x: number, y: number) {
    super({ x: x - TILE / 2, y: y - TILE } as LevelEntity);
    this.x = x; this.y = y;
    this.health = 350; // HealthValue.SPINEY
    this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 100;
    this.stompable = false; this.doubleStompable = false;
    this.vyMax = 325;
    this.mode = 'ball'; this.vx = 0; this.vy = -300; // thrown by the Lakitu
    this.halfW = 14; this.h = 31.9;
    this.destroyOffScreen = true;
  }
  /** Level.as "Replace Goombas": a Spiny with no Lakitu walks from the start. */
  static walking(cell: LevelEntity): Spiney {
    const s = new Spiney(cell.x + TILE / 2, cell.y + TILE);
    s.mode = 'neutral'; s.vx = -active.walkSpeed; s.vy = 0; s.destroyOffScreen = false;
    s.updDirection();
    return s;
  }
  override animFrame(): number {
    if (this.state === 'die') return 2;
    return this.mode === 'ball' ? this.walkFrame : 2 + this.walkFrame;
  }
  protected override onStomped(): void { /* Spiney.stomp: nothing */ }
  protected override preMove(_dt: number, world: World): void {
    if (this.mode === 'ball') {
      if (this.onGround) {
        this.mode = 'neutral'; this.h = 26; this.walkFrame = 0;
        this.vx = this.x > world.playerX ? -active.walkSpeed : active.walkSpeed; this.updDirection();
      }
    } else if (!this.onGround) this.falling = true;
    else {
      if (this.falling && !this.bounced) { this.vx = this.x > world.playerX ? -active.walkSpeed : active.walkSpeed; this.updDirection(); } else this.bounced = false;
      this.falling = false;
    }
  }
  /** Spiney.gBounceHit: a hop instead of dying. */
  protected override bumpedFromBelow(_world: World, block: LevelEntity): void {
    this.vy = -350; this.gravity = 1500; this.onGround = false; this.standingOn = null; this.bounced = true;
    this.y += this.vy / 60;
    if (this.x < block.x + TILE / 2) this.vx = -this.vx;
  }
}

export class Lakitu extends Enemy {
  readonly clip = 'Lakitu';
  readonly spineys: Enemy[] = []; // SPINEY_DCT (Hammer Bros with the cheat)
  private readonly host: LakituHost;
  private hide = HIDE; private throwT = -1; private followT = -1;
  private waiting = false;
  private withinBoundaries = false;
  private followPlayer = false;
  private followDir: 'left' | 'right' | null = null;
  private frame = 0;
  constructor(world: World, host: LakituHost, middle: boolean) {
    super({ x: 0, y: 0 } as LevelEntity);
    this.host = host;
    this.halfW = 15.95; this.h = 31.9;
    this.health = 800; // HealthValue.LAKITU
    this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 800;
    this.defyGrav = true; this.vx = 0; this.vy = 0;
    this.y = middle ? MIDDLE_Y : TILE * 3;
    this.x = (world.viewLeft ?? 0) + SCREEN_W + 24; // locStgRht + width * .5
    this.facing = -1;
  }
  override get collidesEnemies(): boolean { return false; }
  protected override bodyHeight(): number { return 48; }
  /** `normal` (0) or `hide` (1, holding a Spiny). */
  animFrame(): number { return this.frame; }
  protected onStomped(world: World): void { this.die(world); world.state.sfx.delete('kickShell'); this.vx = 0; this.vy = 0; }
  get aliveSpineys(): number { return this.spineys.filter((s) => !s.removed).length; }

  protected override step(dt: number, world: World): void {
    if (this.state === 'die') { super.step(dt, world); return; }
    this.active = true; // updateOffScreen
    this.last = this.box;
    const left = world.viewLeft ?? 0, right = left + SCREEN_W;
    let vxMax = DEF_VX_MAX;
    if (world.playerX > this.host.endX) {
      this.vx = -EXIT_SPEED; this.frame = 0; // (its timers stay frozen while it leaves)
      this.x += this.vx * dt;
      if (this.x < left - ACTIVE_MARGIN) this.removed = true; // destroyOffScreen
      return;
    }
    this.runTimers(dt, world);
    if (this.withinBoundaries && this.x < left + EDGE) {
      if (world.playerVx > 0 && this.vx < world.playerVx) this.vx = world.playerVx;
      this.x = left + EDGE;
    } else if (this.withinBoundaries && this.x > right - EDGE) {
      if (world.playerVx < 0 && this.vx > world.playerVx) this.vx = world.playerVx;
      this.x = right - EDGE;
    }
    if ((this.followDir === 'left' && (world.playerRight || !world.playerLeft)) || (this.followDir === 'right' && (world.playerLeft || !world.playerRight))) this.cancelFollow();
    if (!this.withinBoundaries) { this.vx = -vxMax; if (this.x < right - EDGE) this.withinBoundaries = true; }
    if (this.followPlayer) {
      if (this.followDir === 'right') { this.vx += AX * dt; if (world.playerVx > DEF_VX_MAX - VX_MAX_INCREASE) vxMax = world.playerVx + VX_MAX_INCREASE; }
      else if (this.followDir === 'left') { this.vx -= AX * dt; if (world.playerVx < -DEF_VX_MAX + VX_MAX_INCREASE) vxMax = -(world.playerVx - VX_MAX_INCREASE); }
      else this.cancelFollow();
    } else {
      if (world.playerRight) { if (this.followT < 0) { this.followT = START_FOLLOW; this.followDir = 'right'; } }
      else if (world.playerLeft) { if (this.followT < 0) { this.followT = START_FOLLOW; this.followDir = 'left'; } }
      const dist = Math.abs(this.x - world.playerX);
      if (this.x > world.playerX) { if (dist < TILE && this.vx > 50) this.vx += AX * dt; else this.vx -= AX * dt; }
      else if (dist < TILE && this.vx < -50) this.vx -= AX * dt; else this.vx += AX * dt;
    }
    if (this.waiting && this.aliveSpineys < MAX_SPINEYS[this.host.difficulty]) this.throwSpiney(world);
    this.vx = Math.max(-vxMax, Math.min(vxMax, this.vx));
    this.x += this.vx * dt;
    this.updDirection();
  }

  private cancelFollow(): void { this.followT = -1; this.followPlayer = false; this.followDir = null; }
  private runTimers(dt: number, world: World): void {
    if (this.followT >= 0) { this.followT -= dt; if (this.followT <= 0) { this.followT = -1; this.followPlayer = true; } }
    if (this.hide >= 0) { this.hide -= dt; if (this.hide <= 0) { this.hide = -1; this.frame = 1; this.throwT = THROW; } }
    if (this.throwT >= 0) {
      this.throwT -= dt;
      if (this.throwT <= 0) { this.throwT = -1; if (this.aliveSpineys < MAX_SPINEYS[this.host.difficulty]) this.throwSpiney(world); else this.waiting = true; }
    }
  }
  private throwSpiney(world: World): void {
    const s = world.state.cheats.allHammerBros ? HammerBro.sent(world, this.x, this.y, -30, false) : new Spiney(this.x, this.y);
    world.add(s); this.spineys.push(s);
    this.frame = 0; this.waiting = false; this.hide = HIDE;
  }
}
