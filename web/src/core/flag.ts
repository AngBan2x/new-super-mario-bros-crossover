/**
 * Flag pole, castle flag and end-of-level sequence data (Phase 3E).
 * AS3 sources: pickups/FlagPole.as, level/Level.as (castleFlag, raiseFlag), managers/StatManager.as (time to score).
 */
import type { World } from './world.ts';
import { TILE } from './tiles.ts';

export const FLAG_DROP_SPEED = 220;
export const POLE_HEIGHT = TILE * 9.3;           // FlagPole hit rectangle height
export const POLE_HIT_WIDTH = 12;
export const FLAG_STOP_ABOVE_BASE = TILE * 1.25;  // flagStopLoc = hBot - 1.25 tiles
/** ScoreValue.FLAG_POLE_HEIGHT_1..5 with the height fractions of FlagPole.as (10/20/40/65/90 %). */
export const POLE_SCORES: readonly { frac: number; points: number }[] = [
  { frac: 0.9, points: 5000 }, { frac: 0.65, points: 2000 }, { frac: 0.4, points: 800 }, { frac: 0.2, points: 400 },
];
export const POLE_SCORE_MIN = 100;
export const FLAG_DELAY = 0.3;                    // Character.FLAG_DELAY_TMR_DUR
export const CASTLE_FLAG_SPEED = 90;              // Level.RAISE_CASTLE_FLAG_INT
export const WIN_END_DELAY = 2.0;                 // Level.WIN_END_TMR_NORMAL_DUR
export const TIME_SCORE_VALUE = 50;               // ScoreValue.TIME_REMAINING

export class FlagPole {
  /** Pole centre x and base y (top of the ground block at the bottom). */
  readonly x: number;
  readonly base: number;
  readonly top: number;
  readonly flagX: number;
  readonly flagStartY: number;
  readonly flagStopY: number;
  flagY: number;
  active = false;
  /** Flag reached the bottom. */
  done = false;
  /** Pop-up bookkeeping for the points text (mirrors the flag, FlagPole.updateStats). */
  yTop = 0;
  yBot = 0;

  constructor(x: number, base: number, flagStartY: number) {
    this.x = x; this.base = base; this.top = base - POLE_HEIGHT;
    this.flagX = x - TILE; this.flagStartY = flagStartY; this.flagY = flagStartY;
    this.flagStopY = base - FLAG_STOP_ABOVE_BASE;
  }

  /** Points for touching the pole with the middle of Mario's body at height `midY`. */
  pointsAt(midY: number): number {
    for (const s of POLE_SCORES) if (midY <= this.base - POLE_HEIGHT * s.frac) return s.points;
    return POLE_SCORE_MIN;
  }

  /** Does a body box touch the pole? */
  touches(x0: number, y0: number, x1: number, y1: number): boolean {
    return x1 > this.x - POLE_HIT_WIDTH / 2 && x0 < this.x + POLE_HIT_WIDTH / 2 && y1 > this.top && y0 < this.base;
  }

  /** Starts the flag drop; returns the points text anchor (x, y at the bottom of the pole). */
  activate(): void { this.active = true; this.yTop = this.flagY; this.yBot = this.flagStopY; }

  step(dt: number): void {
    if (!this.active || this.done) return;
    this.flagY += FLAG_DROP_SPEED * dt;
    if (this.flagY >= this.flagStopY) { this.flagY = this.flagStopY; this.done = true; }
  }

  /** The points text goes up while the flag goes down (mirror around the middle). */
  scoreTextY(): number { const mid = (this.yTop + this.yBot) / 2; return mid - (this.flagY - mid); }
}

export class CastleFlag {
  readonly x: number;
  readonly startY: number;
  readonly endY: number;
  y: number;
  raising = false;
  constructor(exitX: number, exitY: number, rebuiltRows?: number) {
    this.x = exitX - TILE;
    if (rebuiltRows === undefined) { this.startY = exitY - TILE * 4; this.endY = exitY - TILE * 4.85; }
    else {
      // Level.rebuildLevel (area visited before): y is fixed from the stage bottom instead of the exit row.
      this.startY = rebuiltRows * TILE - TILE * 7; this.endY = this.startY - TILE * 0.85;
    }
    this.y = this.startY;
  }
  step(dt: number): void { if (this.raising) { this.y = Math.max(this.endY, this.y - CASTLE_FLAG_SPEED * dt); if (this.y <= this.endY) this.raising = false; } }
}

/** Builds the pole (and castle flag) from the entities of an area; null when the area has no flag pole. */
export function buildFlag(world: World): { pole: FlagPole | null; castle: CastleFlag | null } {
  const poles = world.byKind('flagPole');
  if (!poles.length) return { pole: null, castle: null };
  const first = poles[0]!;
  const block = world.entities.find((e) => e.name === 'groundFlagPoleBlock');
  const base = block ? block.row * TILE : world.area.rows * TILE - TILE * 3; // GLOB_STG_BOT - 3 tiles
  const flag = world.entities.find((e) => e.name === 'flag');
  const pole = new FlagPole(first.col * TILE + TILE / 2, base, flag ? flag.y : base - POLE_HEIGHT + TILE / 2);
  const exit = world.byKind('levelExit')[0];
  // Level.raiseFlag: the castle flag is not raised when a big castle (scenery `castleBig`) is on screen.
  const bigCastle = world.area.cells.some((row) => row.some((cell) => cell.some((o) => o.name === 'castleBig')));
  return { pole, castle: exit && !bigCastle ? new CastleFlag(exit.x, exit.y) : null };
}
