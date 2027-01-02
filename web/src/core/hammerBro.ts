/**
 * Hammer Bro, Hammer and Bullet Bill (Phase 4E).
 * AS3 sources: enemies/HammerBro.as, projectiles/Hammer.as, enemies/BulletBill.as, level/BulletBillSpawner.as.
 *  - Hammer Bro: waves 1 tile (+-16 px at 30 px/s) in place, jumps at random (600..2000 ms) high (625) or low (200) and passes
 *    through the ground while doing so (up through ceilings on a high jump, down through floors on a low one), throws a Hammer
 *    every 300..1200 ms (the arm goes up 250 ms before it leaves), and after 27 s (or if named `...Chase`) walks towards Mario.
 *  - Hammer: arc (vx 120, vy -200, gravity 500), spins, passes through everything and hurts Mario.
 *  - Bullet Bill: flies left at 170 px/s ignoring terrain and enemies; the spawner makes one at a time at the right edge of the screen.
 */
import { active } from './rules.ts';
import { Enemy, rng, SCREEN_W, ACTIVE_MARGIN } from './enemies.ts';
import type { Box } from './enemies.ts';
import { ActorBase, type Fireball } from './actors.ts';
import { Hazard } from './hazards.ts';
import { EnemySpawner } from './spawners.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { DEL, timerPeriod, tickAt } from './animTiming.ts';

const FLY_SPEED = 1000, BILL_SPEED = 170, HB_BILL_DELAY = 2;
const WALK_SPEED = 30, JUMP_PWR = 625, SMALL_JUMP_PWR = 200;
const JUMP_MIN = 600, JUMP_MAX = 2000, HAMMER_MIN = 300, HAMMER_MAX = 1200;
const HAMMER_DELAY = timerPeriod(250) / 1000, CHASE_AFTER = timerPeriod(27000) / 1000;
const BRO_HEIGHT = 48; // DisplayObject.height: the art (the clip's 98 px crop cell is mostly empty); places the hammer at 1.2 heights and flips the body on death
const HAMMER_FRAMES = 4; // normalStart..normalEnd: checkFrame jumps back on reaching `End`, so the last frame is never shown

const rand = (min: number, max: number): number => timerPeriod(Math.trunc(rng.next() * (max - min) + min)) / 1000;

export class HammerBro extends Enemy {
  readonly clip = 'HammerBro';
  private chase: boolean;
  private chaseT = CHASE_AFTER;
  private mode: 'normal' | 'chase' = 'normal';
  private jumpT: number;
  private hammerT = -1; private hammerDelT = -1;
  private throwFrame = 0;
  private xWaveLeft: number; private xWaveRight: number;
  private jumpedHigh = false; private jumped = false;
  private startJumpLoc = 0;
  private passThrough = false;
  private impassableBelow = false;
  private readonly cannotPassThrough: boolean;
  private animTick = -1;
  /** Sent by the "all Hammer Bros" cheat instead of another enemy. */
  spawnedBySomething = false;
  /** Fired by a Bill Blaster (counts towards its two). */
  fromCanon = false;
  /** HammerBro(null, true): in the air, touching no enemy and not yet waving, until he first lands. */
  flying = false;

  constructor(cell: LevelEntity, areaType = 'normal') {
    super(cell);
    this.halfW = 10; this.h = 36;
    this.health = 800; // HealthValue.HAMMER_BRO
    this.scoreBelow = 1000; this.scoreAttack = 1000; this.scoreStar = 1000; this.scoreStomp = 1000;
    this.stompable = true; this.gravity = 1250; this.vyMax = 500;
    this.facing = -1; this.vx = WALK_SPEED;
    this.chase = cell.name.includes('Chase');
    this.cannotPassThrough = areaType === 'underGround' || areaType === 'castle';
    this.jumpT = rand(JUMP_MIN, JUMP_MAX);
    this.xWaveLeft = this.x - TILE / 2; this.xWaveRight = this.x + TILE / 2;
  }
  /** The Hammer Bro that BulletBillSpawner, Canon, CheepFast or Lakitu create with the cheat; `flying` starts him upwards. */
  static sent(world: World, x: number, y: number, vx: number, flying: boolean): HammerBro {
    const h = new HammerBro({ x: 0, y: 0, name: '' } as LevelEntity, world.area.type);
    h.x = x; h.y = y; h.vx = vx; h.facing = vx > 0 ? 1 : -1;
    h.xWaveLeft = x - TILE / 2; h.xWaveRight = x + TILE / 2;
    h.spawnedBySomething = true; h.flying = flying; h.destroyOffScreen = true; h.onGround = false;
    if (flying) h.vy = -FLY_SPEED;
    return h;
  }
  override get collidesEnemies(): boolean { return !this.flying; }

