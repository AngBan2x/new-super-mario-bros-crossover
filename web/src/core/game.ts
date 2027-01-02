/**
 * Game = one play session of an area: world + Mario + state, advanced one fixed step at a time.
 * The scene only feeds input and draws; tests drive this class directly (no Phaser).
 */
import { DEFAULT_RULES, applyRules, type Rules } from './rules.ts';
import { rng } from './enemies.ts';
import { Bubble, BUBBLE_DELAY_MIN, BUBBLE_DELAY_MAX } from './water.ts';
import type { Area, Difficulty } from './levelParser.ts';
import { World } from './world.ts';
import { GameState } from './gameState.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { processHeadHits } from './blocks.ts';
import { Piranha } from './piranha.ts';
import { HammerWeapon } from './hammer.ts';
import { Vine, VINE_CLIMB_SPEED, VINE_WATCH_Y } from './vine.ts';
import { Pickup, pickupKindFor, CLOCK_TIME, type PickupKind } from './pickups.ts';
import { touchTeleporters } from './teleporters.ts';
import { ScorePop, Fireball, BrickPiece, FlyingCoin, MAX_FIREBALLS } from './actors.ts';
import { Enemy, awardScore, SCORE_POP_OFFSET_Y, stepContacts, type Box, type StompState } from './enemies.ts';
import { makeEnemy, extraPiranhas } from './enemyFactory.ts';
import { makeHazard, stepHazards, Hazard } from './hazards.ts';
import { makeSpawners } from './spawners.ts';
import { brickGround } from './cheatLevel.ts';
import type { CheatFlags } from './cheats.ts';
import { makeBillSpawner, Canon } from './hammerBro.ts';
import { makeBowser, Bowser, BowserSpark } from './bowser.ts';
import { timerPeriod } from './animTiming.ts';
import { CastleFlag, FLAG_DROP_SPEED, FLAG_DELAY, WIN_END_DELAY, TIME_SCORE_VALUE } from './flag.ts';
import { SIM_DT } from './fixedStep.ts';
import { TILE } from './tiles.ts';
import type { LevelEntity } from './levelEntities.ts';

/** StatManager.TIME_LEFT_INT: one time unit lasts 397 ms. */
export const TIME_UNIT_MS = 397;

export type { Difficulty };
/** StatManager: easy gives +100 time units. (VERY_EASY, +200, is not offered.) */
export const EXTRA_TIME: Record<Difficulty, number> = { easy: 100, normal: 0, hard: 0 };

export interface GameOptions {
  /** The switches that are on (needed before the level is built). */
  cheats?: CheatFlags;
  rules?: Rules;
  state?: GameState;
  /** Level TIME attribute (400 for most levels). */
  time?: number;
  difficulty?: Difficulty;
  /** Level id ("4-2"): the number after the dash selects castle-only behaviours (platform wrap heights). */
  levelId?: string;
  /** Starting position (feet centre), usually the playerStart. */
  start?: { x: number; y: number };
  /** Level LOCKED_CP attribute: the halfway point only counts on easy/hard (or with `extraCheckpoints`). */
  lockedCp?: boolean;
  /** Cheats.extraCheckpoints: the halfway point always counts. */
  extraCheckpoints?: boolean;
  /** All areas of the level (pipes move Mario between them); defaults to just the given area. */
  areas?: Map<string, Area>;
  /** Level MAIN_AREA / HW_AREA ids: where a (re)start without / with the halfway point begins. */
  mainArea?: string;
  hwArea?: string;
}

/** PipeTransporter hit boxes (PipeTransporterMc): vertical 18 px wide, horizontal 32 px, both one tile tall. */
const PIPE_V_HALF_W = 9, PIPE_H_HALF_W = 16;
/** Character.PIPE_LEV_TRANS_DELAY / PIT_LEV_TRANS_DELAY (ms). */
const TRANSFER_DELAY = 0.5;

/** Seconds per time unit converted to points after the flag (a 10 ms timer in the original; see PHASE3.md). */
const TIME_SCORE_PERIOD = SIM_DT;

interface Transfer { dest: string; exit: number; delay: number; frozen: boolean; pit: boolean; vine?: boolean }

