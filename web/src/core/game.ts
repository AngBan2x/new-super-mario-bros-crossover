/**
 * Game = one play session of an area: world + Mario + state, advanced one fixed step at a time.
 * The scene only feeds input and draws; tests drive this class directly (no Phaser).
 */
import type { Area, Difficulty } from './levelParser.ts';
import { World } from './world.ts';
import { GameState, INITIAL_LIVES } from './gameState.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { processHeadHits } from './blocks.ts';
import { Pickup, pickupKindFor, PICKUP_W, PICKUP_H } from './pickups.ts';
import { ScorePop } from './actors.ts';
import { FLAG_DROP_SPEED, FLAG_DELAY, WIN_END_DELAY, TIME_SCORE_VALUE } from './flag.ts';
import { timerPeriod } from './animTiming.ts';
import { TILE } from './tiles.ts';

/** StatManager.TIME_LEFT_INT: one time unit lasts 397 ms. */
export const TIME_UNIT_MS = 397;

export type { Difficulty };
/** StatManager: easy gives +100 time units. (VERY_EASY, +200, is not offered.) */
export const EXTRA_TIME: Record<Difficulty, number> = { easy: 100, normal: 0, hard: 0 };

export interface GameOptions {
  state?: GameState;
  /** Level TIME attribute (400 for most levels). */
  time?: number;
  difficulty?: Difficulty;
  /** Starting position (feet centre), usually the playerStart. */
  start?: { x: number; y: number };
  /** Level LOCKED_CP attribute: the halfway point only counts on easy/hard (or with `extraCheckpoints`). */
  lockedCp?: boolean;
  /** Cheats.extraCheckpoints: the halfway point always counts. */
  extraCheckpoints?: boolean;
}

