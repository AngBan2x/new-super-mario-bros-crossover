/**
 * Fire bars and podoboos (Phase 4C): projectiles with an enemy source that hurt Mario on contact.
 * AS3 sources: projectiles/FireBar.as, projectiles/LavaFireBall.as.
 *  - FireBar: a bar of 6 (12 if "Long") fire balls 16 px apart that rotates at 106 deg/s around its tile (Left = counter-clockwise).
 *    The hit test is the bar's HRect rotated with it. It is only updated while it is near the screen (-3..+2 tiles).
 *  - Podoboo: waits below the stage (first 750 ms, then 750..2000 ms at random), jumps at 700 px/s (gravity 800, fall speed cap 400) and
 *    goes back below the stage when it falls out of it. It is flipped while falling.
 */
import { ActorBase } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import type { Box, MarioBody } from './enemies.ts';
import { SCREEN_W } from './enemies.ts';
import { TILE } from './tiles.ts';
import { timerPeriod } from './animTiming.ts';

const ROTATE_SPEED = 106; // deg/s
const BAR_STEP = 16;
const BAR_HIT_W = 10, BAR_HIT_TOP_SHORT = 75, BAR_HIT_TOP_LONG = 172, BAR_HIT_BOTTOM = 8; // HRect of FireBarMc frames 6 / 12

export abstract class Hazard extends ActorBase {
  readonly type = 'hazard';
  /** True while the hazard is being updated (near the screen). */
  active = true;
  abstract touches(b: Box): boolean;
}

/** Rotated rectangle vs axis-aligned box (separating axis test). `ang` is clockwise, in radians; the bar points up at 0 (local y grows downwards). */
function rotatedRectHits(cx: number, cy: number, ang: number, hw: number, top: number, bot: number, b: Box): boolean {
  const c = Math.cos(ang), s = Math.sin(ang);
  const world = (lx: number, ly: number): [number, number] => [cx + lx * c - ly * s, cy + lx * s + ly * c];
  const r = [world(-hw, -top), world(hw, -top), world(hw, bot), world(-hw, bot)];
  const q: [number, number][] = [[b.lft, b.top], [b.rht, b.top], [b.rht, b.bot], [b.lft, b.bot]];
  const axes: [number, number][] = [[1, 0], [0, 1], [c, s], [-s, c]];
  for (const [ax, ay] of axes) {
    const pr = r.map(([x, y]) => x * ax + y * ay), pq = q.map(([x, y]) => x * ax + y * ay);
    if (Math.max(...pr) < Math.min(...pq) || Math.max(...pq) < Math.min(...pr)) return false;
  }
  return true;
}

export class FireBar extends Hazard {
  readonly clockwise: boolean;
  readonly long: boolean;
  /** Pivot (centre of its tile) and current rotation in degrees (0 = pointing up). */
  readonly cx: number; readonly cy: number;
  angle = 0;
  constructor(cell: LevelEntity) {
    super();
    this.clockwise = cell.name.includes('Right'); this.long = cell.name.includes('Long');
    this.x = cell.x + TILE / 2; this.y = cell.y + TILE / 2; // placed at the tile's bottom, then initiate() lifts it half a tile
    this.cx = this.x; this.cy = this.y;
  }
  /** Number of fire balls. */
  get count(): number { return this.long ? 12 : 6; }
  /** Centre of fire ball `i` (0 = pivot). */
  ballAt(i: number): { x: number; y: number } {
    const a = (this.angle * Math.PI) / 180, d = i * BAR_STEP;
    return { x: this.cx + Math.sin(a) * d, y: this.cy - Math.cos(a) * d };
  }
  protected step(dt: number, world: World): void {
    const left = world.viewLeft;
    this.active = left === null || (this.cx > left - 3 * TILE && this.cx < left + SCREEN_W + 2 * TILE);
    if (!this.active) return;
    this.angle += (this.clockwise ? ROTATE_SPEED : -ROTATE_SPEED) * dt;
  }
  touches(b: Box): boolean {
    return rotatedRectHits(this.cx, this.cy, (this.angle * Math.PI) / 180, BAR_HIT_W / 2, this.long ? BAR_HIT_TOP_LONG : BAR_HIT_TOP_SHORT, BAR_HIT_BOTTOM, b);
  }
}

const WAIT_MIN = 0.75, WAIT_MAX = 2.0;

export class Podoboo extends Hazard {
  readonly halfW = 14; readonly halfH = 16;
  private wait = timerPeriod(750) / 1000;
  private rise = false;
  private defy = true;
  /** Mirrored while falling. */
  flipped = false;
  private readonly restY: number;
  /** Injected for tests: returns a value in [0,1). */
  static random: () => number = Math.random;
  constructor(cell: LevelEntity, stageBottom: number) {
    super();
    this.x = cell.x + TILE / 2;
    this.restY = stageBottom + 24; // GLOB_STG_BOT + height / 2
    this.y = this.restY;
  }
  protected step(dt: number, world: World): void {
    const left = world.viewLeft;
    this.active = left === null || (this.x > left - 2 * TILE && this.x < left + SCREEN_W + 2 * TILE);
    if (!this.active) return;
    if (this.wait >= 0) {
      this.wait -= dt;
      if (this.wait <= 0) { this.wait = -1; this.rise = true; this.flipped = false; this.defy = false; this.vy = -700; }
    }
    if (!this.defy) this.vy = Math.min(this.vy + 800 * dt, 400);
    this.y += this.vy * dt;
    if (this.vy > 0) { this.flipped = true; this.rise = false; } else this.flipped = false;
    if (this.y - this.halfH > world.area.rows * TILE && this.wait < 0 && !this.rise) {
      this.y = this.restY; this.vy = 0; this.defy = true;
      this.wait = timerPeriod((Podoboo.random() * (WAIT_MAX - WAIT_MIN) + WAIT_MIN) * 1000) / 1000;
    }
  }
  get box(): Box { return { top: this.y - this.halfH, bot: this.y + this.halfH, lft: this.x - this.halfW, rht: this.x + this.halfW }; }
  touches(b: Box): boolean { const a = this.box; return a.top <= b.bot && a.bot >= b.top && a.lft <= b.rht && a.rht >= b.lft; }
}

export function makeHazard(cell: LevelEntity, stageBottom = 15 * TILE): Hazard | null {
  if (cell.name.startsWith('fireBar')) return new FireBar(cell);
  if (cell.name === 'podoboo') return new Podoboo(cell, stageBottom);
  return null;
}

/** Hazards against Mario (Level.checkCollisions, projectiles with an enemy source). */
export function stepHazards(world: World, m: MarioBody, marioActive: boolean): void {
  if (!marioActive) return;
  const mb: Box = { top: m.y - m.hitH, bot: m.y, lft: m.x - m.hitW / 2, rht: m.x + m.hitW / 2 };
  for (const a of world.actors) if (a instanceof Hazard && !a.removed && a.active && a.touches(mb)) { m.hit(); return; }
}
