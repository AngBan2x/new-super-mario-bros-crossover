/**
 * Bowser, his fire balls and hammers (Phase 4F.1).
 * AS3 sources: enemies/Bowser.as, enemies/BowserFake.as, projectiles/BowserFireBall.as, graphics/BowserFireBallSpark.as, projectiles/Hammer.as,
 * level/Level.as (`bowserFireBallStart` zone, BowserBridge extents).
 *  - Walks left at 30 px/s inside [bridge start + 3 tiles, bridge end + 1 tile]; when Mario gets to his right and he is on the ground he
 *    runs after him at 62 px/s facing right. Jumps (280) at random every 0.4..3 s.
 *  - Fire (type Fireball / FireballHammer): every 1.5..3.5 s he stops 450 ms with the mouth open and breathes a fire ball (max 2 alive) that
 *    flies left at 160 px/s towards one of three heights. If he is not on the screen the fire ball comes in from the right edge instead
 *    (that is what the `bowserFireBallStart` zone triggers while Mario approaches).
 *  - Hammers (type Hammer / FireballHammer): one every 40..200 ms (max 6 alive).
 *  - 5 Mario fire balls kill him (5000 points); the clip's `die_N` frame (N = world) shows what was hiding inside.
 *  - BowserFake (4-2): same, but walks +-5 tiles around its spot and has its own sprites.
 */
import { Enemy, rng } from './enemies.ts';
import type { Box } from './enemies.ts';
import { ActorBase } from './actors.ts';
import { Hazard } from './hazards.ts';
import { Hammer } from './hammerBro.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { DEL, timerPeriod } from './animTiming.ts';

const WALK_SPEED = 30, RUN_SPEED = 62, JUMP_PWR = 280;
const JUMP_MIN = 400, JUMP_MAX = 3000, FB_MIN = 1500, FB_MAX = 3500, HAMMER_MIN = 40, HAMMER_MAX = 200;
const FB_DELAY = timerPeriod(450) / 1000, AFTER_FB = timerPeriod(300) / 1000;
const MAX_FIREBALLS = 2, MAX_HAMMERS = 6;
const BOWSER_W = 29, BOWSER_BODY_H = 48, BOWSER_ART_W = 64, BOWSER_ART_H = 64; // hit box of the clip and size of its art
const FB_ART_W = 48, FB_SPEED = 160, FB_STEP_Y = 3 * 30, FB_BUFFER = 5; // vertical drift: 3 px per original frame (30 fps)
const FB_OFFSCREEN_TIME = 0.4; // UPD_OFF_SCRN_TMR_DUR
const SPARK_FALL = 60;
const SCREEN_W = 512;
const WALK_FRAMES = 6;
const FRAME_JUMP = 6, FRAME_PREPARE = 7, FRAME_BREATHE = 8, FRAME_FALL_START = 11, FRAME_FALL_END = 12, FRAME_DIE_1 = 18;

const rand = (min: number, max: number): number => timerPeriod(Math.trunc(rng.next() * (max - min) + min)) / 1000;

/** CustomTimer: counts down while the owner is updated; `running` until it fires. */
class Timer {
  left = -1;
  get running(): boolean { return this.left >= 0; }
  start(d: number): void { this.left = d; }
  reset(): void { this.left = -1; }
  /** True on the step it reaches zero (and stops). */
  tick(dt: number): boolean { if (this.left < 0) return false; this.left -= dt; if (this.left <= 0) { this.left = -1; return true; } return false; }
}

export type BowserType = 'Fireball' | 'Hammer' | 'FireballHammer';

export class Bowser extends Enemy {
  readonly clip: string = 'BowserMc';
  protected readonly fireClip: string = 'BowserFireBallMc';
  protected readonly hammerFirst: number = 5; // HammerMc `bowserStart`
  protected readonly shootFireballs: boolean;
  protected readonly throwHammers: boolean;
  protected mode: 'normal' | 'chase' = 'normal';
  protected xMin = -Infinity; protected xMax = Infinity;
  /** Where Mario must get to (x) before the off-screen fire starts (`bowserFireBallStart`). */
  fbZoneX: number | null = null;
  private readonly fbT = new Timer(); private readonly fbDelT = new Timer(); private readonly afterT = new Timer();
  private readonly jumpT = new Timer(); private readonly hammerT = new Timer();
  private firstFB = true;
  private preparing = false;
  private fbLev: [number, number, number];
  private fireballs: BowserFireBall[] = [];
  private hammers: Hammer[] = [];
  /** Set by the axe (4F.2): he stops chasing and fighting. */
  gotAxe = false;
  protected readonly worldNum: number;

