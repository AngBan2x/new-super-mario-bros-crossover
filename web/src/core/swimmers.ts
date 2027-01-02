/**
 * Swimming Cheep Cheeps and Bloopers (Phase 4D, part 1).
 * AS3 sources: enemies/CheepFast.as (+ CheepSlow.as) and enemies/Bloopa.as. Level.as ignores the Fast/Slow name of the map object
 * and rolls a coin for each: red `CheepFast` (100 px/s) or green `CheepSlow` (50 px/s).
 * Both ignore the terrain and the other enemies (they only test against Mario and his projectiles).
 */
import { Enemy, rng } from './enemies.ts';
import type { LevelEntity } from './levelEntities.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';
import { timerPeriod } from './animTiming.ts';

export class Cheep extends Enemy {
  override die(world: World): void { if (this.state !== 'die') world.state.tally.cheeps++; super.die(world); }
  readonly clip: string;
  readonly fast: boolean;
  private readonly wave: boolean;
  private waveTop = 0; private waveBot = 0;
  private placed = false;
  constructor(cell: LevelEntity, fast: boolean) {
    super(cell);
    this.fast = fast;
    this.clip = fast ? 'CheepFastMc' : 'CheepSlowMc';
    this.halfW = 15; this.h = 30;
    this.health = 300; // HealthValue.CHEEP_SWIMMING
    this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 200;
    this.stompable = false; this.defyGrav = true;
    this.wave = rng.next() > 0.5; // calcMovement
    this.vx = fast ? -100 : -50;
    this.vy = this.wave ? -20 : 0;
    this.facing = -1;
  }
  override get collidesEnemies(): boolean { return false; }
  protected override bodyHeight(): number { return 48; }
  animFrame(): number { return this.walkFrame; }
  protected onStomped(): void { /* not stompable */ }

  /** CheepFast.calcPosition: a random offset of -2..+2 tiles on each axis, kept inside the water band. */
  private place(world: World): void {
    const pick = (): number => { const r = rng.next(); let n = 0; for (let i = 1; i < 6; i++) if (n === 0 && r < i / 5) n = i; return n - 3; };
    this.x += pick() * TILE; this.y += pick() * TILE;
    const bot = world.area.rows * TILE;
    while (this.y > bot - TILE * 3) this.y -= TILE;
    while (this.y < TILE * 4) this.y += TILE;
    if (this.wave) { this.waveTop = this.y - TILE; this.waveBot = this.y + TILE; }
    this.placed = true;
  }

  protected override walk(dt: number, world: World): void {
    if (!this.placed) this.place(world);
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.wave) {
      if (this.y < this.waveTop) { this.y = this.waveTop; this.vy = -this.vy; } else if (this.y > this.waveBot) { this.y = this.waveBot; this.vy = -this.vy; }
    }
  }
}

type BloopMode = 'wait' | 'ready' | 'chase';
const AXY = 700, FXY = 0.000001, Y_MAX_DIST = 50, SINK_SPEED = 80;
const MOVE_DEL = timerPeriod(200) / 1000;

export class Bloopa extends Enemy {
  readonly clip = 'Bloopa';
  private mode: BloopMode = 'wait';
  private timer = MOVE_DEL;
  private yStart = 0;
  private goRight = false;
  private fric = false;
  constructor(cell: LevelEntity, water: boolean) {
    super(cell);
    this.halfW = 15; this.h = 32;
    this.health = 600; // HealthValue.BLOOPA
    this.scoreBelow = 100; this.scoreAttack = 200; this.scoreStar = 200; this.scoreStomp = 1000;
    this.stompable = !water; this.defyGrav = true;
    this.vx = 0; this.vy = SINK_SPEED;
    this.facing = -1;
  }
  override get collidesEnemies(): boolean { return false; }
  protected override bodyHeight(): number { return 98; }
  /** `stretched` while chasing, `smushed` otherwise. */
  animFrame(): number { return this.mode === 'chase' ? 0 : 1; }
  protected onStomped(world: World): void { this.die(world); world.state.sfx.delete('kickShell'); this.vx = 0; this.vy = 0; }

  protected override walk(dt: number, world: World): void {
    if (this.timer >= 0) { this.timer -= dt; if (this.timer <= 0) { this.timer = -1; this.mode = 'ready'; } }
    this.x += this.vx * dt; this.y += this.vy * dt;
    // updateStats
    const bot = world.area.rows * TILE - TILE * 3.5;
    if (this.mode === 'ready' && (world.playerY < this.y || this.y > bot)) {
      this.mode = 'chase'; this.yStart = this.y; this.goRight = world.playerX > this.x; this.vx = 0; this.vy = 0;
    }
    if (this.mode === 'chase') {
      this.vy -= AXY * dt; this.vx += (this.goRight ? AXY : -AXY) * dt;
      if (this.yStart - this.y > Y_MAX_DIST || this.y < TILE * 4) this.fric = true;
      if (this.fric) {
        const k = Math.pow(FXY, dt); this.vx *= k; this.vy *= k;
        if (this.vy < 50 && this.vy > -50) { this.vx = 0; this.vy = SINK_SPEED; this.fric = false; this.mode = 'wait'; this.timer = MOVE_DEL; }
      }
    }
  }
}
