/**
 * Piranha Plant, green and red, normal and upside down (Phase 4C).
 * AS3 source: enemies/PiranhaGreen.as (PiranhaRed only changes the proximity range).
 *
 * It lives in a pipe: "below" (hidden, 46 px lower) -> "rise" at 75 px/s -> "above" for 1 s -> "lower" -> "below" for 1 s -> ...
 * It only rises while Mario is not near its pipe (within 2 tiles horizontally, 1.4 for the red one, and below the stop height) nor standing on top of it.
 * It cannot be stomped; fireballs kill it; it ignores the terrain and the other enemies.
 */
import { damage } from './rules.ts';
import { Enemy, awardScore, SCORE_POP_OFFSET_Y, SCREEN_W, type Box } from './enemies.ts';
import { StarBurst, STAR_BURST_OFFSET, type Fireball } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { DEL, timerPeriod } from './animTiming.ts';

const PIR_HEIGHT = 46;
const RISE_SPEED = 75;
const WAIT = timerPeriod(1000) / 1000; // WAIT_TMR
const HIT_H = 38; // HRect of PiranhaGreenMc: 28 x 38 above the origin

type Phase = 'below' | 'rise' | 'above' | 'lower';

export class Piranha extends Enemy {
  readonly clip: string;
  readonly red: boolean;
  private readonly upside: boolean;
  private phase: Phase = 'below';
  private readonly outY: number; private readonly inY: number;
  private readonly dir: 1 | -1;
  private readonly stopRiseY: number;
  private readonly stopLeft: number; private readonly stopRight: number;
  private readonly pipeLeft: number; private readonly pipeRight: number;
  private readyToRise = true;
  private stopHit = false;
  private wait = -1;

  constructor(cell: LevelEntity) {
    super(cell);
    const n = cell.name;
    this.red = n.includes('Red'); this.upside = n.includes('UpsideDown');
    this.clip = this.red ? 'PiranhaRedMc' : 'PiranhaGreenMc';
    this.halfW = 14; this.h = HIT_H;
    this.health = 275; // HealthValue.PIRANHA
    this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 100;
    this.stompable = false; this.defyGrav = true; this.behindGround = true;
    this.vx = 0; this.facing = -1;
    this.outY = this.y;
    this.dir = this.upside ? -1 : 1;
    this.y += PIR_HEIGHT * this.dir; // hidden inside the pipe (upside down: above it)
    this.inY = this.y;
    this.stopRiseY = this.upside ? this.outY + TILE * 10 : this.outY - TILE * 12;
    const range = TILE * (this.red ? 1.4 : 2); // PiranhaRed.setStats
    this.stopLeft = this.x - range; this.stopRight = this.x + range;
    this.pipeLeft = this.x - TILE; this.pipeRight = this.x + TILE;
    this.animDelay = DEL.SLOW; this.walkFrames = 2;
  }

  override get untouchable(): boolean { return this.stopHit; }
  override get collidesEnemies(): boolean { return false; }
  override get upsideDown(): boolean { return this.upside; }
  override get box(): Box {
    return this.upside ? { top: this.y, bot: this.y + this.h, lft: this.x - this.halfW, rht: this.x + this.halfW }
      : { top: this.y - this.h, bot: this.y, lft: this.x - this.halfW, rht: this.x + this.halfW };
  }
  /** `open_1` / `close_1`, alternating on the animation timer (checkFrame returns to `open` after `close`). */
  animFrame(): number { return this.walkFrame; }
  protected onStomped(): void { /* Piranha.stomp: nothing */ }
  protected override bodyHeight(): number { return 0; }

  protected override step(dt: number, world: World): void {
    const left = world.viewLeft;
    this.active = left === null || (this.x > left - 2 * TILE && this.x < left + SCREEN_W + 2 * TILE);
    if (!this.active) return; // frozen (its timer stops with it)
    this.last = this.box;
    this.tickAnim(world, this.animDelay, this.walkFrames);
    this.checkState(world);
    this.y += this.vy * dt;
  }

  override update(dt: number, world: World): void {
    this.age += dt;
    if (this.wait >= 0 && this.activeNow(world)) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = -1;
        if (this.phase === 'above') { this.vy = RISE_SPEED * this.dir; this.phase = 'lower'; } else if (this.phase === 'below') this.readyToRise = true;
      }
    }
    this.step(dt, world);
  }
  private activeNow(world: World): boolean {
    const left = world.viewLeft;
    return left === null || (this.x > left - 2 * TILE && this.x < left + SCREEN_W + 2 * TILE);
  }

  private checkState(world: World): void {
    if (this.vy !== 0) {
      if (this.phase === 'rise' && (this.upside ? this.y >= this.outY : this.y <= this.outY)) {
        this.phase = 'above'; this.wait = WAIT; this.y = this.outY; this.vy = 0;
      } else if (this.phase === 'lower' && (this.upside ? this.y <= this.inY : this.y >= this.inY)) {
        this.phase = 'below'; this.stopHit = true; this.wait = WAIT; this.y = this.inY; this.vy = 0;
      }
    }
    const px = world.playerX, py = world.playerY, hw = world.playerHalfW;
    const left = world.viewLeft;
    const onScreen = left === null || (this.x > left && this.x < left + SCREEN_W);
    const near = px > this.stopLeft && px < this.stopRight && (this.upside ? py < this.stopRiseY : py > this.stopRiseY);
    if (this.readyToRise && onScreen && !near) {
      const overPipe = !this.upside && px + hw > this.pipeLeft && px - hw < this.pipeRight && py <= this.outY;
      if (!overPipe) {
        this.vy = -RISE_SPEED * this.dir;
        this.facing = px >= this.x ? 1 : -1;
        this.phase = 'rise'; this.stopHit = false; this.readyToRise = false;
      }
    }
  }

  /** Enemy.takeDamage + Piranha.die: destroyed on the spot (points and the star burst, no flip). */
  override hitByFireball(world: World, fb: Fireball): void {
    if (!this.live) return;
    this.health -= damage(1000);
    if (this.health <= 0) {
      awardScore(world, this.scoreAttack, this.x, this.box.top - SCORE_POP_OFFSET_Y + 0);
      world.add(new StarBurst(fb.x < this.x ? this.x + STAR_BURST_OFFSET : this.x - STAR_BURST_OFFSET, this.box.bot));
      this.die(world);
    }
    fb.hitEnemy();
  }
  /** PiranhaGreen.rearm: re-entering an area that was left restarts the cycle (hidden inside the pipe, ready to rise, timer reset). */
  rearm(): void {
    this.phase = 'below'; this.y = this.inY; this.vy = 0; this.readyToRise = true; this.wait = -1;
  }
  override die(world: World): void { if (this.state !== 'die') world.state.tally.defeated++; world.state.sfx.add('kickShell'); this.state = 'die'; this.removed = true; }
  override stomp(): void { /* nothing */ }
}
