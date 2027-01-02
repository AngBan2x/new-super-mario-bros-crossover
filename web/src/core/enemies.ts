/**
 * Enemies (Phase 4A): the `Enemy` base class and the Goomba, plus the contact rules between enemies, Mario and his fireballs.
 * AS3 sources: enemies/Enemy.as, enemies/Goomba.as, data/HitTester.as, data/ScoreValue.as, data/EnemyInfo.as,
 * main/AnimatedObject.as (physics, activation by screen position) and level/Level.as (placement).
 *
 * Behaviour ported:
 *  - Placement: feet at the bottom edge of the tile, centred on it (Level.as).
 *  - Activation: an enemy only updates while it is within 2 tiles of the screen (AnimatedObject.checkStgPos); otherwise it is frozen.
 *  - Physics: same step as the mushroom (gravity, walls reverse it, platforms carry it); Goomba gravity 1400, no fall cap.
 *  - Mario: stomp rule of HitTester.checkLastHitPoints (previous-frame boxes), bounce, streak points; otherwise damage.
 *  - Death (fireball, block below): flipped, hops away from Mario and falls through everything.
 *  - Enemy against enemy: the one heading into the other turns around.
 */
import { active, damage } from './rules.ts';
import { ActorBase, Fireball, ScorePop, StarBurst, STAR_BURST_OFFSET } from './actors.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { platformCeiling, platformSide, PLATFORM_HEIGHT, type MovingPlatform } from './platforms.ts';
import { TILE } from './tiles.ts';
import { DEL, tickAt } from './animTiming.ts';

/** Enemy.ENEMY_WALK_SPEED_NORMAL (what they use while playing is `active.walkSpeed`, core/rules.ts). */
export const ENEMY_WALK_SPEED = 65;
export const ENEMY_DIE_BOOST_X = 100;
export const ENEMY_DIE_BOOST_Y = 200;
/** Enemy.SP_Y_OFFSET: score pop-ups appear this far above the enemy's box. */
export const SCORE_POP_OFFSET_Y = 50;
export const STOMP_PADDING = 15; // HitTester.STOMP_PADDING
export const MARIO_BOUNCE = 300; // Character.bouncePwr
/** ScoreValue.STOMP_SEQ_1..10; from the 11th stomp in a row the reward is a life (STOMP_SEQ_MAX = EARN_NEW_LIFE_NUM_VAL = 0). */
export const STOMP_SEQ = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000] as const;
export const ONE_UP = 0;
export const DOUBLE_STOMP = 400;
export const FIREBALL_DAMAGE = 1000; // DamageValue.MARIO_FIRE_BALL
/** Objects are updated while `-2 tiles < x - cameraLeft < screen + 2 tiles` (AnimatedObject.checkStgPos). */
export const ACTIVE_MARGIN = TILE * 2;
export const SCREEN_W = 512;
const GOOMBA_SQUASH_TIME = 0.75; // Goomba.destroyDur
const BODY_HEIGHT = 48; // bitmap height of the enemy clips (DisplayObject.height used by dosBot)

const BOUNCY_PIT_VY = 1000; // AnimatedObject.bouncyPitsVy
export interface Box { top: number; bot: number; lft: number; rht: number }

export const overlaps = (a: Box, b: Box): boolean => a.top <= b.bot && a.bot >= b.top && a.lft <= b.rht && a.rht >= b.lft;

/** Points of a stomp: the larger of the streak value and the enemy's own, or a life (0) past the 10th; two Goombas / Beetles in a cycle give at least 400. */
export function stompPoints(streak: number, scoreStomp: number, doubleStomp: boolean): number {
  const seq = streak >= 1 && streak <= STOMP_SEQ.length ? STOMP_SEQ[streak - 1]! : ONE_UP;
  let pts = seq > scoreStomp || seq === ONE_UP ? seq : scoreStomp;
  if (doubleStomp && DOUBLE_STOMP > pts && pts !== ONE_UP) pts = DOUBLE_STOMP;
  return pts;
}