/** End-of-level sequence: play -> flag (slide) -> walk (to the castle) -> timeScore -> castle (flag up) -> complete. */
/** Castle levels (no Bowser yet): 'axe' = Mario walks right on his own after the axe, 'exit' = he stopped at the exit, 'thanks' = Toad's message. */
export type Stage = 'play' | 'bridge' | 'flag' | 'walk' | 'timeScore' | 'castle' | 'complete' | 'axe' | 'exit' | 'thanks';
/** If Mario never reaches the castle door (blocked), the level is completed after this many seconds of walking. */
const WALK_TIMEOUT = 20;
const WING_TIME = 10; // Character.WING_TIMER_DURATION
const idleInput: Input = { left: false, right: false, run: false, jump: false };
/** Distance Mario still travels after the buttons are released at speed `vx` (Character: vx *= 0.075^dt until MIN_WALK_SPEED 40). */
export function castleSlide(vx: number): number { return vx > 40 ? (vx - 40) / Math.log(1 / 0.075) : 0; }
/** Character.AXE_FALL_TMR_DEL: after this, a Mario still left of the axe is moved to its right side. */
const AXE_FALL_DELAY = 0.3;
/** BowserAxe.killBridgeDur (CustomTimer ms): one bridge piece breaks per tick. */
const KILL_BRIDGE_PERIOD = 0.075;
/** BowserBridge break clip: frames 1..9 at ANIM_MIN_FAST_TMR (50 ms). */
export const BRIDGE_BREAK_FRAME = timerPeriod(50) / 1000;
export const BRIDGE_BREAK_FRAMES = 9;
/** Level.HW_ENEMY_REMOVAL_DIST: enemies this close to the halfway spawn are removed. */
const HW_ENEMY_REMOVAL_DIST = TILE * 6;
/** Level.SCREEN_UNWALKABLE_BUFFER and BOWSER_AXE_SCREEN_SCROLL_OFFSET. */
const UNWALKABLE_BUFFER = 6, AXE_SCROLL_OFFSET = 8;
const AXE_WALK_SPEED = 175; // vx = vxMax (walk) when the axe is grabbed
/** ScreenManager.ADD_TXT_TMR_DUR: delay between "Thank you" and the princess line. */
export const THANKS_LINE_DELAY = 1.5;
/** Level.WIN_END_TMR_DUNGEON_DUR: the second line stays this long before the level ends. */
const THANKS_END_DELAY = 3.5;
/** StatManager.SECONDS_LEFT_START_TIME. */
const HURRY_AT = 99, SCREEN_W = 512;
/** Character.MUSIC_DEL_TMR_DUR; the level does not end before the song does (WIN_SONG_DUR + Level.WIN_MUSIC_TAIL). */
const WIN_SONG_DELAY = 0.25, WIN_SONG_DUR = 5.4, WIN_MUSIC_TAIL = 1;

export type DeathOutcome = 'respawn' | 'gameOver';

export class Game {
  area: Area;
  areaId: string;
  world: World;
  private readonly areas: Map<string, Area>;
  readonly mainArea: string;
  private readonly hwArea: string;
  /** Worlds of the areas already visited, so broken bricks, coins, etc. persist when coming back (areaStatsArr). */
  private readonly worlds = new Map<string, World>();
  private transfer: Transfer | null = null;
  /** Set when a pipe leads to another level (e.g. warp "2-1"): the scene loads it with the carried state. */
  warpTo: string | null = null;
  /** Character.numContStomps / stompedEnemyThisCycle. */
  private readonly stomps: StompState = { streak: 0, thisCycle: false };
  /** Called after Mario moved to another area (the scene rebuilds its view). */
  onAreaChange?: () => void;
  /** Mario was moved by a teleporter: the view must jump to him. */
  onTeleport?: () => void;
  readonly mario: Mario;
  readonly state: GameState;
  readonly difficulty: Difficulty;
  start: { x: number; y: number };
  /** True when the last death was caused by the clock. */
  timeUp = false;
  /** The clock stops when the flag is touched (Phase 3E). */
  clockRunning = true;
  /** Music state: seconds since the time ran short (-1 before), whether Bowser has been on screen, course clear song timer. */
  hurryTime = -1;
  bossSeen = false;
  private winSongTime = -1;
  get winSong(): boolean { return this.winSongTime >= WIN_SONG_DELAY; }
  get finalBoss(): boolean { return this.worldNum === 8 || this.worldNum === 13; }
  /** StatManager.passedHw: Mario has crossed the halfway point; kept across deaths, cleared by game over. */
  passedHw = false;
  /** Number after the dash of the level id (4 = castle). */
  private readonly levNum: number;
  private readonly worldNum: number;
  private readonly lockedCp: boolean;
  private readonly extraCheckpointsOpt: boolean;
  /** Seconds the level starts with (difficulty bonus included). */
  readonly levelTime: number;
  private timeAcc = 0;
  stage: Stage = 'play';
  private stageTime = 0;
  private scoreTimer = 0;
  private holdTime = 0;
  private axeTime = 0;
  private axeFallDone = false;
  /** Seconds since Toad's message started (the scene shows the lines by time). */
  get thanksTime(): number { return this.stage === 'thanks' ? this.stageTime : -1; }

  readonly rules: Rules;

  constructor(area: Area, opts: GameOptions = {}) {
    this.area = area;
    this.rules = opts.rules ?? DEFAULT_RULES;
    applyRules(this.rules); // before any enemy exists
    this.state = opts.state ?? new GameState(this.rules.lives);
    this.difficulty = opts.difficulty ?? 'normal';
    this.levNum = Number(opts.levelId?.split('-')[1] ?? 0) || 0;
    this.worldNum = Number(opts.levelId?.split('-')[0] ?? 1) || 1;
    this.lockedCp = opts.lockedCp ?? false;
    this.extraCheckpointsOpt = opts.extraCheckpoints ?? false;
    this.levelTime = (opts.time ?? 400) + EXTRA_TIME[this.difficulty];
    this.state.time = this.levelTime;
    this.areas = opts.areas ?? new Map([[area.id, area]]);
    this.mainArea = opts.mainArea ?? area.id;
    this.hwArea = opts.hwArea ?? this.mainArea;
    this.areaId = area.id;
    if (opts.cheats) this.state.cheats = opts.cheats;
    this.area = area = this.built(area);
    this.world = new World(area, this.state);
    this.worlds.set(area.id, this.world);
    this.mario = new Mario(area, this.world);
    this.mario.whenHit = this.rules.whenHit;
    this.hookWorld(this.world);
    const ps = this.world.byKind('playerStart')[0];
    this.start = opts.start ?? (ps ? { x: ps.x + 16, y: ps.y + 32 } : { x: 48, y: 0 });
  }