/** End-of-level sequence: play -> flag (slide) -> walk (to the castle) -> timeScore -> castle (flag up) -> complete. */
export type Stage = 'play' | 'flag' | 'walk' | 'timeScore' | 'castle' | 'complete';
/** If Mario never reaches the castle door (blocked), the level is completed after this many seconds of walking. */
const WALK_TIMEOUT = 20;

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
  /** StatManager.passedHw: Mario has crossed the halfway point; kept across deaths, cleared by game over. */
  passedHw = false;
  private readonly lockedCp: boolean;
  private readonly extraCheckpoints: boolean;
  private readonly levelTime: number;
  private timeAcc = 0;
  stage: Stage = 'play';
  private stageTime = 0;
  private scoreTimer = 0;
  private holdTime = 0;

  constructor(area: Area, opts: GameOptions = {}) {
    this.area = area;
    this.state = opts.state ?? new GameState();
    this.difficulty = opts.difficulty ?? 'normal';
    this.lockedCp = opts.lockedCp ?? false;
    this.extraCheckpoints = opts.extraCheckpoints ?? false;
    this.levelTime = (opts.time ?? 400) + EXTRA_TIME[this.difficulty];
    this.state.time = this.levelTime;
    this.world = new World(area, this.state);
    this.mario = new Mario(area, this.world);
    this.hookWorld();
    const ps = this.world.byKind('playerStart')[0];
    this.start = opts.start ?? (ps ? { x: ps.x + 16, y: ps.y + 32 } : { x: 48, y: 0 });
  }

  step(dt: number, input: Input): void {
    if (this.stage !== 'play') input = this.sequenceInput();
    this.mario.step(dt, input);
    this.checkHalfway();
    processHeadHits(this.world, this.mario.headHits, this.mario.x, this.mario.brickState);
    this.collect();
    this.checkFlag();
    this.stepSequence(dt);
    // A growing/shrinking Mario freezes the rest of the world (freezeGame() in the original).
    if (this.mario.freezesWorld) return;
    this.world.update(dt);
    this.tickClock(dt);
  }

  /** Level.shouldStartAtCheckPoint: easy/hard (or the cheat) ignore LOCKED_CP; on normal a locked level restarts from the beginning. */
  get shouldStartAtCheckpoint(): boolean {
    return this.passedHw && (!this.lockedCp || this.extraCheckpoints || this.difficulty === 'hard' || this.difficulty === 'easy');
  }

  /** Halfway point (feet position): x = the object's x, y = the bottom of its tile (Level.as hwPnt). */
  get halfwayPoint(): { x: number; y: number } | null {
    const h = this.world.byKind('halfwayPoint')[0];
    return h ? { x: h.x, y: (h.row + 1) * TILE } : null;
  }

  /** Where Mario (re)appears: the halfway point if it counts, else the start. */
  get spawnPoint(): { x: number; y: number } {
    return (this.shouldStartAtCheckpoint && this.halfwayPoint) || this.start;
  }

  private checkHalfway(): void {
    if (this.passedHw || this.stage !== 'play' || !this.mario.alive) return;
    const h = this.halfwayPoint;
    if (h && this.mario.x >= h.x) this.passedHw = true;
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

  /** Touching the pole starts the end-of-level sequence (FlagPole.touchPlayer). */
  private checkFlag(): void {
    const m = this.mario, pole = this.world.pole;
    if (!pole || this.stage !== 'play' || m.phase !== 'normal') return;
    if (!pole.touches(m.x - m.hitW / 2, m.y - m.hitH, m.x + m.hitW / 2, m.y)) return;
    this.stage = 'flag'; this.stageTime = 0; this.holdTime = 0;
    this.clockRunning = false;
    const points = pole.pointsAt(m.y - m.hitH / 2);
    this.state.addPoints(points);
    pole.activate();
    const pop = new ScorePop(points, pole.x + 6, pole.scoreTextY(), true); pop.tracksFlag = true; this.world.add(pop);
    m.startFlagSlide(pole.x - 6, FLAG_DROP_SPEED);
  }

  /** Input while the sequence runs: Mario ignores the player and walks right once he lets go of the pole. */
  private sequenceInput(): Input {
    return { left: false, right: this.stage === 'walk', run: false, jump: false };
  }

  private stepSequence(dt: number): void {
    const pole = this.world.pole, m = this.mario;
    if (this.stage === 'play') return;
    this.stageTime += dt;
    pole?.step(dt);
    this.world.castle?.step(dt);
    if (this.stage === 'flag') {
      if (!pole || pole.done) {
        m.holdOnPole();
        this.holdTime += dt;
        if (this.holdTime >= FLAG_DELAY) { m.endFlagSlide(); this.stage = 'walk'; this.stageTime = 0; }
      }
    } else if (this.stage === 'walk') {
      const exit = this.world.byKind('levelExit')[0];
      const inDoor = exit ? m.x >= exit.x + TILE / 2 : false;
      if (inDoor || this.stageTime > WALK_TIMEOUT) { m.visible = false; this.stage = 'timeScore'; this.stageTime = 0; this.scoreTimer = 0; }
    } else if (this.stage === 'timeScore') {
      // StatManager.timeScoreConverterTmr: a CustomTimer of 10 ms, i.e. one frame (33 ms) per time unit.
      this.scoreTimer += dt;
      const period = timerPeriod(10) / 1000;
      while (this.scoreTimer >= period && this.state.time > 0) { this.scoreTimer -= period; this.state.time--; this.state.addPoints(TIME_SCORE_VALUE); }
      if (this.state.time <= 0) {
        this.stage = 'castle'; this.stageTime = 0;
        if (this.world.castle) this.world.castle.raising = true;
      }
    } else if (this.stage === 'castle') {
      if (!this.world.castle?.raising && this.stageTime >= WIN_END_DELAY) { this.stage = 'complete'; this.stageTime = 0; }
    }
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
      this.passedHw = false;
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
    const sp = this.spawnPoint;
    this.mario.reset(sp.x, sp.y);
    // Phase 4: Level.destroyNearbyEnemies removes enemies within 6 tiles of the halfway spawn.
    this.state.time = this.levelTime;
    this.timeAcc = 0; this.timeUp = false; this.clockRunning = true; this.stage = 'play'; this.stageTime = 0;
  }
}