/** Level.scorePop: adds the points (or a life) and shows the pop-up. */
export function awardScore(world: World, points: number, x: number, y: number): void {
  if (points === ONE_UP) { world.state.addLife(); const p = new ScorePop(0, x, y); p.kind = '1up'; world.add(p); } else {
    world.state.addPoints(points); world.add(new ScorePop(points, x, y));
  }
}

/** Stomp streak bookkeeping kept by the game (Character.numContStomps / stompedEnemyThisCycle). */
export interface StompState { streak: number; thisCycle: boolean }

export type EnemyState = 'walk' | 'squashed' | 'die' | 'fly' | 'shell' | 'kicked';

/** Random source of the enemies that roll dice when they appear (Cheep type/position, Podoboo delays). Replaced in tests. */
export const rng = { next: (): number => Math.random() };

export abstract class Enemy extends ActorBase {
  readonly type = 'enemy';
  /** Atlas clip of the enemy sheet. */
  abstract readonly clip: string;
  /** Hit box (HRect of the clip): `halfW` each side of x, `h` above the feet. */
  halfW = 14; h = 30;
  health = 250;
  scoreStomp = 100; scoreAttack = 100; scoreBelow = 100; scoreStar = 100;
  stompable = true;
  /** PR_PIERCE_PAS armored: fireballs bounce off. */
  readonly armored: boolean = false;
  /** Goomba / Beetle: two stomped in the same cycle score at least DOUBLE_STOMP. */
  doubleStompable = false;
  gravity = 1400;
  vyMax: number | null = null;
  state: EnemyState = 'walk';
  /** Mirrors the sprite (Enemy.updDirection: scaleX follows the sign of vx). */
  facing: 1 | -1 = -1;
  /** On or near the screen this step (set by `step`; used by the contact checks). */
  active = true;
  /** Box at the start of the step (AnimatedObject.lh*). */
  last: Box;
  /** Animation timer delay (ANIM_SLOW by default) and number of walk frames. */
  protected animDelay: number = DEL.SLOW;
  protected walkFrames = 2;
  protected squashLeft = 0;
  protected onGround = false;
  protected lastOnGround = false;
  protected touchedWall = false;
  protected standingOn: MovingPlatform | null = null;

  constructor(cell: LevelEntity) {
    super();
    this.x = cell.x + TILE / 2; this.y = cell.y + TILE;
    this.vx = -active.walkSpeed;
    this.last = this.box;
  }

  get box(): Box { return { top: this.y - this.h, bot: this.y, lft: this.x - this.halfW, rht: this.x + this.halfW }; }
  /** Further boxes that hurt Mario on contact (`hit2` of the clip: Bowser's head). */
  get extraBoxes(): Box[] { return []; }
  /** Still part of the fight (not dead, not a squashed Goomba): can hit and be hit. */
  get live(): boolean { return this.state !== 'die' && this.state !== 'squashed'; }
  /** Touching Mario hurts neither of them (a resting shell, or a shell just kicked). */
  get harmless(): boolean { return false; }
  /** Cannot be hit by Mario or his fireballs right now (Piranha.stopHit while it is inside its pipe). */
  get untouchable(): boolean { return false; }
  /** Bumps into other enemies (the Piranha only tests against Mario and his projectiles). */
  get collidesEnemies(): boolean { return true; }
  /** A kicked shell (KoopaGreen.kickShell adds HT_CHARACTER to its types) reaches even the enemies that ignore other enemies. */
  get kickedShell(): boolean { return false; }
  shellSmash(_world: World, _o: Enemy): void { /* only a kicked shell */ }
  /** Out of reach even for a kicked shell (Icicle). */
  get shellProof(): boolean { return false; }
  /** Drawn upside down (scaleY = -1) without being dead (upside-down Piranha). */
  get upsideDown(): boolean { return false; }
  /** Drawn behind the ground tiles (Piranha: it hides inside its pipe). */
  behindGround = false;
  /** Height of the clip's current frame (DisplayObject.height: used by `dosBot` and the flip in `die`). */
  protected bodyHeight(): number { return BODY_HEIGHT; }
  /** Enemy.destroyOffScreen: removed when it leaves the area where objects are updated. */
  protected destroyOffScreen = false;
  /** Number of frames of the cycle driven by the animation timer. */
  protected animCycle(): number { return this.walkFrames; }

