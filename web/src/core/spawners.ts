/**
 * Enemy spawners (Phase 4D): invisible actors that live for the whole area and add enemies while Mario is inside their zone.
 * AS3 sources: level/EnemySpawner.as, level/FlyingCheepSpawner.as, level/LakituSpawner.as; zones come from the map objects
 * `flyingCheepStart/End` and `lakituStart/End` (Level.as).
 */
import { ActorBase } from './actors.ts';
import { Enemy, rng, SCREEN_W } from './enemies.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import type { Difficulty } from './levelParser.ts';
import { TILE } from './tiles.ts';
import { timerPeriod } from './animTiming.ts';
import { Lakitu } from './lakitu.ts';
import { HammerBro } from './hammerBro.ts';

export abstract class EnemySpawner extends ActorBase {
  readonly type = 'spawner';
  protected inZone = false;
  /** Enemies this spawner created that are still alive (ENEMY_DCT). */
  protected readonly spawned: Enemy[] = [];
  readonly startX: number; readonly endX: number;
  constructor(startX: number, endX: number) { super(); this.startX = startX; this.endX = endX; }
  protected get alive(): number { return this.spawned.filter((e) => !e.removed).length; }
  protected spawn(world: World, e: Enemy): void { world.add(e); this.spawned.push(e); }
  protected override step(dt: number, world: World): void {
    this.inZone = world.playerX > this.startX && world.playerX < this.endX;
    this.run(dt, world);
  }
  protected abstract run(dt: number, world: World): void;
}

// ---- Flying Cheep Cheeps ----
const MAX_CHEEP: Record<Difficulty, number> = { easy: 2, normal: 3, hard: 4 };
const MIN_SPAWN_DELAY = 150, MAX_SPAWN_DELAY = 600;
const CAN_REVERSE_DELAY = timerPeriod(2000) / 1000;
const FLY_GRAVITY = 375, FLY_GRAVITY_DIE = 650, FLY_JUMP = 555, MAX_FLY_SPEED = 250, MIN_FLY_SPEED = 50, MAX_WALK_SPEED = 175;

export class FlyingCheep extends Enemy {
  readonly clip = 'CheepFlyingMc';
  constructor(world: World, spawner: FlyingCheepSpawner) {
    super({ x: 0, y: 0 } as LevelEntity);
    this.halfW = 15; this.h = 30;
    this.health = 300; this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 200;
    this.stompable = true; this.gravity = FLY_GRAVITY;
    this.vy = -FLY_JUMP;
    this.y = world.area.rows * TILE + 48; // GLOB_STG_BOT + height
    // calcFlyingStats: a screen column outside the middle 240 px, a random speed, heading the way Mario is going.
    const left = world.viewLeft ?? 0;
    let xLoc = rng.next() * SCREEN_W;
    const mid = SCREEN_W / 2, pad = 120;
    while (xLoc > mid - pad && xLoc < mid + pad) xLoc = rng.next() * SCREEN_W;
    this.x = left + xLoc;
    let speed = rng.next() * (MAX_FLY_SPEED - MIN_FLY_SPEED) + MIN_FLY_SPEED;
    let dir: 1 | -1 = 1;
    const pvx = world.playerVx;
    if (pvx > 0) { if (pvx > MAX_WALK_SPEED) speed = MAX_FLY_SPEED; this.facing = 1; }
    else if (pvx < 0) { if (pvx < -MAX_WALK_SPEED) speed = MAX_FLY_SPEED; dir = -1; this.facing = -1; }
    else if (this.x > world.playerX) { dir = -1; this.facing = -1; } else this.facing = 1;
    this.vx = dir * speed;
    if (!spawner.canReverse && this.facing < 0) { this.facing = 1; this.vx = -this.vx; }
  }
  override get collidesEnemies(): boolean { return false; }
  protected override bodyHeight(): number { return 48; }
  animFrame(): number { return this.walkFrame; }
  protected onStomped(world: World): void { this.die(world); this.vx = 0; this.vy = 0; }
  override die(world: World): void { super.die(world); this.vx = 0; this.gravity = FLY_GRAVITY_DIE; }
  protected override step(dt: number, world: World): void {
    if (this.age > timerPeriod(250) / 1000) this.destroyOffScreen = true; // destroyTmr: from then on it is removed once off screen
    super.step(dt, world);
  }
  protected override walk(dt: number, _world: World): void {
    this.vy += this.gravity * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
  }
}

