/**
 * Moving platforms (Phase 3H). AS3 source: ground/Platform.as and the `groundBelow` platform branch of main/AnimatedObject.as.
 *
 * Origin: x = horizontal centre, y = top of the hit box; the hit box is `width * 16` px wide (width is in half tiles,
 * PlatformMc frames `normal-N`) and 16 px tall. A Platform is a `Ground` (HitTester.groundHitTest): besides landing on it, bodies are
 * stopped by its sides and cannot pass through it from below.
 * Movement per `type` (level data): ConstantRise / ConstantFall (110 px/s, wrap around the stage), StepFall (225 px/s while
 * Mario stands on it), StepConstantRight (120 px/s once stepped on), WaveHorizontal (+-60 px, 1.5 rad/s), WaveVertical
 * (+-150 px, 1 rad/s). Pulleys (`Pully`) are handled by `Pulley` below.
 */
import { ActorBase, PLATFORM_HEIGHT } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { Area, Difficulty } from './levelParser.ts';
import { TILE } from './tiles.ts';

export const PLATFORM_UNIT = 16;
export { PLATFORM_HEIGHT };
const Y_SPEED = 110, FALL_SPEED = 225, CONSTANT_RIGHT_SPEED = 120;
const WAVE_SPEED = 1, WAVE_RANGE = 150, H_WAVE_SPEED = 1.5, H_WAVE_RANGE = 60;
const MIN_WIDTH = 2;
/** Pulley physics (Platform.as). */
const AY_PULLY = 200, FY_PULLY = 0.0006, VY_MAX_PULLY = 275, VY_MIN_PULLY = 20;
const AY_PULLY_FALL = 500, VY_MAX_PULLY_FALL = 350;

export type PlatformType = 'ConstantRise' | 'ConstantFall' | 'StepConstantRight' | 'WaveHorizontal' | 'WaveVertical' | 'StepFall' | 'Pully' | 'PullyFalling';

export class MovingPlatform extends ActorBase {
  readonly type = 'platform';
  platType: PlatformType;
  /** Width in half tiles (after the difficulty adjustment). */
  readonly units: number;
  /** Movement of the last `advance` (used to carry whoever stands on it). */
  dx = 0; dy = 0;
  prevTop = 0;
  private lastX = 0; private lastY = 0;
  /** Rope (pulleys): x of the rope and y of its top, for drawing. */
  ropeX = 0; ropeTop = 0; ropePink = false;
  /** Set by Mario while he stands on it (Platform.setCharOnPlat). */
  charOnPlat = false;
  private active = false;
  private angle = 0;
  private readonly cx: number; private readonly cy: number;
  private readonly stageH: number;
  /** y a ConstantFall platform reappears at / a ConstantRise one disappears above. */
  private readonly wrapTop: number;
  /** Pulley state (see Pulley). */
  pulley: Pulley | null = null;

  readonly entity: LevelEntity;

  constructor(entity: LevelEntity, difficulty: Difficulty, stageH: number, levNum = 0) {
    super();
    this.entity = entity;
    this.platType = (entity.props['type'] ?? 'StepFall') as PlatformType;
    let w = Number(entity.props['width'] ?? 2) || 2;
    if (difficulty === 'hard') w -= 2;
    this.units = Math.max(MIN_WIDTH, w);
    this.x = entity.x + TILE / 2; this.y = entity.y;
    this.cx = this.x; this.cy = this.y; this.stageH = stageH;
    // Castle levels (stage 4) wrap at 2 tiles from the top instead of just above the screen (Platform.initiate / updateGround).
    this.wrapTop = levNum === 4 ? 2 * TILE : -PLATFORM_HEIGHT;
    this.prevTop = this.y; this.lastX = this.x; this.lastY = this.y;
  }

  get width(): number { return this.units * PLATFORM_UNIT; }
  get left(): number { return this.x - this.width / 2; }
  get right(): number { return this.x + this.width / 2; }
  get top(): number { return this.y; }

  protected step(): void { /* moved by advance(), before Mario steps */ }

  /** Applies this step's own movement and records how far the platform moved (also when a pulley moved it). */
  advance(dt: number): void {
    this.prevTop = this.lastY;
    switch (this.platType) {
      case 'ConstantRise':
        this.y -= Y_SPEED * dt;
        if (this.y < this.wrapTop) { this.y = this.stageH; this.lastY = this.y; } // a respawn is not movement: dy must stay small (landing tolerance)
        break;
      case 'ConstantFall':
        this.y += Y_SPEED * dt;
        if (this.y > this.stageH) { this.y = this.wrapTop; this.lastY = this.y; }
        break;
      case 'StepConstantRight':
        if (this.charOnPlat) this.active = true;
        if (this.active) this.x += CONSTANT_RIGHT_SPEED * dt;
        break;
      case 'StepFall':
        if (this.charOnPlat) this.y += FALL_SPEED * dt;
        break;
      case 'WaveVertical':
        this.y = this.cy + Math.sin(this.angle) * WAVE_RANGE; this.angle += WAVE_SPEED * dt;
        break;
      case 'WaveHorizontal':
        this.x = this.cx + Math.sin(this.angle) * H_WAVE_RANGE; this.angle += H_WAVE_SPEED * dt;
        break;
      case 'PullyFalling':
        this.vy = Math.min(this.vy + AY_PULLY_FALL * dt, VY_MAX_PULLY_FALL);
        this.y += this.vy * dt;
        break;
      case 'Pully': break; // moved by its Pulley before this call
    }
    this.dx = this.x - this.lastX; this.dy = this.y - this.lastY;
    this.lastX = this.x; this.lastY = this.y;
    this.charOnPlat = false;
    if (this.platType === 'PullyFalling' && this.y > this.stageH + 64) this.removed = true;
  }
}