  /** `throw-N` while the arm is up, else `walk-N`; the walk cycle freezes while airborne (stopAnim). */
  animFrame(): number { return this.hammerDelT >= 0 ? 2 + this.throwFrame : this.walkFrame; }
  protected override bodyHeight(): number { return BRO_HEIGHT; }
  override die(world: World): void { if (this.state !== 'die') world.state.tally.hammerBros++; super.die(world); }
  /** The Hammer Bro never turns by itself: `scaleX` follows Mario (HammerBro.updDirection is empty). */
  protected override updDirection(): void { /* none */ }
  protected onStomped(world: World): void { this.die(world); world.state.sfx.delete('kickShell'); this.vx = 0; this.vy = 0; }

  protected override tickAnim(world: World, delayMs: number, frames: number): void {
    const t = tickAt(world.time * 1000, delayMs);
    if (this.animTick >= 0 && t !== this.animTick && this.onGround && this.hammerDelT < 0) this.walkFrame = (this.walkFrame + (t - this.animTick)) % frames;
    this.animTick = t;
  }

  protected override solidCell(world: World, col: number, row: number): boolean { return !this.passThrough && world.solidAt(col, row); }

  protected override preMove(dt: number, world: World): void {
    // Timers (they only run while the Hammer Bro is being updated).
    if (this.chaseT >= 0) { this.chaseT -= dt; if (this.chaseT <= 0) { this.chaseT = -1; this.chase = true; } }
    if (this.jumpT >= 0) { this.jumpT -= dt; if (this.jumpT <= 0) { this.jumpT = -1; if (this.onGround) this.jump(world); } }
    if (this.hammerT >= 0) { this.hammerT -= dt; if (this.hammerT <= 0) { this.hammerT = -1; this.hammerDelT = HAMMER_DELAY; this.throwFrame = this.walkFrame; } }
    if (this.hammerDelT >= 0) {
      this.hammerDelT -= dt;
      if (this.hammerDelT <= 0) { this.hammerDelT = -1; world.add(new Hammer(this)); }
    }
    // updateStats
    if (this.flying && this.onGround && this.vy === 0) { this.flying = false; this.resetWave(); } // lands for the first time
    if (this.onGround) {
      this.jumped = false;
      if (this.jumpT < 0) this.jumpT = rand(JUMP_MIN, JUMP_MAX);
    }
    if (this.hammerT < 0 && this.hammerDelT < 0) this.hammerT = rand(HAMMER_MIN, HAMMER_MAX);
    if (this.flying) {
      this.passThrough = this.vy < 0 && !this.cannotPassThrough;
      this.jumpT = -1;
      return;
    }
    const pLeft = world.playerX - world.playerHalfW, pRight = world.playerX + world.playerHalfW;
    const evil = world.state.cheats.evilHammerBros === true; // always after the player, to either side
    if (evil && pRight >= this.x) {
      this.mode = 'chase'; this.vx = pLeft > this.x ? this.chaseSpeed : 0;
      this.facing = world.playerX < this.x ? -1 : 1;
    } else if (pRight < this.x) {
      if (this.chase || evil) { this.vx = -this.chaseSpeed; this.mode = 'chase'; } else this.mode = 'normal';
      this.facing = -1;
    } else if (pLeft > this.x) {
      if (this.mode === 'chase') { this.mode = 'normal'; this.resetWave(); }
      this.facing = 1;
    } else {
      if (this.mode === 'chase') { this.mode = 'normal'; this.resetWave(); }
      this.facing = world.playerX < this.x ? -1 : 1;
    }
    if (this.mode === 'normal') {
      if (this.vx < -WALK_SPEED) this.vx = -WALK_SPEED; else if (this.vx > WALK_SPEED) this.vx = WALK_SPEED;
      if (this.x < this.xWaveLeft) { this.x = this.xWaveLeft; this.vx = -this.vx; }
      else if (this.x > this.xWaveRight) { this.x = this.xWaveRight; this.vx = -this.vx; }
    }
    const bottom = world.area.rows * TILE;
    if (this.jumpedHigh && this.vy < 0) this.passThrough = true;
    else if (!this.jumpedHigh && this.jumped && this.vy > 0) this.passThrough = true;
    else this.passThrough = false;
    if (this.y - this.startJumpLoc > TILE * 2 || this.y > bottom - TILE * 2.9) this.passThrough = false;
    if (this.cannotPassThrough) this.passThrough = false;
  }
  private get chaseSpeed(): number { return active.walkSpeed; } // Enemy.defaultWalkSpeed
  private resetWave(): void { this.xWaveLeft = this.x - TILE / 2; this.xWaveRight = this.x + TILE / 2; }

