/**
 * Bricks and item blocks (Phase 3B). AS3 source: ground/Brick.as, ground/ItemBlock.as and the
 * `gBounceArr` selection in level/Level.as.
 *
 * Rules ported:
 *  - A block is hit when Mario's head bumps into it while rising. Among all blocks bumped in the same step only the one
 *    closest to Mario's centre reacts (so a jump under two blocks hits one).
 *  - Small Mario (brickState BOUNCER) only bounces bricks; big Mario (BRICK_BREAKER) breaks empty bricks (+50 points).
 *  - A bounce moves the block up with vy = -150 px/s under gravity 1000; item blocks become spent at once ("hitMoving")
 *    and rest ("hitResting") when the bounce ends; non-coin items come out when the bounce ends.
 *  - ItemBlock without item or with MultiCoin holds a single coin; a Brick with MultiCoin gives up to 15 coins in 6 s
 *    (the hit after the timer expires, or the 15th, is the last).
 *  - Invisible blocks only react to hits from below and then become solid.
 */
import type { LevelEntity } from './levelEntities.ts';
import { BrickPiece, FlyingCoin } from './actors.ts';
import { BREAK_BRICK_SCORE } from './gameState.ts';
import type { World } from './world.ts';
import { TILE } from './tiles.ts';

export const BOUNCE_GRAVITY = 1000;
export const BOUNCE_PWR = 150;
export const COIN_BRICK_MAX_COINS = 15;
export const COIN_BRICK_TIME = 6;

export type BrickState = 'none' | 'bouncer' | 'breaker';
export type BlockVisual = 'normal' | 'hitMoving' | 'hitResting' | 'hitRestingInvisible' | 'hidden';

export const IT_COIN = 'Coin';
export const IT_MULTI_COIN = 'MultiCoin';

export interface BlockState {
  item: string | null;
  bouncing: boolean;
  /** Vertical offset in px (<= 0 while the block is up). */
  offY: number;
  vy: number;
  /** Item blocks and last-hit coin bricks: no more hits. */
  spent: boolean;
  /** Invisible blocks start unrevealed. */
  revealed: boolean;
  coinCount: number;
  lastHit: boolean;
  /** Seconds left on the coin-brick timer (-1 = not running). */
  timer: number;
  /** Item that comes out when the current bounce ends. */
  pendingItem: string | null;
}

export function isBlock(e: LevelEntity): boolean { return e.kind === 'brick' || e.kind === 'itemBlock'; }

export function initBlocks(world: World): void {
  for (const e of world.entities) {
    if (!isBlock(e)) continue;
    let item: string | null = e.contained ?? null;
    if (e.kind === 'itemBlock' && (!item || item === IT_MULTI_COIN)) item = IT_COIN;
    e.block = { item, bouncing: false, offY: 0, vy: 0, spent: false, revealed: !e.invisible, coinCount: 0, lastHit: false, timer: -1, pendingItem: null };
    world.indexBlock(e);
  }
}

export function visualOf(e: LevelEntity): BlockVisual {
  const b = e.block;
  if (!b || e.removed) return 'hidden';
  if (!b.revealed) return 'hidden';
  if (b.spent) return b.bouncing ? 'hitMoving' : e.invisible ? 'hitRestingInvisible' : 'hitResting';
  return 'normal';
}

function startBounce(world: World, e: LevelEntity): void {
  const b = e.block!; b.bouncing = true; b.offY = 0; b.vy = -BOUNCE_PWR;
  world.hitObjectsAbove(e);
  world.state.sfx.add('hitCeiling');
}

function spawnCoin(world: World, e: LevelEntity): void {
  world.add(new FlyingCoin(e.x, e.y));
  world.state.addCoin();
}

/** Brick.bounce(): the block reacts to a hit (also used by projectiles/attacks later). */
export function bounce(world: World, e: LevelEntity): void {
  if (world.state.cheats.alwaysBreakBricks && e.kind === 'brick' && e.block && !e.block.item && !e.removed && !e.block.spent) { breakBrick(world, e); return; }
  const b = e.block;
  if (!b || e.removed || b.spent) return;
  if (!b.revealed) { b.revealed = true; world.setEntitySolid(e, true); }
  if (!b.item) { startBounce(world, e); return; }
  startBounce(world, e);
  if (b.item === IT_MULTI_COIN) {
    spawnCoin(world, e);
    b.coinCount++;
    if (b.coinCount >= COIN_BRICK_MAX_COINS) b.lastHit = true;
    if (b.lastHit) { b.spent = true; b.timer = -1; }
    else if (b.timer < 0) b.timer = COIN_BRICK_TIME;
  } else if (b.item === IT_COIN) {
    spawnCoin(world, e);
    b.spent = true;
  } else {
    b.spent = true;
    b.pendingItem = b.item;
  }
}

/** Brick.breakBrick(): only empty bricks break; others just bounce. */
export function breakBrick(world: World, e: LevelEntity): void {
  const b = e.block;
  if (!b || e.removed || b.spent) return;
  if (b.item) { bounce(world, e); return; }
  world.remove(e);
  world.hitObjectsAbove(e);
  for (const c of ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const) world.add(new BrickPiece(c, e.x, e.y));
  world.state.addPoints(BREAK_BRICK_SCORE);
  world.state.tally.bricks++;
  world.state.sfx.add('brickBreak');
}

/** Brick.hitCharacterBounceOrBreak() */
export function hitBlock(world: World, e: LevelEntity, brickState: BrickState): void {
  if (!e.block?.item && brickState === 'breaker' && e.kind === 'brick') breakBrick(world, e);
  else bounce(world, e);
}

/**
 * Level.as gBounceArr: among the blocks bumped in this step choose the one closest to Mario's centre.
 * `hits` are tile cells; `marioX` is Mario's centre in px.
 */
export function processHeadHits(world: World, hits: readonly { col: number; row: number }[], marioX: number, brickState: BrickState): LevelEntity | null {
  if (brickState === 'none' || hits.length === 0) return null;
  let best: LevelEntity | null = null, bestD = Infinity;
  for (const h of hits) {
    const e = world.blockAt(h.col, h.row);
    if (!e || e.removed) continue;
    const d = Math.abs(marioX - (e.x + TILE / 2));
    if (d < bestD) { best = e; bestD = d; }
  }
  if (best) hitBlock(world, best, brickState);
  return best;
}

export function updateBlock(world: World, e: LevelEntity, dt: number): void {
  const b = e.block;
  if (!b || e.removed) return;
  if (b.timer >= 0) { b.timer -= dt; if (b.timer <= 0) { b.timer = -1; b.lastHit = true; } }
  if (!b.bouncing) return;
  b.offY += b.vy * dt;
  b.vy += BOUNCE_GRAVITY * dt;
  if (b.offY >= 0) {
    b.offY = 0; b.bouncing = false; b.vy = 0;
    if (b.pendingItem) { const it = b.pendingItem; b.pendingItem = null; world.spawnItem(it, e); }
  }
}