/**
 * Pair of platforms joined by a rope over two pulley wheels (Platform.updatePully / setCharOnPlat / movePartner):
 * the rider's side goes down and the partner goes up; both stop at yMin / yMax; when the rider stands on the lowest
 * platform the rope snaps and both fall (`PullyFalling`).
 */
export class Pulley {
  readonly a: MovingPlatform; readonly b: MovingPlatform; readonly yMin: number; readonly yMax: number;
  constructor(a: MovingPlatform, b: MovingPlatform, yMin: number, yMax: number) { this.a = a; this.b = b; this.yMin = yMin; this.yMax = yMax; }

  /** Moves the pair for this step; called once per pair, before the platforms' own `advance`. */
  drive(dt: number): void {
    const { a, b } = this;
    if (this.broken) return; // after the rope snaps the platforms fall on their own (PT_FALLING)
    const rider = a.charOnPlat ? a : b.charOnPlat ? b : null;
    if (rider) {
      const partner = rider === a ? b : a;
      if (rider.y >= this.yMax - 0.01) { this.snap(); return; }
      rider.vy = Math.min(rider.vy + AY_PULLY * dt, VY_MAX_PULLY);
      this.move(rider, partner, rider.vy * dt);
    } else if (a.vy !== 0) {
      a.vy *= Math.pow(FY_PULLY, dt);
      if (Math.abs(a.vy) < VY_MIN_PULLY) { a.vy = 0; b.vy = 0; return; }
      this.move(a, b, a.vy * dt);
    }
  }

  private move(self: MovingPlatform, partner: MovingPlatform, dy: number): void {
    const mid = (this.yMin + this.yMax) / 2;
    self.y += dy;
    partner.y = mid - (self.y - mid);
    partner.vy = -self.vy;
    if (self.y <= this.yMin || partner.y >= this.yMax) { self.y = this.yMin; partner.y = this.yMax; self.vy = 0; partner.vy = 0; }
    else if (self.y >= this.yMax || partner.y <= this.yMin) { self.y = this.yMax; partner.y = this.yMin; self.vy = 0; partner.vy = 0; }
  }

  /** Set when the rope snapped; `onBreak` lets the game award PULLY_FALL (1000) at the rider's position. */
  broken = false;
  onBreak: ((x: number, y: number) => void) | null = null;

  private snap(): void {
    this.broken = true;
    const r = this.a.charOnPlat ? this.a : this.b;
    this.onBreak?.(r.x, r.top - 32);
    for (const p of [this.a, this.b]) { p.platType = 'PullyFalling'; p.vy = 0; p.pulley = null; }
  }
}

/** Builds the platforms of an area and links the pulley pairs through their corner scenery (Level.as getPartnerStep1/2). */
export function buildPlatforms(entities: LevelEntity[], area: Area, difficulty: Difficulty, levNum = 0): { platforms: MovingPlatform[]; pulleys: Pulley[] } {
  const platforms: MovingPlatform[] = [];
  for (const e of entities) if (e.kind === 'platform' && !e.removed) platforms.push(new MovingPlatform(e, difficulty, area.rows * TILE, levNum));
  // Corner wheels in load order (columns left to right): a `Left` corner is paired with the next one, a `Right` with the previous one.
  const corners: { col: number; row: number; left: boolean; pink: boolean }[] = [];
  for (let c = 0; c < area.cols; c++) for (let r = 0; r < area.rows; r++) {
    for (const o of area.cells[r]![c]!) if (o.name.startsWith('pullyCorner')) corners.push({ col: c, row: r, left: o.name.includes('Left'), pink: o.name.includes('Pink') });
  }
  const pullies = platforms.filter((p) => p.platType === 'Pully');
  const info = new Map<MovingPlatform, { yMin: number; len: number; partnerCol: number }>();
  for (const p of pullies) {
    const i = corners.findIndex((k) => k.col === p.entity.col);
    const k = corners[i];
    if (!k) { p.platType = 'StepFall'; continue; }
    const yMin = (k.row + 1) * TILE;
    p.ropeX = k.col * TILE + TILE / 2; p.ropeTop = yMin; p.ropePink = k.pink;
    const partner = k.left ? corners[i + 1] : corners[i - 1];
    info.set(p, { yMin, len: p.y - yMin, partnerCol: partner ? partner.col : -1 });
  }
  const out: Pulley[] = [];
  const done = new Set<MovingPlatform>();
  for (const p of pullies) {
    const pi = info.get(p);
    if (!pi || done.has(p)) continue;
    const q = pullies.find((o) => o !== p && o.entity.col === pi.partnerCol && !done.has(o));
    const qi = q && info.get(q);
    if (!q || !qi) { p.platType = 'StepFall'; continue; }
    const pu = new Pulley(p, q, pi.yMin, pi.yMin + pi.len + qi.len);
    p.pulley = pu; q.pulley = pu; done.add(p); done.add(q); out.push(pu);
  }
  return { platforms, pulleys: out };
}