  protected updDirection(): void { if (this.vx > 0) this.facing = 1; else if (this.vx < 0) this.facing = -1; }

  protected step(dt: number, world: World): void {
    if (this.state === 'squashed') { this.squashLeft -= dt; if (this.squashLeft <= 0) this.removed = true; return; }
    const left = world.viewLeft;
    this.active = left === null || (this.x > left - ACTIVE_MARGIN && this.x < left + SCREEN_W + ACTIVE_MARGIN);
    if (this.state === 'die') {
      if (!this.active) { this.removed = true; return; } // destroyOffScreen
      this.vy += this.gravity * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      if (this.y - this.bodyHeight() > world.area.rows * TILE) this.removed = true; // dosBot
      return;
    }
    if (!this.active) { if (this.destroyOffScreen) this.removed = true; return; }
    this.last = this.box;
    this.tickAnim(world, this.animDelay, this.animCycle());
    this.preMove(dt, world);
    this.walk(dt, world);
    const floor = world.area.rows * TILE;
    if (world.state.cheats.bouncyPits && this.y > floor && this.vy >= 0) { this.y = floor; this.vy = -BOUNCY_PIT_VY; this.onGround = false; } // activateBouncyPit
    if (this.y - this.bodyHeight() > floor) this.removed = true; // dosBot
  }

  /** Per-class logic that runs before the physics step (AnimatedObject.updateStats: timers, checkState). */
  protected preMove(_dt: number, _world: World): void { /* none for the Goomba */ }
  /** Called when a wall stopped the walk (`side` = where the wall is). Enemy.groundOnSide is already applied. */
  protected onWallHit(_world: World, _side: 'left' | 'right'): void { /* none */ }
  /** Bowser removes HT_PLATFORM from his hit tests. */
  protected ignoresPlatforms = false;
  /** Skip gravity (winged Koopas that hover). */
  protected defyGrav = false;

  /** AnimatedObject.updateObj + Enemy.groundOnSide / groundAbove (same step as the mushroom). */
  protected walk(dt: number, world: World): void {
    this.touchedWall = false;
    // AnimatedObject resets onPlatform every frame: only the landing test below (which needs overlap) keeps it on one.
    const pl = this.standingOn; this.standingOn = null;
    if (pl && !pl.removed && world.platforms.includes(pl) && Math.abs(pl.top - this.y) <= 24 && this.vy >= 0 && !this.solidIn(world, this.x + pl.dx, pl.top)) { this.x += pl.dx; this.y = pl.top; }
    if (!this.onGround && !this.defyGrav) this.vy += this.gravity * dt;
    this.lastOnGround = this.onGround; this.onGround = false;
    if (this.vyMax !== null && this.vy > this.vyMax) this.vy = this.vyMax;
    const nx = this.x + this.vx * dt;
    if (this.solidIn(world, nx, this.y)) {
      const side: 'left' | 'right' = this.vx > 0 ? 'right' : 'left';
      if (!this.touchedWall) {
        this.x = this.vx > 0 ? Math.floor((nx + this.halfW) / TILE) * TILE - this.halfW : (Math.floor((nx - this.halfW) / TILE) + 1) * TILE + this.halfW;
        this.vx = -this.vx;
      }
      this.touchedWall = true;
      this.updDirection();
      this.onWallHit(world, side);
    } else {
      // Sides of the moving platforms (they are Ground too).
      const wall = this.ignoresPlatforms ? null : platformSide(world.platforms, this.x, nx, this.y, this.halfW, this.h);
      if (wall && !this.solidIn(world, wall.x, this.y)) {
        this.x = wall.x;
        this.vx = wall.side === 'right' ? -Math.abs(this.vx) : Math.abs(this.vx);
        this.touchedWall = true;
        this.updDirection();
        this.onWallHit(world, wall.side);
      } else this.x = nx;
    }
    this.updDirection();
    const prevY = this.y;
    let ny = this.y + this.vy * dt;
    if (this.solidIn(world, this.x, ny)) {
      if (this.vy > 0) { ny = Math.floor(ny / TILE) * TILE; this.onGround = true; }
      else ny = (Math.floor((ny - this.h) / TILE) + 1) * TILE + this.h;
      this.vy = 0;
    } else if (this.vy >= 0) {
      for (const p of this.ignoresPlatforms ? [] : world.platforms) {
        if (this.x + this.halfW <= p.left || this.x - this.halfW >= p.right) continue;
        if (prevY <= p.top + 4 + Math.abs(p.dy) && ny >= p.top - 1e-6) { ny = p.top; this.vy = 0; this.onGround = true; this.standingOn = p; break; }
      }
    }
    if (this.vy < 0 && !this.ignoresPlatforms) {
      const p = platformCeiling(world.platforms, this.x, this.y - this.h, ny - this.h, this.halfW);
      if (p) { ny = p.top + PLATFORM_HEIGHT + this.h; this.vy = 0; }
    }
    // Resting on the ground counts as a ground hit every frame.
    if (!this.onGround && this.vy >= 0 && ny % TILE === 0) {
      const c0 = Math.floor((this.x - this.halfW) / TILE), c1 = Math.floor((this.x + this.halfW - 1e-6) / TILE);
      for (let c = c0; c <= c1; c++) if (this.solidCell(world, c, ny / TILE)) { this.vy = 0; this.onGround = true; break; }
    }
    this.y = ny;
  }

