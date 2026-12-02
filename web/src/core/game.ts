/**
 * Game = one play session of an area: world + Mario + state, advanced one fixed step at a time.
 * The scene only feeds input and draws; tests drive this class directly (no Phaser).
 */
import type { Area } from './levelParser.ts';
import { World } from './world.ts';
import { GameState, INITIAL_LIVES } from './gameState.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { processHeadHits } from './blocks.ts';
import { Pickup, pickupKindFor, PICKUP_W, PICKUP_H } from './pickups.ts';

/** StatManager.TIME_LEFT_INT: one time unit lasts 397 ms. */
export const TIME_UNIT_MS = 397;

export type Difficulty = 'easy' | 'normal' | 'hard';
/** StatManager: easy gives +100 time units. (VERY_EASY, +200, is not offered.) */
export const EXTRA_TIME: Record<Difficulty, number> = { easy: 100, normal: 0, hard: 0 };

export interface GameOptions {
  state?: GameState;
  /** Level TIME attribute (400 for most levels). */
  time?: number;
  difficulty?: Difficulty;
  /** Starting position (feet centre), usually the playerStart. */
  start?: { x: number; y: number };
}

export type DeathOutcome = 'respawn' | 'gameOver';

export class Game {
  readonly area: Area;
  world: World;
  readonly mario: Mario;
  readonly state: GameState;
  readonly difficulty: Difficulty;
  start: { x: number; y: number };
  /** True when the last death was caused by the clock. */
  timeUp = false;
  /** The clock stops when the flag is touched (Phase 3E). */
  clockRunning = true;
  private readonly levelTime: number;
  private timeAcc = 0;

  constructor(area: Area, opts: GameOptions = {}) {
    this.area = area;
    this.state = opts.state ?? new GameState();
    this.difficulty = opts.difficulty ?? 'normal';
    this.levelTime = (opts.time ?? 400) + EXTRA_TIME[this.difficulty];
    this.state.time = this.levelTime;
    this.world = new World(area, this.state);
    this.mario = new Mario(area, this.world);
    this.hookWorld();
    const ps = this.world.byKind('playerStart')[0];
    this.start = opts.start ?? (ps ? { x: ps.x + 16, y: ps.y + 32 } : { x: 48, y: 0 });
  }

  step(dt: number, input: Input): void {
    this.mario.step(dt, input);
    processHeadHits(this.world, this.mario.headHits, this.mario.x, this.mario.brickState);
    this.collect();
    // A growing/shrinking Mario freezes the rest of the world (freezeGame() in the original).
    if (this.mario.freezesWorld) return;
    this.world.update(dt);
    this.tickClock(dt);
  }

  /** 3C.4: loose coins touched by Mario. */
  private collect(): void {
    const m = this.mario;
    if (!m.alive) return;
    const n = this.world.collectCoins(m.x - m.hitW / 2, m.y - m.hitH, m.x + m.hitW / 2, m.y);
    for (let i = 0; i < n; i++) this.state.addCoin();
    if (m.phase !== 'normal') return;
    for (const a of this.world.actors) {
      if (!(a instanceof Pickup) || a.removed || a.inBox) continue;
      if (Math.abs(a.x - m.x) < (PICKUP_W + m.hitW) / 2 && a.y > m.y - m.hitH && a.y - PICKUP_H < m.y) {
        a.collect(this.world);
        if (a.kind !== 'oneUp') m.collect(a.kind);
      }
    }
  }

  private hookWorld(): void {
    this.world.itemSpawner = (item, block) => {
      const kind = pickupKindFor(item, this.mario.power === 'big');
      if (kind) this.world.add(new Pickup(kind, block));
      // Star, clock, poison mushroom, Hudson bee, atom, vine, wing: Phase 4 (the block still counts as hit).
    };
  }

  private tickClock(dt: number): void {
    if (!this.clockRunning || !this.mario.alive) return;
    this.timeAcc += dt * 1000;
    while (this.timeAcc >= TIME_UNIT_MS) {
      this.timeAcc -= TIME_UNIT_MS;
      this.state.time = Math.max(0, this.state.time - 1);
      if (this.state.time === 0) { this.timeUp = true; this.mario.die(); break; }
    }
  }

  /**
   * Called when Mario's death animation ends (`needsRespawn`): costs a life and rebuilds the level
   * (blocks and pickups come back, as the original reloads it); score and coins are kept.
   * Returns 'gameOver' when no lives are left (state is then reset to a new game).
   */
  onMarioDied(): DeathOutcome {
    this.state.loseLife();
    if (this.state.lives <= 0) {
      Object.assign(this.state, { coins: 0, score: 0, lives: INITIAL_LIVES });
      this.restart();
      return 'gameOver';
    }
    this.restart();
    return 'respawn';
  }

  /** Rebuilds the world and puts Mario at the start position with a fresh clock. */
  restart(): void {
    this.world = new World(this.area, this.state);
    this.mario.attach(this.world);
    this.hookWorld();
    this.mario.reset(this.start.x, this.start.y);
    this.state.time = this.levelTime;
    this.timeAcc = 0; this.timeUp = false; this.clockRunning = true;
  }
}