// ---- Solid sides and underside (HitTester.checkLastHitPoints: where the body was last frame picks the side) ----

/**
 * Side wall: a body with its feet at `y`, `h` tall, going from `x0` to `nx`. If it was beside a platform (as the platform was before
 * its own move) and now overlaps it, returns the x that rests against that side and which side of the body touches it.
 */
export function platformSide(platforms: readonly MovingPlatform[], x0: number, nx: number, y: number, halfW: number, h: number): { x: number; side: 'left' | 'right' } | null {
  for (const p of platforms) {
    if (y <= p.top || y - h >= p.top + PLATFORM_HEIGHT || nx + halfW <= p.left || nx - halfW >= p.right) continue;
    if (x0 + halfW <= p.left - p.dx + 1e-6) return { x: p.left - halfW, side: 'right' };
    if (x0 - halfW >= p.right - p.dx - 1e-6) return { x: p.right + halfW, side: 'left' };
  }
  return null;
}

/** Underside: the platform a head going from `prevHead` to `head` runs into (it was below it before), or null. */
export function platformCeiling(platforms: readonly MovingPlatform[], x: number, prevHead: number, head: number, halfW: number): MovingPlatform | null {
  for (const p of platforms) {
    const bottom = p.top + PLATFORM_HEIGHT;
    if (x + halfW <= p.left || x - halfW >= p.right) continue;
    if (prevHead >= bottom - p.dy - 0.01 && head < bottom && head > p.top - PLATFORM_HEIGHT) return p;
  }
  return null;
}

// ---- Springs (ground/SpringRed.as, SpringGreen.as) ----

/** Visible height (px) of the spring sprite per animation frame: its top is where Mario stands (hTop = bottom - height). */
const SPRING_HEIGHTS = [62, 46, 30, 46, 46, 46];
/** The launch happens when the animation reaches the `brownEnd` frame. */
const SPRING_END_FRAME = 4;
const SPRING_FRAME_TIME = 1 / 20; // AnimationTimers.ANIM_MIN_FAST_TMR
const DEF_SPRING_PWR = 500, BOOST_SPRING_PWR = 1000, GREEN_MARIO_BOOST = 2750;

/** What Mario needs from a spring (kept structural so Mario does not import the world). */
export interface SpringRider {
  x: number; vx: number; vy: number;
  springBoost: boolean;
  springLaunched(): void;
}

export class Spring extends ActorBase {
  readonly type = 'spring';
  readonly entity: LevelEntity;
  readonly green: boolean;
  /** Animation frame 0..5 of SpringRedMc / SpringGreenMc. */
  frame = 0;
  dx = 0; dy = 0;
  private active = false;
  private timer = 0;
  private rider: SpringRider | null = null;
  /** Mario's speed and position at the first contact (restored / held during the compression). */
  sprVX = 0; sprX = 0;
  charOnPlat = false;

  constructor(entity: LevelEntity) {
    super();
    this.entity = entity;
    this.green = entity.name === 'springGreen';
    this.x = entity.x; this.y = entity.y;
  }

  get left(): number { return this.x; }
  get right(): number { return this.x + TILE; }
  get top(): number { return this.y + TILE - (SPRING_HEIGHTS[this.frame] ?? 62); }

  /** AnimatedObject.groundBelow, spring branch: the rider is registered and the compression starts (sprBounce). */
  bounce(r: SpringRider): void {
    this.rider = r;
    this.active = true;
  }

  protected step(dt: number): void {
    if (!this.active) return;
    this.timer += dt;
    while (this.timer >= SPRING_FRAME_TIME && this.active) {
      this.timer -= SPRING_FRAME_TIME;
      this.frame++;
      if (this.frame >= SPRING_END_FRAME) this.launch();
    }
  }

  private launch(): void {
    this.active = false; this.frame = 0; this.timer = 0;
    const r = this.rider; this.rider = null;
    if (!r) return;
    r.vx = this.sprVX;
    r.vy = -(r.springBoost ? (this.green ? GREEN_MARIO_BOOST : BOOST_SPRING_PWR) : DEF_SPRING_PWR);
    r.springBoost = false;
    r.springLaunched();
  }
}