  /** Level.checkCollisions: invisible wall just inside the right end of the scroll, which is the axe while it is there. */
  private rightWall(): number {
    const axe = this.world.byKind('axe')[0]; // removed when grabbed
    return (axe ? axe.x + TILE + AXE_SCROLL_OFFSET : this.world.area.cols * TILE) - UNWALKABLE_BUFFER;
  }

  step(dt: number, input: Input): void {
    if (this.stage !== 'play') input = this.sequenceInput();
    this.tryFire(input);
    this.mario.wallRight = this.rightWall();
    this.world.waterLevel = this.mario.waterLevel;
    if (!this.transfer?.frozen && !this.mario.freezesWorld) this.world.advancePlatforms(dt);
    const m0 = this.mario, last: Box = { top: m0.y - m0.hitH, bot: m0.y, lft: m0.x - m0.hitW / 2, rht: m0.x + m0.hitW / 2 };
    this.stomps.thisCycle = false;
    if (this.vineMode) input = this.vineInput(input);
    if (!this.transfer?.frozen && this.stage !== 'bridge') this.mario.step(dt, input); // freezePlayer: stopUpdate
    this.checkVinePosition();
    this.bouncePit();
    this.stepVines();
    for (const b of this.world.bridgeBreaks) b.t += dt;
    while (this.world.bridgeBreaks.length && this.world.bridgeBreaks[0]!.t >= BRIDGE_BREAK_FRAMES * BRIDGE_BREAK_FRAME) this.world.bridgeBreaks.shift();
    if (m0.onGround && !m0.onSpring) this.stomps.streak = 0; // Character.groundBelow
    this.stepTransfer(dt, input);
    // After the transfer so that a freshly entered area already knows where Mario is (the Piranha must not rise on top of him).
    this.world.playerX = m0.x; this.world.playerY = m0.y; this.world.playerVx = m0.vx; this.world.playerLeft = input.left; this.world.playerRight = input.right; this.world.playerHalfW = m0.hitW / 2;
    this.checkHalfway();
    processHeadHits(this.world, this.mario.headHits, this.mario.x, this.mario.brickState);
    const frozenBefore = this.mario.freezesWorld;
    this.collect();
    // The original runs every hit test of a frame before freezeGame(): a power-up taken in this step must not put off
    // Mario's other contacts, or a stomp made at the same time turns into damage once he has grown.
    const pickedUp = !frozenBefore && this.mario.freezesWorld;
    this.checkTeleporters();
    this.checkFlag();
    this.checkAxe();
    this.stepSequence(dt);
    // A growing/shrinking Mario freezes the rest of the world (freezeGame() in the original).
    if (this.mario.freezesWorld && !pickedUp) return;
    this.world.update(dt);
    this.stepMusicState(dt);
    // Level.checkCollisions: enemies against fireballs, Mario and each other (only while the game is being played).
    stepContacts(this.world, this.mario, last, this.stomps, this.stage === 'play' && (this.mario.phase === 'normal' || pickedUp) && !this.inTransit);
    stepHazards(this.world, this.mario, this.stage === 'play' && this.mario.phase === 'normal' && !this.inTransit);
    this.tickClock(dt);
  }