  constructor(cell: LevelEntity, type: BowserType = 'Fireball', worldNum = 1) {
    super(cell);
    this.halfW = BOWSER_W / 2; this.h = BOWSER_BODY_H;
    this.ignoresPlatforms = true; // Bowser.as: removeHitTestableItem(HT_PLATFORM)
    this.shootFireballs = type !== 'Hammer'; this.throwHammers = type !== 'Fireball';
    this.worldNum = worldNum;
    this.health = 5000; // DamageValue.MARIO_FIRE_BALL * NUM_FIREBALLS_TO_KILL (Mario)
    this.scoreBelow = 5000; this.scoreAttack = 5000; this.scoreStar = 5000; this.scoreStomp = 5000;
    this.stompable = false;
    this.gravity = 500; // Bowser.as keeps the AnimatedObject default (500); with jumpPwr 280 the hop is ~78 px
    this.facing = -1; this.vx = -WALK_SPEED;
    this.fbLev = [this.y - TILE * 0.5, this.y - TILE * 1.5, this.y - TILE * 2.5];
    this.jumpT.start(rand(JUMP_MIN, JUMP_MAX));
    this.walkFrames = WALK_FRAMES;
  }

  get fireLevels(): [number, number, number] { return this.fbLev; }
  /** The bridge bounds (Bowser.getXMaxMin): his left edge stops 3 tiles after the bridge start, his right edge 1 tile after its end. */
  setBridge(startX: number, endX: number): void { this.xMax = endX + TILE; this.xMin = startX + TILE * 3; }

  protected override bodyHeight(): number { return BOWSER_ART_H; }
  override get collidesEnemies(): boolean { return false; }
  override get untouchable(): boolean { return this.breaking; }
  protected override updDirection(): void { /* scaleX is set by the state, not by vx */ }
  protected onStomped(): void { /* not stompable */ }
  /** The head (hit2) sticks out in front of the body and hurts too. */
  override get extraBoxes(): Box[] {
    if (this.breaking) return [];
    // hit2 (14..44 px in front of the origin, 34..61 px above the feet); he looks the way he faces.
    const a = this.x + this.facing * 14, b = this.x + this.facing * 44;
    return [{ top: this.y - 61, bot: this.y - 34, lft: Math.min(a, b), rht: Math.max(a, b) }];
  }

  /** Same test as onScreenNow for a camera at `left` (Level.scrollScreen asks `bowser.onScreen`). */
  isOnScreen(left: number): boolean { return this.x + BOWSER_ART_W / 2 > left && this.x - BOWSER_ART_W / 2 < left + SCREEN_W; }
  get dying(): boolean { return this.state === 'die'; }
  /** Bowser.breakBridge*: the axe was touched; he hangs in the air flapping while the bridge breaks, then falls. */
  private breaking = false; private fallFrame = FRAME_FALL_START;
  get isBreakingBridge(): boolean { return this.breaking; }
  breakBridgeStart(): void {
    this.breaking = true; this.fallFrame = FRAME_FALL_START; this.vx = 0; this.vy = 0; this.defyGrav = true; this.gotAxe = true;
    this.preparing = false; this.fbT.reset(); this.fbDelT.reset(); this.afterT.reset(); this.jumpT.reset(); this.hammerT.reset();
  }
  breakBridgeInc(): void { this.fallFrame = this.fallFrame === FRAME_FALL_END ? FRAME_FALL_START : FRAME_FALL_END; }
  /** The last piece is gone: gravity is back on and he drops through the gap. */
  breakBridgeEnd(): void { this.defyGrav = false; this.onGround = false; }

  /** True while any part of him is on the screen (Level sets `onScreen`). */
  protected onScreenNow(world: World): boolean {
    const left = world.viewLeft; if (left === null) return true;
    return this.x + BOWSER_ART_W / 2 > left && this.x - BOWSER_ART_W / 2 < left + SCREEN_W;
  }

  animFrame(): number {
    if (this.state === 'die') return this.dieFrame();
    if (this.breaking) return this.fallFrame;
    if (this.preparing) return FRAME_PREPARE;
    if (this.afterT.running) return FRAME_BREATHE;
    if (!this.onGround) return FRAME_JUMP;
    return this.walkFrame;
  }
  protected dieFrame(): number { return FRAME_DIE_1 + Math.min(Math.max(this.worldNum, 1), 8) - 1; }

  override die(world: World): void {
    if (this.state === 'die') return;
    super.die(world);
    world.state.sfx.delete('kickShell'); world.state.sfx.add('bowserFall');
    this.vx = 0; // Bowser.die: the revealed body just falls
  }

  protected override step(dt: number, world: World): void {
    if (this.state !== 'die' && !this.breaking) this.runTimers(dt, world);
    super.step(dt, world);
  }

