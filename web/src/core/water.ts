/**
 * Water (Phase 4J): constants of Character.as / MarioBase.as, the pit vacuums of water areas (PitVacuum.as,
 * Level.setUpPitVacs) and the bubbles Mario lets out (Bubble.as).
 */
import { ActorBase } from './actors.ts';
import { TILE } from './tiles.ts';
import { DEL, timerPeriod } from './animTiming.ts';
import type { Area } from './levelParser.ts';

export const WATER_GRAVITY = 350;
/** Gravity and top fall speed of a water area while Mario's head is above the surface. */
export const SURFACE_GRAVITY = 700;
export const SURFACE_VY_MAX = 400;
export const WATER_VY_MAX = 250;
export const WATER_STROKE = 200; // JUMP_PWR_WATER
export const WATER_GROUND_VX_MAX = 90;
/** Out of the water when the top of the hit box is within two tiles of the top of the screen. */
export const SURFACE_Y = TILE * 2;
/** Character.forceNonwaterStats: after the Wing gravity is left at 1400 (not the usual 1500) until the character is rebuilt. */
export const AFTER_WING_GRAVITY = 1400;
export const PADDLE_FAST_VX = 100;
export const SWIM_FRAME_TIME = timerPeriod(DEL.MODERATE) / 1000; // SWIM_ANIM_TMR
export const STROKE_FRAMES = { fast: 8, slow: 10 } as const;

export const VAC_PULL_X = 400;
export const VAC_PULL_Y = 600;
export const AX_PIT_VACUUM = 575;
export const AX_PIT_VACUUM_SLOW = 700;

/** MarioMc label (without the size suffix) while swimming: `stroke` = seconds since the paddle (-1 = floating). */
export function swimLabel(stroke: number, fast: boolean, clock: number): string {
  if (stroke < 0) return Math.floor(clock / SWIM_FRAME_TIME) % 2 ? 'swimStillEnd' : 'swimStillStart';
  const name = fast ? 'paddleFast' : 'paddleSlow', n = fast ? STROKE_FRAMES.fast : STROKE_FRAMES.slow;
  const i = Math.min(n - 1, Math.floor(stroke / SWIM_FRAME_TIME));
  return i === 0 ? `${name}Start` : i === n - 1 ? `${name}End` : `${name}-${i + 1}`;
}

/** `dir`: horizontal pull, towards the middle of the pit (0 = the middle tile, which only pulls down). */
export interface PitVacuum { col: number; dir: -1 | 0 | 1 }

/** One vacuum per empty tile of the bottom row of a water area; contiguous tiles form one pit. */
export function pitVacuums(area: Area): PitVacuum[] {
  if (area.type !== 'water') return [];
  const row = area.cells[area.rows - 1]!;
  const out: PitVacuum[] = [];
  for (let c = 0; c < area.cols; c++) {
    if (row[c]!.length) continue;
    let end = c;
    while (end + 1 < area.cols && !row[end + 1]!.length) end++;
    const mid = (c + end) / 2;
    for (; c <= end; c++) out.push({ col: c, dir: c < mid ? 1 : c > mid ? -1 : 0 });
    c--;
  }
  return out;
}

export const BUBBLE_SPEED = 100;
export const BUBBLE_TOP = TILE * 2.4;
export const BUBBLE_DELAY_MIN = 0.5;
export const BUBBLE_DELAY_MAX = 1.5;

export class Bubble extends ActorBase {
  readonly type = 'bubble';
  constructor(x: number, y: number) { super(); this.x = x; this.y = y; this.vy = -BUBBLE_SPEED; }
  protected step(dt: number): void { this.y += this.vy * dt; if (this.y <= BUBBLE_TOP) this.removed = true; }
}
