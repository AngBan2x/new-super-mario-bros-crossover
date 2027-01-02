/**
 * World = the entities of one area plus a solid-tile index, dynamic actors and the game state (Phases 3A-3C).
 * Replaces the old `isSolid(cell)` check; Mario asks the world instead of the raw grid.
 */
import type { Area } from './levelParser.ts';
import { buildEntities, type EntityKind, type LevelEntity } from './levelEntities.ts';
import { GameState } from './gameState.ts';
import { initBlocks, updateBlock } from './blocks.ts';
import { FlyingCoin, type Actor } from './actors.ts';
import { Pickup } from './pickups.ts';
import { Enemy } from './enemies.ts';
import { buildPlatforms, Spring, type MovingPlatform, type Pulley } from './platforms.ts';
import type { Difficulty } from './levelParser.ts';
import { buildTeleporters, type Teleporter } from './teleporters.ts';
import { buildFlag, type CastleFlag, type FlagPole } from './flag.ts';

export class World {
  readonly area: Area;
  readonly entities: LevelEntity[];
  readonly actors: Actor[] = [];
  readonly state: GameState;
  /** Flag pole and castle flag (null when the area has none). */
  readonly pole: FlagPole | null;
  /** Replaced with the Level.rebuildLevel flag position when the area is entered again. */
  castle: CastleFlag | null;
  /** Called when a block releases a non-coin item (Phase 3D plugs the pickups in here). */
  itemSpawner?: (item: string, block: LevelEntity) => void;
  /** Moving platforms (not in `actors`: they step before Mario) and their pulley pairs. */
  platforms: MovingPlatform[] = [];
  pulleys: Pulley[] = [];
  springs: Spring[] = [];
  teleporters: Teleporter[] = [];
  /** The game awards the PULLY_FALL score here. */
  onPulleyBreak: ((x: number, y: number) => void) | null = null;
  /** Seconds of simulated play in this area (the global animation timers tick on it; it does not advance while the world is frozen). */
  time = 0;
  /** Left edge of the camera (the scene sets it every frame); null = everything counts as on screen (tests). Enemies only update near the screen. */
  viewLeft: number | null = null;
  /** Bowser's axe was touched while he was alive: it shows its hit frame until the bridge is gone. */
  axeTouched: LevelEntity | null = null;
  /** Bridge pieces that are breaking (BowserBridge.startBreak): position and seconds since the break started. */
  readonly bridgeBreaks: { x: number; y: number; t: number }[] = [];
  /** Level.waterLevel (water area, Wing or cheat). */
  waterLevel = false;
  /** Mario's x, for enemies that fly away from him when they die. */
  playerX = 0;
  /** Mario's feet y and half hit width (Piranha: rises only when he is not on top of / next to its pipe). */
  playerY = 0; playerHalfW = 8;
  /** Mario's horizontal speed (the Flying Cheep spawner aims with it). */
  playerVx = 0;
  /** Direction buttons Mario is holding (Lakitu follows the player's intention). */
  playerLeft = false; playerRight = false;
  private readonly solidCount: Uint8Array;
  private readonly blocks = new Map<number, LevelEntity>();
  /** Loose coins of the map (3C.4), for fast overlap checks. */
  readonly coins: LevelEntity[];
  private readonly coinCells = new Map<number, LevelEntity>();

  constructor(area: Area, state: GameState = new GameState()) {
    this.area = area;
    this.state = state;
    this.entities = buildEntities(area);
    this.solidCount = new Uint8Array(area.cols * area.rows);
    for (const e of this.entities) if (e.solid) this.solidCount[e.row * area.cols + e.col]!++;
    initBlocks(this);
    const f = buildFlag(this);
    this.pole = f.pole; this.castle = f.castle;
    this.coins = this.entities.filter((e) => e.kind === 'coin');
    for (const e of this.coins) this.coinCells.set(e.row * area.cols + e.col, e);
  }

  private platformsReady = false;
  initPlatforms(difficulty: Difficulty, levNum = 0): void {
    if (this.platformsReady) return;
    this.platformsReady = true;
    const b = buildPlatforms(this.entities, this.area, difficulty, levNum);
    this.platforms = b.platforms; this.pulleys = b.pulleys;
    for (const pu of this.pulleys) pu.onBreak = (x, y) => this.onPulleyBreak?.(x, y);
    this.teleporters = buildTeleporters(this.entities);
    this.springs = this.entities.filter((e) => e.kind === 'spring').map((e) => new Spring(e));
  }

  /** Moves every platform (pulleys first); runs before Mario steps so he can be carried. */
  advancePlatforms(dt: number): void {
    for (const p of this.pulleys) p.drive(dt);
    for (const p of this.platforms) p.advance(dt);
    if (this.platforms.some((p) => p.removed)) this.platforms = this.platforms.filter((p) => !p.removed);
  }