  private runTimers(dt: number, world: World): void {
    this.fireballs = this.fireballs.filter((f) => !f.removed); this.hammers = this.hammers.filter((h) => !h.removed);
    if (this.jumpT.tick(dt)) { this.jumpT.reset(); if (this.onGround && this.mode === 'normal') this.jump(); }
    if (this.fbT.tick(dt)) this.onFbTimer(world);
    if (this.fbDelT.tick(dt)) this.onFbDelayTimer(world);
    this.afterT.tick(dt);
    if (this.hammerT.tick(dt)) {
      if (this.throwHammers && this.mode === 'normal' && this.hammers.length < MAX_HAMMERS) {
        const h = new Hammer(this, BOWSER_W, BOWSER_ART_H, this.hammerFirst); this.hammers.push(h); world.add(h);
      }
    }
    // Level.as: once Mario is past the zone and Bowser is not on the screen, the fire starts.
    if (this.fbZoneX !== null && !this.onScreenNow(world) && world.playerX >= this.fbZoneX && !this.fbT.running && this.fireballs.length < MAX_FIREBALLS) this.startFbTimer(world);
  }

  startFbTimer(world: World): void {
    if (this.firstFB) this.onFbTimer(world);
    this.firstFB = false;
    this.fbT.reset(); this.fbT.start(rand(FB_MIN, FB_MAX));
  }
  private onFbTimer(world: World): void {
    this.fbT.reset();
    if (this.onScreenNow(world)) {
      if (this.mode === 'normal' && this.shootFireballs) { this.fbDelT.reset(); this.fbDelT.start(FB_DELAY); this.preparing = true; this.vx = 0; }
    } else { this.fbDelT.reset(); this.fbDelT.start(FB_DELAY); }
  }
  private onFbDelayTimer(world: World): void {
    this.fbDelT.reset();
    if (this.onScreenNow(world)) {
      if (this.mode === 'normal' && this.fireballs.length < MAX_FIREBALLS && this.shootFireballs) this.spawnFireball(world, true);
      this.preparing = false; this.afterT.start(AFTER_FB);
      if (this.mode === 'normal') this.vx = rng.next() < 0.4 ? -WALK_SPEED : WALK_SPEED;
    } else if (this.fireballs.length < MAX_FIREBALLS) this.spawnFireball(world, false);
  }
  private spawnFireball(world: World, fromMouth: boolean): void {
    const fb = new BowserFireBall(this, world, fromMouth); this.fireballs.push(fb); world.add(fb); world.state.sfx.add('bowserFire');
  }
  private jump(): void { this.vy = -JUMP_PWR; this.onGround = false; }

  protected override preMove(_dt: number, world: World): void {
    if (this.breaking) return;
    // updateStats
    if (this.onGround && !this.jumpT.running) this.jumpT.start(rand(JUMP_MIN, JUMP_MAX));
    if (this.onGround && world.playerX > this.x && !this.gotAxe) {
      this.vx = RUN_SPEED; this.facing = 1; this.mode = 'chase';
    } else if (!this.gotAxe) {
      if (this.mode === 'chase') this.returnToNormalFromChase();
      this.mode = 'normal'; this.facing = -1;
      if (this.vx < -WALK_SPEED) this.vx = -WALK_SPEED; else if (this.vx > WALK_SPEED) this.vx = WALK_SPEED;
      if (this.throwHammers) {
        if (this.vx === 0 && !this.shootFireballs) this.vx = -WALK_SPEED;
        if (!this.hammerT.running) this.hammerT.start(rand(HAMMER_MIN, HAMMER_MAX));
      }
      if (this.shootFireballs && !this.fbT.running && this.fireballs.length < MAX_FIREBALLS) this.startFbTimer(world);
    }
    if (this.x - this.halfW <= this.xMin) {
      if (this.vx < 0) this.vx = -this.vx;
      this.x = this.xMin + this.halfW;
    } else if (this.x + this.halfW >= this.xMax) this.pastXMax();
  }
  protected returnToNormalFromChase(): void { /* BowserFake resets its walk range */ }
  protected pastXMax(): void {
    if (this.vx > 0) this.vx = this.mode === 'normal' ? -this.vx : 0;
    this.x = this.xMax - this.halfW;
  }
}

/** The fake Bowser of 4-2: walks +-5 tiles around its spot; its fire balls, hammers and sprites are its own. */
export class BowserFake extends Bowser {
  override readonly clip = 'BowserFakeMc';
  protected override readonly fireClip = 'BowserFakeFireBallMc';
  protected override readonly hammerFirst = 10; // HammerMc `bowserFakeStart`
  constructor(cell: LevelEntity, type: BowserType = 'Fireball', worldNum = 1) {
    super(cell, type, worldNum);
    this.resetRange();
  }
  private resetRange(): void { this.xMin = this.x - TILE * 5; this.xMax = this.x + TILE * 5; }
  override setBridge(): void { /* the fake does not use the bridge */ }
  protected override returnToNormalFromChase(): void { this.resetRange(); }
  protected override pastXMax(): void { if (this.vx > 0 && this.mode === 'normal') this.vx = -this.vx; }
  /** BowserFakeMc has a single `die` set of frames (no `die_N`): the revealed body is frame 15. */
  protected override dieFrame(): number { return 15; }
  get fireClipName(): string { return this.fireClip; }
}