  get extraCheckpoints(): boolean { return this.extraCheckpointsOpt || this.state.cheats.extraCheckpoints === true; }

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
    if (this.shouldStartAtCheckpoint && this.halfwayPoint) return this.halfwayPoint;
    if (this.areaId === this.mainArea) return this.start;
    const ps = this.world.byKind('playerStart')[0];
    return ps ? { x: ps.x + TILE / 2, y: ps.y + TILE } : this.start;
  }

  private checkHalfway(): void {
    if (this.passedHw || this.stage !== 'play' || !this.mario.alive) return;
    const h = this.halfwayPoint;
    if (h && this.mario.x >= h.x) this.passedHw = true;
  }

  /** Left edge of the visible area, set by the scene (Level.AO_STG_DCT = objects on stage). */
  viewLeft = 0;

  private onScreen(x: number): boolean {
    return x >= this.viewLeft - 16 && x <= this.viewLeft + 512 + 16;
  }

  /**
   * Level.destroyAllEnemiesAndProjectilesOnScreen (flag pole touch): they vanish, without score or death animation.
   * The hammer and Mario's fireballs are projectiles in the original, and so is everything else listed here.
   */
  private destroyEnemiesAndProjectiles(): void {
    for (const a of this.world.actors) {
      if (!(a instanceof Enemy || a instanceof Hazard || a instanceof Fireball || a instanceof HammerWeapon || a instanceof BrickPiece || a instanceof Bubble || a instanceof FlyingCoin || a instanceof BowserSpark)) continue;
      if (this.onScreen(a.x)) a.removed = true;
    }
  }

  /** Level.killAllEnemiesOnScreen (Atom): each living enemy on screen gives its star score and dies (no star burst). */
  killAllEnemiesOnScreen(): void {
    for (const a of [...this.world.actors]) {
      if (!(a instanceof Enemy) || !a.live || !this.onScreen(a.x)) continue;
      awardScore(this.world, a.scoreStar, a.x, a.y - a.h - SCORE_POP_OFFSET_Y);
      a.die(this.world);
    }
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
      if (Math.abs(a.x - m.x) < (a.w + m.hitW) / 2 && a.y > m.y - m.hitH && a.y - a.h < m.y) {
        a.collect(this.world);
        if (a.kind === 'poison') m.hit();
        else if (a.kind === 'clock') this.state.time += CLOCK_TIME;
        else if (a.kind === 'atom') this.killAllEnemiesOnScreen();
        else if (a.kind === 'hammer') { if (this.hammer) this.hammer.removed = true; this.hammer = new HammerWeapon(m); this.world.add(this.hammer); }
        else if (a.kind === 'wing') { this.wingTime = WING_TIME; this.mario.forceWater(); } // Character.hitPickup WING: forceWaterLevel for WING_TIMER_DURATION
        else if (a.kind === 'mushroom' || a.kind === 'fireFlower' || a.kind === 'star' || a.kind === 'rabbit') m.collect(a.kind);
      }
    }
  }

  private hookWorld(world: World): void {
    world.initPlatforms(this.difficulty, this.levNum);
    world.onPulleyBreak = (x, y) => { this.state.addPoints(1000); world.add(new ScorePop(1000, x, y, true)); };
    for (const e of world.entities) { const en = makeEnemy(e, world.area.type, this.rules, this.state.cheats.allHammerBros) ?? makeHazard(e, world.area.rows * TILE); if (en) world.add(en); }
    for (const p of extraPiranhas(world.entities, this.rules, this.state.cheats.allHammerBros)) world.add(p);
    for (const e of world.entities) if (e.name === 'enemyBowser' || e.name === 'enemyBowserFake') world.add(makeBowser(e, world.entities, this.worldNum));
    for (const sp of makeSpawners(world.entities, this.difficulty)) world.add(sp);
    for (const e of world.entities) if (e.name === 'groundBillBlasterTop') world.add(new Canon(e.col, e.row));
    for (const e of world.entities) if (e.kind === 'vineStart') world.add(new Vine(e.x + TILE / 2, world.area.rows * TILE, '', false));
    const bills = makeBillSpawner(world.entities); if (bills) world.add(bills);
    world.itemSpawner = (item, block) => {
      const kind = pickupKindFor(item, this.mario.power === 'big');
      if (kind) { world.add(new Pickup(kind, block)); this.state.sfx.add('itemAppear'); }
      else if (item === 'Vine') { world.add(new Vine(block.x, block.y, block.pTransDest ?? '', true)); this.state.sfx.add('vine'); }
      // Star, clock, poison mushroom, Hudson bee, atom, vine, wing: Phase 4 (the block still counts as hit).
    };
  }

  /** Character.checkStgPos with the bouncy pits cheat: the bottom of the screen throws him back up (not where a pit leads somewhere). */
  private bouncePit(): void {
    const m = this.mario, floor = this.world.area.rows * TILE;
    if (!this.state.cheats.bouncyPits || !m.alive || this.inTransit || m.y <= floor || m.vy < 0) return;
    if (this.world.byKind('pipe').some((e) => e.name === 'pitTransferStart')) return;
    m.y = floor; m.bouncePit();
  }

  private checkTeleporters(): void {
    const m = this.mario;
    if (!this.world.teleporters.length || m.phase !== 'normal' || this.stage !== 'play') return;
    const off = touchTeleporters(this.world.teleporters, m.x - m.hitW / 2, m.y - m.hitH, m.x + m.hitW / 2, m.y);
    if (off === null) return;
    m.x += off;
    this.onTeleport?.();
  }

  /** Touching the pole starts the end-of-level sequence (FlagPole.touchPlayer). */
  private checkFlag(): void {
    const m = this.mario, pole = this.world.pole;
    if (!pole || this.stage !== 'play' || m.phase !== 'normal') return;
    if (!pole.touches(m.x - m.hitW / 2, m.y - m.hitH, m.x + m.hitW / 2, m.y)) return;
    this.stage = 'flag'; this.stageTime = 0; this.holdTime = 0;
    this.clockRunning = false;
    this.state.sfx.add('flagPole');
    this.destroyEnemiesAndProjectiles();
    const points = pole.pointsAt(m.y - m.hitH / 2);
    this.state.addPoints(points);
    pole.activate();
    const pop = new ScorePop(points, pole.x + 6, pole.scoreTextY(), true); pop.tracksFlag = true; this.world.add(pop);
    m.startFlagSlide(pole.x, FLAG_DROP_SPEED); // MarioBase.slideDownFlagPole: nx = flagPole.hMidX (Character alone used hLft)
  }

  /**
   * BowserAxe.touchPlayer without Bowser (the bridge does not fall): stop the clock, Mario walks right by himself
   * (Character.getAxe: vx = vxMax + right pressed) until he reaches the level exit.
   */
  private checkAxe(): void {
    const m = this.mario;
    if (this.stage !== 'play' || m.phase !== 'normal' || !m.alive) return;
    const axe = this.world.byKind('axe')[0];
    if (!axe) return;
    const hw = m.hitW / 2;
    if (m.x + hw <= axe.x || m.x - hw >= axe.x + TILE || m.y <= axe.y || m.y - m.hitH >= axe.y + TILE) return;
    this.clockRunning = false;
    const bowser = this.world.actors.find((x): x is Bowser => x instanceof Bowser && !x.removed && !x.dying);
    const pieces = this.world.entities.filter((e) => e.name === 'bowserBridge' && !e.removed);
    if (!bowser || !pieces.length) { this.grabAxe(axe); return; }
    // BowserAxe.touchPlayer with a live Bowser: Mario freezes, the chain disappears and the bridge breaks from the axe side, one piece per tick.
    this.world.axeTouched = axe;
    for (const c of this.world.entities) if (c.name === 'bridgeChain') this.world.remove(c);
    this.bridgePieces = pieces.sort((p, q) => q.x - p.x);
    this.bridgeBowser = bowser; bowser.breakBridgeStart();
    this.bridgeT = 0; this.stage = 'bridge'; this.stageTime = 0;
    m.vx = 0;
  }

  private bridgePieces: LevelEntity[] = [];
  private bridgeBowser: Bowser | null = null;
  private bridgeT = 0;

  /** Character.getAxe: Mario walks right on his own to the level exit. */
  private grabAxe(axe: LevelEntity): void {
    const m = this.mario;
    this.axeSpot = { x: axe.x, y: axe.y };
    this.world.remove(axe);
    this.stage = 'axe'; this.stageTime = 0; this.axeTime = 0; this.axeFallDone = false;
    m.vx = AXE_WALK_SPEED; m.facing = 1;
  }

  /** Input while the sequence runs: Mario ignores the player and walks right once he lets go of the pole. */
  private sequenceInput(): Input {
    return { left: false, right: this.stage === 'walk' || this.stage === 'axe', run: false, jump: false };
  }

  private stepSequence(dt: number): void {
    const pole = this.world.pole, m = this.mario;
    if (this.stage === 'play') return;
    this.stageTime += dt;
    if (this.winSongTime >= 0) this.winSongTime += dt;
    pole?.step(dt);
    this.world.castle?.step(dt);
    if (this.stage === 'bridge') {
      this.bridgeT += dt;
      while (this.bridgeT >= KILL_BRIDGE_PERIOD && this.bridgePieces.length) {
        this.bridgeT -= KILL_BRIDGE_PERIOD;
        const piece = this.bridgePieces.shift()!;
        this.world.remove(piece);
        this.world.bridgeBreaks.push({ x: piece.x, y: piece.y, t: 0 });
        this.state.sfx.add('bridgeBreak');
        this.bridgeBowser?.breakBridgeInc();
        if (!this.bridgePieces.length) {
          // killBridgeTmrCompLsr: Bowser falls, Mario is released and picks the axe.
          this.bridgeBowser?.breakBridgeEnd();
          this.state.sfx.add('bowserFall');
          const axe = this.world.axeTouched;
          this.world.axeTouched = null;
          if (axe) this.grabAxe(axe);
        }
      }
      return;
    }
    if (this.stage === 'flag') {
      if (!pole || pole.done) {
        m.holdOnPole();
        this.holdTime += dt;
        if (this.holdTime >= FLAG_DELAY) { m.endFlagSlide(); this.stage = 'walk'; this.stageTime = 0; this.winSongTime = 0; }
      }
    } else if (this.stage === 'walk') {
      const exit = this.world.byKind('levelExit')[0];
      // LevelExit's hit box is the whole 32 px cell (HRect 4x scale centred on the cell), so touching it with Mario's front edge is enough.
      const inDoor = exit ? m.x + m.hitW / 2 >= exit.x : false;
      if (inDoor || this.stageTime > WALK_TIMEOUT) {
        // Character.touchLevelExit (flag pole levels): hidden and stopped dead (vx = vy = 0, stopUpdate), no sliding.
        m.visible = false; m.vx = 0; m.vy = 0; this.stageTime = 0; this.scoreTimer = 0;
        // StatManager.convertTimeToScore: with infinite time nothing is counted, the castle flag goes up at once.
        if (this.state.cheats.infiniteTime) this.raiseCastleFlag(); else this.stage = 'timeScore';
      }
    } else if (this.stage === 'axe') {
      this.axeTime += dt;
      const axeSpot = this.axeSpot;
      // Character.axeFallTmrHandler: a Mario still left of the axe is put on its right side.
      if (!this.axeFallDone && this.axeTime >= AXE_FALL_DELAY) {
        this.axeFallDone = true;
        if (axeSpot && m.x + m.hitW / 2 < axeSpot.x) m.relocate(axeSpot.x + TILE, axeSpot.y + TILE);
      }
      const exit = this.world.byKind('levelExit')[0];
      // The original Mario comes to rest on the exit cell's left edge (measured on 1-4: centre 4864.7 vs exit.x 4864), not past it:
      // release when the friction slide (vx *= FX_WALK^t down to MIN_WALK_SPEED) would end exactly there.
      if ((exit && m.x + castleSlide(m.vx) >= exit.x) || this.stageTime > WALK_TIMEOUT) { this.stage = 'exit'; this.stageTime = 0; }
    } else if (this.stage === 'exit') {
      // Character.touchLevelExit (castle): buttons released, Mario is visible and slows down to a stop.
      if ((m.vx === 0 && (this.exitCameraDone || this.stageTime > 6)) || this.stageTime > 6) { m.vx = 0; this.stage = 'thanks'; this.stageTime = 0; }
    } else if (this.stage === 'thanks') {
      if (this.stageTime >= THANKS_LINE_DELAY + THANKS_END_DELAY) { this.stage = 'complete'; this.stageTime = 0; }
    } else if (this.stage === 'timeScore') {
      // StatManager.timeScoreConverterTmr: a 10 ms timer; faster than one frame, so one time unit per simulation step.
      this.scoreTimer += dt;
      const period = TIME_SCORE_PERIOD;
      while (this.scoreTimer >= period && this.state.time > 0) { this.scoreTimer -= period; this.state.time--; this.state.addPoints(TIME_SCORE_VALUE); }
      if (this.state.time <= 0) this.raiseCastleFlag();
    } else if (this.stage === 'castle') {
      if (!this.world.castle?.raising && this.stageTime >= WIN_END_DELAY && this.winSongTime >= WIN_SONG_DELAY + WIN_SONG_DUR + WIN_MUSIC_TAIL) { this.stage = 'complete'; this.stageTime = 0; }
    }
  }

  /** Level.raiseFlag: the last stage of a flag pole level. */
  private raiseCastleFlag(): void {
    this.stage = 'castle'; this.stageTime = 0;
    if (this.world.castle) this.world.castle.raising = true;
  }

  /** Where the axe was (it is removed when grabbed). */
  /** Set by the scene: the camera finished sliding back at the exit (Level.keepPlayerOnRight ends). Without a scene there is nothing to wait for. */
  exitCameraDone = true;
  private axeSpot: { x: number; y: number } | null = null;
  /** The axe was touched (Level.keepPlayerOnRight) and where it was. */
  get axeGrabbedAt(): { x: number; y: number } | null { return this.axeSpot; }

  private prevRun = false;
  /** MarioBase.pressAtkBtn: with the fire flower the run/attack button throws a fireball (max 2 on screen, not while crouching). */
  private tryFire(input: Input): void {
    const pressed = input.run && !this.prevRun;
    this.prevRun = input.run;
    const m = this.mario;
    if (!pressed || !m.fire || !m.alive || m.phase !== 'normal' || m.crouching || this.stage !== 'play' || this.transfer) return;
    let n = 0;
    for (const a of this.world.actors) if (a instanceof Fireball && !a.removed) n++;
    if (n < MAX_FIREBALLS) { this.world.add(new Fireball(m.x, m.y, m.facing)); this.state.sfx.add('fireball'); m.shoot(); }
  }

  /** True while Mario is in a pipe or waiting to change area (StatManager.stopTimeLeft). */
  get inTransit(): boolean { return this.transfer !== null || this.mario.phase === 'pipe' || this.vineMode?.watch === true; }

  // ---- Vines (Character.getOnVine / checkVinePosition / checkVineBtns, Level watch mode) ----
  /** Mario is on `vine`; `watch` = GS_WATCH (input ignored, he climbs by himself); `exit` = left/right was released so he may let go; `waiting` = arriving, the vine is still growing. */
  private vineMode: { vine: Vine; watch: boolean; exit: boolean; waiting: boolean; prevL: boolean; prevR: boolean } | null = null;
  get onVine(): boolean { return this.vineMode !== null; }
  private pendingVineArrival = false;

  private getOnVine(v: Vine, waiting = false): void {
    const m = this.mario;
    m.startVine(v.x, m.y);
    if (m.y - m.hitH <= v.top) m.y = v.top + m.hitH;
    this.vineMode = { vine: v, watch: waiting, exit: false, waiting, prevL: false, prevR: false };
  }

  /** Vine contact (Character.hitPickup VINE): only when his feet are at or above the vine's start. */
  private stepVines(): void {
    const m = this.mario;
    if (this.vineMode || m.phase !== 'normal' || !m.alive || this.transfer || this.stage !== 'play') return;
    for (const a of this.world.actors) {
      if (!(a instanceof Vine) || !a.fromBlock) continue;
      const hw = m.hitW / 2;
      if (m.x + hw > a.left && m.x - hw < a.right && m.y - m.hitH < a.bottom && m.y > a.top && m.y <= a.yStart) { this.getOnVine(a); return; }
    }
  }

  /** Character.checkVineBtns + movePlayer (leave with left/right once released) before Mario moves. Returns the input Mario sees. */
  private vineInput(input: Input): Input {
    const vm = this.vineMode!, m = this.mario;
    if (m.phase !== 'vine') { this.vineMode = null; return input; }
    if (vm.waiting) { m.vy = 0; return idleInput; }
    if (vm.watch) { m.vy = -VINE_CLIMB_SPEED; return idleInput; }
    if ((vm.prevL && !input.left) || (vm.prevR && !input.right)) vm.exit = true;
    vm.prevL = input.left; vm.prevR = input.right;
    if ((input.right && !input.left) || (input.left && !input.right)) {
      if (vm.exit) { this.getOffVine(input.left ? -1 : 1); return input; }
      // not yet released since he grabbed it: left/right do nothing
    }
    m.vy = input.up ? -VINE_CLIMB_SPEED : input.down ? VINE_CLIMB_SPEED : 0;
    return idleInput;
  }

  private getOffVine(dir: -1 | 1): void {
    const vm = this.vineMode!, m = this.mario, v = vm.vine;
    m.x = dir < 0 ? v.left - m.hitW / 2 : v.right + m.hitW / 2;
    m.facing = dir;
    m.endVine();
    this.vineMode = null;
  }

  /** Character.checkVinePosition, run after Mario moved. */
  private checkVinePosition(): void {
    const vm = this.vineMode; if (!vm || this.transfer) return;
    const m = this.mario, v = vm.vine, stgBot = this.area.rows * TILE;
    if (m.phase !== 'vine') { this.vineMode = null; return; }
    if (vm.waiting) {
      if (!v.growing) { vm.waiting = false; m.visible = true; } // Vine.exitBrickEnd -> climbVineStarter
      return;
    }
    const top = m.y - m.hitH;
    if (top < VINE_WATCH_Y && !vm.watch) { vm.watch = true; }
    else if (!vm.watch && m.y >= stgBot - TILE * 2) { m.y = stgBot - TILE * 2; if (m.vy > 0) m.vy = 0; }
    else if (m.y < 0) {
      if (v.dest.length) this.transfer = { dest: v.dest, exit: 0, delay: 0, frozen: true, pit: false, vine: true };
    } else if (top <= v.top) {
      if (top > 0) { m.y = v.top + m.hitH; if (m.vy < 0) m.vy = 0; }
      if (vm.watch && top > VINE_WATCH_Y) { // arrived at the top of the destination vine: step off to the right and give control back
        m.x = v.right + m.hitW / 2 + 5; m.facing = 1; m.endVine(); this.vineMode = null;
      }
    }
  }

  /** The destination area has a vine that grows from the bottom: Mario waits (hidden) below the stage and then climbs it automatically. */
  private startVineArrival(): void {
    const v = this.world.actors.find((a): a is Vine => a instanceof Vine && !a.fromBlock);
    if (!v) return;
    const m = this.mario;
    m.relocate(v.x, this.area.rows * TILE + m.hitH);
    m.visible = !v.growing;
    this.getOnVine(v, v.growing);
    this.vineMode!.watch = true;
    m.y = this.area.rows * TILE + m.hitH; // Character.climbVineStarter: feet at GLOB_STG_BOT + height (just below the screen)
  }

  /** Pipe zone of a PipeTransporter entity: it sits on the tile cell, centred on the cell (+ shiftRight). */
  private zone(e: LevelEntity, halfW: number): { left: number; right: number; top: number; bottom: number } {
    const cx = e.x + TILE / 2, bottom = e.y + TILE;
    return { left: cx - halfW, right: cx + halfW, top: bottom - TILE, bottom };
  }

  /** Enter a pipe with down (vertical, on top of it) / right (horizontal, standing at its mouth), or fall into a transfer pit. */
  private stepTransfer(dt: number, input: Input): void {
    const m = this.mario;
    if (this.transfer) {
      const t = this.transfer;
      if (!t.frozen && m.phase === 'pipe' && m.pipeDone) { t.frozen = true; m.visible = false; }
      if (t.frozen) { t.delay += dt; if (t.delay >= TRANSFER_DELAY) this.performTransfer(t); }
      return;
    }
    if (m.phase === 'pipe' || this.stage !== 'play' || !m.alive) return;
    if (m.phase === 'normal' && m.onGround) {
      for (const e of this.world.byKind('pipe')) {
        const vert = e.name.endsWith('Vert'), horz = e.name.endsWith('Horz');
        if (!vert && !horz) continue;
        const z = this.zone(e, vert ? PIPE_V_HALF_W : PIPE_H_HALF_W), hw = m.hitW / 2;
        // 1 px of tolerance: Mario standing on / against the pipe only touches its box.
        const touching = m.x + hw >= z.left - 1 && m.x - hw <= z.right + 1 && m.y >= z.top - 1 && m.y - m.hitH <= z.bottom + 1;
        if (!touching) continue;
        if (vert && m.x >= z.left && m.x <= z.right && input.down) m.startPipe('enterV');
        else if (horz && input.right) m.startPipe('enterH');
        else continue;
        this.transfer = { dest: e.pTransDest ?? '0', exit: e.number ?? 0, delay: 0, frozen: false, pit: false };
        return;
      }
    }
    // A pit that leads to another area (pitTransferStart) instead of killing Mario.
    const pit = this.world.byKind('pipe').find((e) => e.name === 'pitTransferStart');
    if (pit && m.phase === 'normal' && m.y - m.hitH >= this.area.rows * TILE) {
      this.transfer = { dest: pit.pTransDest ?? '0', exit: -1, delay: 0, frozen: true, pit: true };
    }
  }

  private performTransfer(t: Transfer): void {
    this.transfer = null;
    if (t.dest.length > 1) { this.warpTo = t.dest; this.transfer = { ...t, delay: -1e9 }; return; } // another level: the scene takes over
    const id = t.dest === '0' ? this.areaId : t.dest;
    if (!this.areas.has(id)) { this.mario.relocate(this.mario.x, this.mario.y); return; }
    this.pendingVineArrival = t.vine === true;
    this.changeArea(id, t.exit);
  }

  /** Level.loadArea: swaps the area (keeping each visited area's world) and places Mario at the matching exit. */
  /** Areas Mario has left at least once (re-entering them rebuilds the level in the original). */
  private leftAreas = new Set<string>();

  changeArea(id: string, exit: number): void {
    this.worlds.set(this.areaId, this.world);
    if (id !== this.areaId) this.leftAreas.add(this.areaId);
    let world = this.worlds.get(id);
    const area = world?.area ?? this.built(this.areas.get(id)!);
    if (!world) { world = new World(area, this.state); this.hookWorld(world); this.worlds.set(id, world); }
    else if (this.leftAreas.has(id)) {
      for (const a of world.actors) if (a instanceof Piranha) a.rearm(); // AnimatedObject.rearm in Level.rebuildLevel
    }
    if (world.castle && this.leftAreas.has(id)) {
      // Level.rebuildLevel: an area that was left before is rebuilt, which places the castle flag differently.
      const ex = world.byKind('levelExit')[0];
      if (ex) world.castle = new CastleFlag(ex.x, ex.y, area.rows);
    }
    this.area = area; this.areaId = id; this.world = world;
    this.wingTime = 0; // a new area rebuilds the character (and its Wing timer)
    this.mario.attach(world, area);
    this.mario.wallX = null; // the camera-following wall belongs to the old area; the scene sets the new one from onAreaChange
    const m = this.mario;
    const end = exit !== 0 ? world.byKind('pipe').find((e) => (exit > 0 ? e.name.endsWith('End') && e.number === exit : e.name === 'pitTransferEnd')) : undefined;
    const ps = world.byKind('playerStart')[0];
    if (end && exit > 0) {
      const top = end.y; // pipe mouth
      m.relocate(end.x + TILE / 2, top + m.hitH);
      m.startPipe('exitV', top);
    } else if (end) m.relocate(end.x + TILE / 2, end.y + TILE);
    else m.relocate(ps ? ps.x + TILE / 2 : 48, ps ? ps.y + TILE : 0);
    // Level.changePlayerLoc ends with destroyNearbyEnemies(true): coming out of a pipe / pit exit removes every enemy within 6 tiles except piranha plants.
    if (end) for (const a of world.actors) if (a instanceof Enemy && !(a instanceof Piranha) && Math.abs(a.x - m.x) < HW_ENEMY_REMOVAL_DIST) a.removed = true;
    if (this.hammer && !this.hammer.removed) world.add(this.hammer); // the weapon follows Mario between areas
    this.vineMode = null;
    if (this.pendingVineArrival) { this.pendingVineArrival = false; this.startVineArrival(); }
    this.onAreaChange?.();
    this.bossSeen = false;
  }

  /** Debug (key P): drops a pickup of `kind` just in front of Mario, as if it had come out of a block (it walks away if it is a walking kind). */
  debugDrop(kind: PickupKind): void {
    const m = this.mario, p = new Pickup(kind, { x: 0, y: 0 } as never);
    p.inBox = false; p.x = m.x + m.facing * 56; p.y = m.y; p.vx = p.walks ? 60 * m.facing : 0; p.vy = 0;
    this.world.add(p);
  }

  /** Active HammerWeapon (10 s) and the wing's forced-water timer (WING_TIMER_DURATION). */
  hammer: HammerWeapon | null = null;
  wingTime = 0;

  /** Character.bubbleTmr: a bubble 0.5 s after entering the water, then every 0.5-1.5 s (none while the Wing lasts). */
  private bubbleT = BUBBLE_DELAY_MIN;
  private stepBubbles(dt: number): void {
    const m = this.mario;
    if (!m.waterLevel) { this.bubbleT = BUBBLE_DELAY_MIN; return; }
    if (!m.alive || this.wingTime > 0) return;
    this.bubbleT -= dt;
    if (this.bubbleT > 0) return;
    this.world.add(new Bubble(m.x, m.y - m.hitH * 0.75));
    this.bubbleT = BUBBLE_DELAY_MIN + rng.next() * (BUBBLE_DELAY_MAX - BUBBLE_DELAY_MIN);
  }

  private stepMusicState(dt: number): void {
    if (this.state.time > HURRY_AT || this.state.cheats.infiniteTime) this.hurryTime = -1;
    else this.hurryTime = this.hurryTime < 0 ? 0 : this.hurryTime + dt;
    const left = this.world.viewLeft;
    if (this.stage === 'play' && left !== null && !this.bossSeen) {
      this.bossSeen = this.world.actors.some((a) => a instanceof Bowser && a.box.rht > left && a.box.lft < left + SCREEN_W);
    }
  }

  private tickClock(dt: number): void {
    if (this.wingTime > 0) { this.wingTime = Math.max(0, this.wingTime - dt); if (this.wingTime === 0 && !this.state.cheats.waterMode) this.mario.forceNonwater(); }
    this.stepBubbles(dt);
    if (this.hammer && (this.hammer.removed || !this.mario.alive)) { this.hammer.removed = true; this.hammer = null; }
    if (!this.clockRunning || !this.mario.alive || this.inTransit) return;
    this.timeAcc += dt * 1000;
    while (this.timeAcc >= TIME_UNIT_MS) {
      this.timeAcc -= TIME_UNIT_MS;
      this.state.time = Math.max(0, this.state.time - 1);
      if (this.state.time === 0 && !this.state.cheats.infiniteTime) { this.timeUp = true; this.mario.die(); break; }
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
      Object.assign(this.state, { coins: 0, score: 0, lives: this.rules.lives });
      this.passedHw = false;
      this.restart();
      return 'gameOver';
    }
    this.restart();
    return 'respawn';
  }

  /** Level.buildLevel: the cheats that change the map itself. */
  private built(area: Area): Area { return this.state.cheats.allGroundIsBricks ? brickGround(area) : area; }

  /** Rebuilds the world and puts Mario at the start position with a fresh clock. */
  restart(): void {
    // Level.reloadLevel: the halfway area if the checkpoint counts, else the main area; all areas are rebuilt.
    this.worlds.clear(); this.leftAreas.clear(); this.vineMode = null; this.pendingVineArrival = false; this.transfer = null; this.warpTo = null; this.wingTime = 0;
    const useHw = this.shouldStartAtCheckpoint && this.areas.has(this.hwArea);
    this.areaId = useHw ? this.hwArea : this.mainArea;
    const raw = this.areas.get(this.areaId);
    if (raw) this.area = this.built(raw);
    this.world = new World(this.area, this.state);
    this.worlds.set(this.areaId, this.world);
    this.mario.attach(this.world, this.area);
    this.hookWorld(this.world);
    const sp = this.spawnPoint;
    this.mario.reset(sp.x, sp.y);
    // Level.destroyNearbyEnemies: enemies within 6 tiles of the halfway spawn are removed.
    if (this.shouldStartAtCheckpoint && this.halfwayPoint) for (const a of this.world.actors) if (a instanceof Enemy && Math.abs(a.x - sp.x) < HW_ENEMY_REMOVAL_DIST) a.removed = true;
    this.onAreaChange?.();
    this.bossSeen = false;
    this.state.time = this.levelTime;
    this.timeAcc = 0; this.timeUp = false; this.clockRunning = true; this.stage = 'play'; this.stageTime = 0;
    this.hurryTime = -1; this.bossSeen = false; this.winSongTime = -1;
  }
}