  private jump(world: World): void {
    const bottom = world.area.rows * TILE;
    // groundBelow: standing on anything but a brick makes the ground above it impassable for the jump decision.
    const col = Math.floor(this.x / TILE), row = Math.round(this.y / TILE);
    const below = world.blockAt(col, row);
    this.impassableBelow = !(below && below.name.startsWith('brick'));
    const high = (): void => { this.vy = -JUMP_PWR; this.onGround = false; this.jumpedHigh = true; this.jumped = true; };
    const low = (): void => { this.vy = -SMALL_JUMP_PWR; this.onGround = false; this.jumpedHigh = false; this.jumped = true; };
    if (this.y === bottom - TILE * 2 || this.cannotPassThrough || this.impassableBelow) high();
    else if (this.y === TILE * 5) low();
    else if (rng.next() >= 0.5) high(); else low();
    this.startJumpLoc = this.y;
  }
}

export class Hammer extends Hazard {
  readonly dir: 1 | -1;
  /** First frame of its spin in HammerMc (`normalStart` 0, `bowserStart` 5, `bowserFakeStart` 10). */
  readonly first: number;
  /** Thrown from `thrower` (x, y at the feet), whose hit box is `hWidth` wide and whose art is `height` tall. */
  constructor(thrower: { x: number; y: number; facing: 1 | -1 }, hWidth = 20, height = BRO_HEIGHT, first = 0) {
    super();
    this.dir = thrower.facing; this.first = first;
    this.vx = 120 * this.dir; this.vy = -200;
    this.x = thrower.x + this.dir * hWidth * 0.75;
    this.y = thrower.y - height * 1.2;
  }
  /** Frame of the spin (ANIM_MODERATE, 4 frames); even frames are flat, odd ones upright. */
  get frame(): number { return Math.floor(this.age / (timerPeriod(DEL.MODERATE) / 1000)) % HAMMER_FRAMES; }
  get box(): Box {
    const flat = this.frame % 2 === 0, hw = flat ? 15 : 6, hh = flat ? 6 : 15;
    return { top: this.y - hh, bot: this.y + hh, lft: this.x - hw, rht: this.x + hw };
  }
  touches(b: Box): boolean { const a = this.box; return a.top <= b.bot && a.bot >= b.top && a.lft <= b.rht && a.rht >= b.lft; }
  protected step(dt: number, world: World): void {
    this.vy = Math.min(500, this.vy + 500 * dt);
    this.x += this.vx * dt; this.y += this.vy * dt;
    const left = world.viewLeft;
    if (left !== null && (this.x < left - ACTIVE_MARGIN || this.x > left + SCREEN_W + ACTIVE_MARGIN)) this.removed = true; // dosLft / dosRht
    if (this.y - 24 > world.area.rows * TILE) this.removed = true; // dosBot
  }
}

export class BulletBill extends Enemy {
  readonly clip = 'BulletBill';
  /** Fired by a Bill Blaster (it comes out from behind the cannon) rather than by the screen-edge spawner. */
  readonly fromCanon: boolean;
  private readonly startX: number;
  constructor(x: number, y: number, right = false, fromCanon = false) {
    super({ x: 0, y: 0 } as LevelEntity);
    this.x = x; this.y = y; this.startX = x;
    this.halfW = 15.95; this.h = 28;
    this.health = 400; // HealthValue.BULLET_BILL
    this.scoreBelow = 200; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 200;
    this.gravity = 1250; this.defyGrav = true;
    this.vx = right ? 170 : -170; this.facing = right ? 1 : -1;
    this.destroyOffScreen = true;
    // Comes out from behind the blaster only: drawn over ordinary tiles (see actorsView) but under the blaster tiles.
    this.fromCanon = fromCanon; this.behindGround = fromCanon;
    this.animDelay = DEL.SLOWEST; this.walkFrames = 4;
  }
  animFrame(): number { return this.state === 'die' ? 0 : this.walkFrame; }
  /** Measured on the original (stomped Bullet Bill): the flipped body is lifted by ~30 px, the height of its art. */
  protected override bodyHeight(): number { return 30; }
  override get collidesEnemies(): boolean { return false; }
  protected onStomped(world: World): void { this.die(world); world.state.sfx.delete('kickShell'); this.vx = 0; this.vy = 0; }
  /** Armored (PIERCE_STR_ARMORED): the fireball is spent and the Bullet Bill takes no damage. */
  override readonly armored = true;
  override hitByFireball(world: World, fb: Fireball): void {
    if (world.state.cheats.allWeaponsPierce) super.hitByFireball(world, fb); else if (this.live) fb.hitEnemy(true);
  }
  protected override preMove(): void {
    if (this.behindGround && Math.abs(this.x - this.startX) > TILE) this.behindGround = false;
  }
  protected override walk(dt: number, _world: World): void { this.x += this.vx * dt; }
  protected override bumpedFromBelow(): void { /* it flies: nothing stands on a block */ }
}