  coinAt(col: number, row: number): LevelEntity | undefined { return this.coinCells.get(row * this.area.cols + col); }

  /** Picks up every coin overlapping the box; returns how many (the caller awards them). */
  collectCoins(x0: number, y0: number, x1: number, y1: number): number {
    let n = 0;
    for (const e of this.coins) {
      if (e.removed || e.x >= x1 || e.x + e.w <= x0 || e.y >= y1 || e.y + e.h <= y0) continue;
      this.remove(e); n++;
    }
    return n;
  }

  /** True if the tile blocks movement. Out-of-range cells are the caller's business (walls, pits). */
  solidAt(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.area.cols || row >= this.area.rows) return false;
    return this.solidCount[row * this.area.cols + col]! > 0;
  }

  indexBlock(e: LevelEntity): void { this.blocks.set(e.row * this.area.cols + e.col, e); }

  /** Brick or item block in a cell (even spent or still invisible), if it still exists. */
  blockAt(col: number, row: number): LevelEntity | undefined {
    if (col < 0 || row < 0 || col >= this.area.cols || row >= this.area.rows) return undefined;
    const e = this.blocks.get(row * this.area.cols + col);
    return e && !e.removed ? e : undefined;
  }

  /** A brick that was broken (its entity is gone): views rebuilt later (theme / skin change) must not draw it again. */
  brokenBlockAt(col: number, row: number): boolean {
    const e = this.blocks.get(row * this.area.cols + col);
    return !!e && e.removed;
  }

  /** An invisible block that has not been revealed yet (it collides only when hit from below). */
  hiddenBlockAt(col: number, row: number): LevelEntity | undefined {
    const e = this.blockAt(col, row);
    return e && e.block && !e.block.revealed ? e : undefined;
  }

  spawnItem(item: string, block: LevelEntity): void { this.itemSpawner?.(item, block); }

  /** Block.hitObjectsAbove: things standing on a bounced/broken block react (pickups hop). */
  hitObjectsAbove(block: LevelEntity): void {
    for (const a of this.actors) {
      if (a instanceof Pickup && !a.removed) a.onBlockHit(block);
      else if (a instanceof Enemy && !a.removed) a.onBlockHit(this, block);
    }
    // Coin.gBounceHit: a loose coin standing on the block is collected as a flying coin (counts like any coin).
    const coin = this.coinAt(block.col, block.row - 1);
    if (coin && !coin.removed) {
      this.remove(coin);
      this.add(new FlyingCoin(coin.x, coin.y));
      this.state.addCoin();
    }
  }

  add(e: LevelEntity | Actor): void {
    if ('col' in e) {
      this.entities.push(e);
      if (e.solid) this.setSolid(e, 1);
    } else this.actors.push(e);
  }

  remove(e: LevelEntity | Actor): void {
    if (e.removed) return;
    e.removed = true;
    if ('col' in e && e.solid) this.setSolid(e, -1);
  }

  /** Changes whether an entity blocks (e.g. an emptied invisible block becoming solid). */
  setEntitySolid(e: LevelEntity, solid: boolean): void {
    if (e.removed || e.solid === solid) return;
    this.setSolid(e, solid ? 1 : -1);
    e.solid = solid;
  }

  private setSolid(e: LevelEntity, d: 1 | -1): void {
    const i = e.row * this.area.cols + e.col;
    if (i >= 0 && i < this.solidCount.length) this.solidCount[i]! += d;
  }

  byKind(kind: EntityKind): LevelEntity[] { return this.entities.filter((e) => !e.removed && e.kind === kind); }

  /** Fixed-step update of dynamic entities and actors, and purge of the dead ones. */
  update(dt: number): void {
    this.time += dt;
    let deadE = false;
    for (const e of this.entities) {
      if (e.removed) { deadE = true; continue; }
      if (e.block) updateBlock(this, e, dt);
      e.update?.(dt);
    }
    // Actors may add new actors while updating: iterate by index so new ones start next step.
    const n = this.actors.length;
    for (let i = 0; i < n; i++) { const a = this.actors[i]!; if (!a.removed) a.update(dt, this); }
    for (const sp of this.springs) sp.update(dt, this);
    if (deadE) this.purge(this.entities);
    if (this.actors.some((a) => a.removed)) this.purge(this.actors);
  }

  private purge<T extends { removed: boolean }>(list: T[]): void {
    let j = 0;
    for (let i = 0; i < list.length; i++) if (!list[i]!.removed) list[j++] = list[i]!;
    list.length = j;
  }
}