  protected solidIn(world: World, x: number, y: number): boolean {
    const c0 = Math.floor((x - this.halfW) / TILE), c1 = Math.floor((x + this.halfW - 1e-6) / TILE);
    const r0 = Math.floor((y - this.h) / TILE), r1 = Math.floor((y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.solidCell(world, c, r)) return true;
    return false;
  }
  /** Whether this enemy collides with the tile (the Hammer Bro removes the ground from its hit tests while it jumps through it). */
  protected solidCell(world: World, col: number, row: number): boolean { return world.solidAt(col, row); }

  /** Enemy.die: flips (mirrored about its feet, then lifted by its bitmap height), hops away from Mario and falls through everything. */
  die(world: World): void {
    if (this.state !== 'die') { world.state.tally.defeated++; if (this.armored) world.state.tally.armored++; }
    if (this.state === 'die') return;
    this.state = 'die'; this.stompable = false;
    world.state.sfx.add('kickShell');
    this.vx = world.waterLevel ? 0 : world.playerX > this.x ? -ENEMY_DIE_BOOST_X : ENEMY_DIE_BOOST_X; // Enemy.die
    this.vy = -ENEMY_DIE_BOOST_Y;
    this.y -= this.bodyHeight(); // `scaleY = -1; ny -= height`: the flipped sprite hangs from its origin, so it ends up above where it stood
    this.onGround = false; this.standingOn = null;
    this.updDirection();
  }

  /** Enemy.takeDamage: health runs out -> attack score and death. */
  hitByFireball(world: World, fb: Fireball): void {
    if (!this.live) return;
    this.health -= damage(FIREBALL_DAMAGE);
    if (this.health <= 0) {
      awardScore(world, this.scoreAttack, this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
      world.add(new StarBurst(fb.x < this.x ? this.x + STAR_BURST_OFFSET : this.x - STAR_BURST_OFFSET, this.y)); // StarBurst.TYPE_FIREBALL
      this.die(world);
    }
    fb.hitEnemy();
  }

  /** Enemy.gBounceHit: the block it stands on was hit from below. */
  onBlockHit(world: World, block: LevelEntity): void {
    if (!this.live || !this.standsOn(block)) return;
    this.bumpedFromBelow(world, block);
  }
  /** Enemy.hitCharacter with starPwr: score, star burst and death, whatever the side. */
  hitByStar(world: World): void {
    awardScore(world, this.scoreStar, this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
    world.add(new StarBurst(this.x, this.y)); // TYPE_STAR is placed like TYPE_SHELL_KICK
    this.die(world);
  }
  protected standsOn(block: LevelEntity): boolean {
    return Math.abs(this.y - block.y) < 1 && Math.abs(this.x - (block.x + TILE / 2)) < TILE / 2 + this.halfW;
  }
  protected bumpedFromBelow(world: World, _block: LevelEntity): void {
    awardScore(world, this.scoreBelow, this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
    world.add(new StarBurst(this.x, this.y)); // StarBurst.TYPE_BELOW (placed like TYPE_SHELL_KICK)
    this.die(world);
  }

  /** Enemy.stomp (Mario already bounced): streak points, then the subclass reaction. */
  stomp(world: World, st: StompState): void {
    if (!this.stompable || !this.live) return;
    const double = st.thisCycle && this.doubleStompable;
    st.streak++; st.thisCycle = true;
    world.state.sfx.add('stomp');
    world.state.tally.stomped++;
    awardScore(world, stompPoints(st.streak, this.scoreStomp, double), this.x, this.y - this.h - SCORE_POP_OFFSET_Y);
    this.onStomped(world);
  }
  protected abstract onStomped(world: World): void;
  /** Frame of the clip to draw. */
  abstract animFrame(): number;
  /**
   * Each object has its own frame counter, advanced one frame every tick of its animation timer (Level.renderLsr: `animate`, then
   * `checkFrame` wraps the cycle) but only while it is on screen, so enemies are not in phase with each other.
   */
  protected tickAnim(world: World, delayMs: number, frames: number): void {
    const t = tickAt(world.time * 1000, delayMs);
    if (this.lastTick >= 0 && t !== this.lastTick) this.walkFrame = (this.walkFrame + (t - this.lastTick)) % frames;
    this.lastTick = t;
  }
  protected walkFrame = 0;
  private lastTick = -1;

  /** Enemy.hitEnemy: turns around when it was heading into the other one. */
  protected hitEnemy(_world: World, o: Enemy, side: 'left' | 'right'): void {
    if (!this.live || !o.live) return;
    if (side === 'left' && this.vx < 0) this.vx = -this.vx; else if (side === 'right' && this.vx > 0) this.vx = -this.vx;
    this.updDirection();
  }
  /** Enemy.shiftHit: pushed apart by half the penetration, then the same reaction. */
  protected shiftHit(world: World, o: Enemy, side: 'left' | 'right', pen: number): void {
    if (side === 'left') this.x += pen / 2 + 0.2; else this.x -= pen / 2 - 0.2;
    this.hitEnemy(world, o, side);
  }
  /** Enemy.hitCharacter (the part that is not the stomp): Mario touches this enemy. */
  onMarioContact(_world: World, _m: MarioBody, _st: StompState): void { /* none for the Goomba */ }

  /** HitTester.checkLastHitPoints for two enemies (a = this): which side of the other each one hit. */
  contactWith(world: World, o: Enemy): void {
    const A = this.last, B = o.last, a = this.box, b = o.box;
    if (!overlaps(a, b) || !this.live || !o.live) return;
    const vertical = A.bot <= B.top || A.top >= B.bot;
    if (vertical) {
      const above = A.bot <= B.top;
      const left = A.rht <= B.lft, right = A.lft >= B.rht;
      if (!left && !right) return; // straight above / below: nothing happens
      // calcAxis: the smaller penetration decides between a vertical and a side hit.
      const xPen = above ? a.bot - b.top : b.bot - a.top;
      const yPen = left ? a.rht - b.lft : b.rht - a.lft;
      if (xPen <= yPen) return;
      if (left) { this.hitEnemy(world, o, 'right'); o.hitEnemy(world, this, 'left'); } else { this.hitEnemy(world, o, 'left'); o.hitEnemy(world, this, 'right'); }
    } else if (A.rht <= B.lft) { this.hitEnemy(world, o, 'right'); o.hitEnemy(world, this, 'left'); }
    else if (A.lft >= B.rht) { this.hitEnemy(world, o, 'left'); o.hitEnemy(world, this, 'right'); }
    else if (a.rht >= b.lft && a.lft <= b.lft) { const pen = a.rht - b.lft; this.shiftHit(world, o, 'right', pen); o.shiftHit(world, this, 'left', pen); }
    else if (a.lft <= b.rht && a.rht >= b.rht) { const pen = b.rht - a.lft; this.shiftHit(world, o, 'left', pen); o.shiftHit(world, this, 'right', pen); }
  }
}

export class Goomba extends Enemy {
  readonly clip: string = 'GoombaMc';
  constructor(cell: LevelEntity) {
    super(cell);
    this.health = 250; // HealthValue.GOOMBA
    this.doubleStompable = true;
    this.updDirection();
  }
  /** `walkStart` / `walkEnd` alternate every ANIM_SLOW tick (100 ms) of this Goomba's own counter; `die` when stomped. */
  animFrame(): number { return this.state === 'squashed' ? 2 : this.walkFrame; }
  /** Goomba.stomp: frame `die`, no more movement or hits, destroyed after 750 ms. */
  protected onStomped(): void { this.state = 'squashed'; this.squashLeft = GOOMBA_SQUASH_TIME; this.vx = 0; this.vy = 0; }
}

/** What `Mario` offers to the contact checks. */
export interface MarioBody {
  x: number; y: number; hitW: number; hitH: number; onGround: boolean;
  hit(): void; bounce(enemyTop: number): void;
  /** Character.starPwr. */
  star?: boolean;
  /** Character._canStomp = false (underwater). */
  noStomp?: boolean;
}

/** Mario against one enemy (HitTester + Character.hitEnemy): stomp and bounce, or damage. `last` = Mario's box at the start of the step. */
export function marioVsEnemy(world: World, m: MarioBody, last: Box, e: Enemy, st: StompState): void {
  if (!e.live || !e.active || e.untouchable) return;
  const mb: Box = { top: m.y - m.hitH, bot: m.y, lft: m.x - m.hitW / 2, rht: m.x + m.hitW / 2 };
  if (!overlaps(mb, e.box)) { if (e.extraBoxes.some((b) => overlaps(mb, b))) m.hit(); return; }
  if (m.star) { e.hitByStar(world); return; }
  const L = e.last;
  let stomp: boolean;
  if (last.bot <= L.top) stomp = true; // was above: stomp wherever he is horizontally
  else if (last.top >= L.bot) stomp = false; // was below
  else if (last.rht <= L.lft || last.lft >= L.rht) { const dy = mb.bot - e.box.top; stomp = !m.onGround && dy >= 0 && dy <= STOMP_PADDING; } // beside it
  else stomp = false; // already inside last time
  e.onMarioContact(world, m, st); // a resting shell is kicked first, so the check below already sees it as harmless
  if (e.harmless) return;
  if (stomp && e.stompable && !m.noStomp) { m.bounce(e.box.top); e.stomp(world, st); } else m.hit();
}

/** Every contact of one step: fireballs hit enemies, Mario hits (or is hit by) them, enemies bump into each other. */
export function stepContacts(world: World, m: MarioBody, last: Box, st: StompState, marioActive: boolean): void {
  const enemies: Enemy[] = [];
  for (const a of world.actors) if (a instanceof Enemy && !a.removed) enemies.push(a);
  if (!enemies.length) return;
  for (const a of world.actors) {
    if (!(a instanceof Fireball) || a.removed || a.exploding) continue;
    for (const e of enemies) if (e.live && e.active && !e.untouchable && overlaps(a.box, e.box)) { e.hitByFireball(world, a); break; }
  }
  if (marioActive) for (const e of enemies) marioVsEnemy(world, m, last, e, st);
  const live = enemies.filter((e) => e.live && e.active && e.collidesEnemies);
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) live[i]!.contactWith(world, live[j]!);
  // Piranhas, Bloopers, Cheeps, Bullet Bills, Lakitu, Hammer Bros and Bowser only pair with a kicked shell.
  for (const s of live) {
    if (!s.kickedShell) continue;
    for (const e of enemies) if (!e.collidesEnemies && !e.shellProof && s.live && e.live && e.active && !e.untouchable && overlaps(s.box, e.box)) s.shellSmash(world, e);
  }
}