/** BowserFireBall: flies left at 160 px/s, drifting 3 px per frame to one of three heights; hurts Mario; throws sparks as it burns. */
export class BowserFireBall extends Hazard {
  readonly clip: string; readonly sparkClip: string;
  private readonly yFinal: number;
  private offScreenLeft: number;
  private sparkT = 0;
  constructor(owner: Bowser, world: World, fromMouth: boolean) {
    super();
    const fake = owner instanceof BowserFake;
    this.clip = fake ? 'BowserFakeFireBallMc' : 'BowserFireBallMc'; this.sparkClip = fake ? 'BowserFakeFireBallSparkMc' : 'BowserFireBallSparkMc';
    this.vx = -FB_SPEED;
    const lv = owner.fireLevels, r = rng.next() * 100;
    this.yFinal = r < 33 ? lv[0] : r < 66 ? lv[1] : lv[2];
    this.offScreenLeft = 0;
    if (fromMouth) { this.x = owner.x - BOWSER_ART_W / 2 - FB_ART_W / 2; this.y = owner.y - BOWSER_BODY_H; }
    else { this.x = (world.viewLeft ?? 0) + SCREEN_W + FB_ART_W / 2; this.y = this.yFinal; this.offScreenLeft = FB_OFFSCREEN_TIME; }
  }
  /** Two frames (`start`, and the one before `end`) at the FAST timer; the burn spark comes out each time the cycle restarts. */
  get frame(): number { return Math.floor(this.age / (timerPeriod(DEL.FAST) / 1000)) % 2; }
  get box(): Box { return { top: this.y - 7, bot: this.y + 7, lft: this.x - 18, rht: this.x + 18 }; }
  touches(b: Box): boolean { const a = this.box; return a.top <= b.bot && a.bot >= b.top && a.lft <= b.rht && a.rht >= b.lft; }
  protected step(dt: number, world: World): void {
    this.x += this.vx * dt;
    if (this.y !== this.yFinal) {
      const d = FB_STEP_Y * dt;
      if (this.y < this.yFinal - FB_BUFFER) this.y += d; else if (this.y > this.yFinal + FB_BUFFER) this.y -= d; else this.y = this.yFinal;
    }
    const period = 2 * timerPeriod(DEL.FAST) / 1000;
    this.sparkT += dt;
    while (this.sparkT >= period) { this.sparkT -= period; world.add(new BowserSpark(this.x + FB_ART_W / 2, this.y, this.sparkClip)); }
    if (this.offScreenLeft > 0) { this.offScreenLeft -= dt; return; }
    const left = world.viewLeft ?? 0; // (no camera in some tests: the stage starts at 0)
    if (this.x + FB_ART_W / 2 < left || this.x - FB_ART_W / 2 > left + SCREEN_W) this.removed = true; // destroyOffScreen
  }
}

/** BowserFireBallSpark: falls at 60 px/s for the three frames of its animation (SLOWEST timer). */
export class BowserSpark extends ActorBase {
  readonly type = 'bowserSpark';
  readonly clip: string;
  constructor(x: number, y: number, clip: string) { super(); this.x = x; this.y = y; this.clip = clip; }
  get frame(): number { return Math.floor(this.age / (timerPeriod(DEL.SLOWEST) / 1000)); }
  protected step(dt: number): void { this.y += SPARK_FALL * dt; if (this.frame >= 3) this.removed = true; }
}

/** Level.as: the Bowser of a map cell (`enemyBowser` / `enemyBowserFake`, BowserType property), tied to its bridge and fire zone. */
export function makeBowser(cell: LevelEntity, entities: LevelEntity[], worldNum: number): Bowser {
  const type = (cell.props['BowserType'] ?? 'Fireball') as BowserType;
  const b = cell.name === 'enemyBowserFake' ? new BowserFake(cell, type, worldNum) : new Bowser(cell, type, worldNum);
  const bridge = entities.filter((e) => e.name === 'bowserBridge' && !e.removed).map((e) => e.x);
  if (bridge.length) b.setBridge(Math.min(...bridge), Math.max(...bridge));
  const zones = entities.filter((e) => e.name === 'bowserFireBallStart');
  if (zones.length) b.fbZoneX = zones[zones.length - 1]!.col * TILE;
  return b;
}