export class FlyingCheepSpawner extends EnemySpawner {
  private readonly max: number;
  private delay = -1;
  private sinceRight = 0;
  constructor(startX: number, endX: number, difficulty: Difficulty) { super(startX, endX); this.max = MAX_CHEEP[difficulty]; }
  /** Mario must not have moved right for 2 s before the cheeps may fly against his direction (canReverseDirection). */
  get canReverse(): boolean { return this.sinceRight >= CAN_REVERSE_DELAY; }
  /** CheepFast with "all Hammer Bros": the cheep turns into one where it was going to appear. */
  private make(world: World): void {
    const c = new FlyingCheep(world, this);
    this.spawn(world, world.state.cheats.allHammerBros ? HammerBro.sent(world, c.x, c.y, c.vx, true) : c);
  }
  protected run(dt: number, world: World): void {
    if (world.playerVx > 0) this.sinceRight = 0; else this.sinceRight += dt;
    if (this.delay >= 0) {
      this.delay -= dt;
      if (this.delay <= 0) { this.delay = -1; if (this.inZone && this.alive < this.max) this.make(world); }
    } else if (this.inZone && this.alive < this.max) {
      // (sic) the original adds MAX_SPWN_DEL instead of MIN_SPWN_DEL: 600..1050 ms
      this.delay = timerPeriod(rng.next() * (MAX_SPAWN_DELAY - MIN_SPAWN_DELAY) + MAX_SPAWN_DELAY) / 1000;
    }
  }
}

// ---- Lakitu ----
const LAKITU_DELAY: Record<Difficulty, number> = { easy: 48 * 397, normal: 40 * 397, hard: 16 * 397 };

export class LakituSpawner extends EnemySpawner {
  readonly difficulty: Difficulty;
  private readonly middle: boolean;
  private readonly delayS: number;
  private timer = -1;
  private spawnedFirst = false;
  constructor(startX: number, endX: number, middle: boolean, difficulty: Difficulty) {
    super(startX, endX);
    this.difficulty = difficulty; this.middle = middle;
    this.delayS = timerPeriod(LAKITU_DELAY[difficulty]) / 1000;
  }
  private make(world: World): void { this.spawn(world, new Lakitu(world, this, this.middle)); this.spawnedFirst = true; }
  protected run(dt: number, world: World): void {
    if (this.timer >= 0) {
      this.timer -= dt;
      if (this.timer <= 0) { this.timer = -1; if (this.inZone && this.alive < 1) this.make(world); }
    } else if (this.inZone && this.alive < 1) {
      if (!this.spawnedFirst) this.make(world); else this.timer = this.delayS;
    }
  }
}

export function makeSpawners(entities: readonly LevelEntity[], difficulty: Difficulty): EnemySpawner[] {
  const out: EnemySpawner[] = [];
  let cheepStart = NaN, lakStart = NaN;
  for (const e of [...entities].sort((a, b) => a.col - b.col || a.row - b.row)) {
    if (e.name.includes('flyingCheepStart')) cheepStart = e.col * TILE;
    else if (e.name.includes('lakituStart')) lakStart = e.col * TILE;
    else if (e.name.includes('lakituEnd') && !Number.isNaN(lakStart)) { out.push(new LakituSpawner(lakStart, e.col * TILE, e.name.includes('Middle'), difficulty)); lakStart = NaN; }
    else if (e.name.includes('flyingCheepEnd') && !Number.isNaN(cheepStart)) { out.push(new FlyingCheepSpawner(cheepStart, e.col * TILE, difficulty)); cheepStart = NaN; }
  }
  return out;
}