/** CanonSmoke: puff at the mouth of the cannon (CanonSmokeMc: 4 frames at the SLOWEST timer, then gone). */
export class CanonSmoke extends ActorBase {
  readonly type = 'canonSmoke';
  readonly dir: 1 | -1;
  constructor(x: number, y: number, right: boolean) { super(); this.x = x; this.y = y; this.dir = right ? 1 : -1; }
  get frame(): number { return Math.floor(this.age / (timerPeriod(DEL.SLOWEST) / 1000)); }
  protected step(): void { if (this.frame >= 4) this.removed = true; }
}

/** Bill Blaster (ground/Canon.as): one per `groundBillBlasterTop` tile; the tile itself is drawn and solid as usual. */
export class Canon extends ActorBase {
  readonly type = 'canon';
  private shootT = rand(1000, 3500);
  private readonly midX: number;
  constructor(col: number, row: number) { super(); this.x = col * TILE; this.y = row * TILE; this.midX = this.x + TILE / 2; }
  protected step(dt: number, world: World): void {
    // Ground.checkStgPos: off the screen (3 tiles left of it, 2 right) the tile is removed and its timer paused.
    const left = world.viewLeft;
    if (left !== null && (this.x < left - 3 * TILE || this.x > left + SCREEN_W + 2 * TILE)) return;
    this.shootT -= dt;
    if (this.shootT > 0) return;
    this.shootT = rand(1000, 3500);
    const bills = world.actors.filter((a) => (a instanceof BulletBill || a instanceof HammerBro) && a.fromCanon && !a.removed).length;
    const stop = TILE * 2;
    if (bills >= 2 || !(world.playerX < this.midX - stop || world.playerX > this.midX + stop)) return;
    const right = world.playerX >= this.midX;
    if (world.state.cheats.allHammerBros) {
      const h = HammerBro.sent(world, right ? this.x + TILE + 10 : this.x - 10, this.y + TILE - 2, right ? BILL_SPEED : -BILL_SPEED, true);
      h.vy = 0; h.fromCanon = true; world.add(h);
    } else world.add(new BulletBill(this.x + TILE / 2, this.y + TILE, right, true));
    world.state.sfx.add('canon');
    world.add(new CanonSmoke(right ? this.x + TILE * 1.3 : this.x - TILE * 0.3, this.y + TILE / 2, right));
  }
}

const BILL_DELAY = timerPeriod(250) / 1000;

export class BulletBillSpawner extends EnemySpawner {
  private timer = -1;
  protected run(dt: number, world: World): void {
    if (this.timer >= 0) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = -1; if (this.inZone) this.makeBill(world); }
    } else if (this.inZone && this.alive === 0) this.timer = world.state.cheats.allHammerBros ? HB_BILL_DELAY : BILL_DELAY;
  }
  private makeBill(world: World): void {
    const yNum = Math.min(5, Math.floor(rng.next() * 5) + 1) - 3; // -2..2 tiles around Mario's row
    const x = (world.viewLeft ?? 0) + SCREEN_W + 16;
    let y = Math.round(world.playerY / TILE) * TILE + yNum * TILE;
    while (y > world.area.rows * TILE - TILE) y -= TILE;
    while (y < TILE * 3) y += TILE;
    if (world.state.cheats.allHammerBros) {
      const h = HammerBro.sent(world, x, TILE * 3, -BILL_SPEED, true); h.vy = 0;
      this.spawn(world, h);
    } else this.spawn(world, new BulletBill(x, y));
    world.state.sfx.add('canon');
  }
}

/** Level.as: one Bullet Bill zone per area (the last `bulletBillStart` .. `bulletBillEnd` pair). */
export function makeBillSpawner(entities: readonly LevelEntity[]): BulletBillSpawner | null {
  let start = NaN, end = NaN;
  for (const e of entities) {
    if (!e.name.includes('bulletBill')) continue;
    if (e.name.includes('Start')) start = e.col * TILE; else if (e.name.includes('End')) end = e.col * TILE;
  }
  return Number.isNaN(start) || Number.isNaN(end) ? null : new BulletBillSpawner(start, end);
}
