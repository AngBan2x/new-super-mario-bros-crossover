/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { GameState, HeroEntity, PickupEntity, TileData } from '../types';
import { soundManager } from '../utils/audio';
import { assets } from './assets';
import {
  spawnBrickDebris,
  spawnCoinPop,
  spawnExplosion,
  spawnFirework,
  spawnScoreEffect,
  spawnStarBurst,
} from './effects';
import { InputSnapshot, isJustPressed } from './input';
import { cancelSophiaWallTransition, detachSophiaFromCeiling, detachSophiaFromSurface, attachSophiaToSurfaceImmediately, canSophiaTransitionToSurface, evaluateSophiaGroundContact, evaluateSophiaHorizontalSurfaceClimb, evaluateSophiaVerticalWallClimb, getSophiaGeometry, getSophiaWorldHitbox, getSophiaWallPlatformTransition, mapSophiaDirectionalInput, startSophiaWallTransition, updateSophiaCameraOffset, updateSophiaTangentialVelocity, updateSophiaWallTransitionOffset } from './sophia';
import { nextUid } from './levels';

export interface PhysicsCallbacks {
  onChangeArea: (destAreaId: string, pipeNum: number) => void;
  onLevelClear: () => void;
  onPlayerDeath: () => void;
}

export function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function isSolidTileKind(kind: string, includeHidden = false, revealed = true): boolean {
  if (!includeHidden && !revealed) return false;
  return (
    kind === 'ground' ||
    kind === 'brick' ||
    kind === 'qblock' ||
    kind === 'hard' ||
    kind === 'pipe_tl' ||
    kind === 'pipe_tr' ||
    kind === 'pipe_bl' ||
    kind === 'pipe_br' ||
    kind === 'pipe_hl' ||
    kind === 'pipe_hr' ||
    kind === 'bridge' ||
    kind === 'blaster' ||
    kind === 'ice_block'
  );
}

export const CORNER_ROUNDING_AMOUNT = 9;
const SCREEN_UNWALKABLE_BUFFER = 6;
const WIN_SONG_DURATIONS_MS: Record<HeroEntity['type'], number> = {
  mario: 5400,
  luigi: 5400,
  link: 4200,
  megaman: 5480,
  bass: 5480,
  samus: 4250,
  simon: 4080,
  bill: 3730,
  ryu: 4000,
  sophia: 3000,
};

/**
 * Resolve a visible, grid-backed Ground at the exact coordinates used by
 * GroundNestedColumnDictionary.getGroundAt(). Off-grid platforms are separate.
 */
export function getSophiaVisibleGridGround(
  state: GameState,
  point: { x: number; y: number }
): TileData | null {
  if (point.x % TILE_SIZE !== 0 || point.y % TILE_SIZE !== 0) return null;
  const col = point.x / TILE_SIZE;
  const row = point.y / TILE_SIZE;
  if (col < 0 || col >= state.cols || row < 0 || row >= state.rows) return null;
  if (!isSolidAt(state, col, row)) return null;
  return state.tiles[row][col];
}

/** Collision bounds shared by combat, hazards and the physics solver. */
export function getHeroCollisionBounds(player: HeroEntity): {
  left: number; top: number; right: number; bottom: number;
} {
  return player.type === 'sophia'
    ? getSophiaWorldHitbox(player)
    : {
        left: player.x - player.width / 2,
        top: player.y - player.height,
        right: player.x + player.width / 2,
        bottom: player.y,
      };
}



/** Port Sophia.groundOnSide() for the opposite face of a wall-attached tile. */
function resolveSophiaSideContact(state: GameState, player: HeroEntity): boolean {
  if (player.type !== 'sophia') return false;
  const geometry = getSophiaGeometry(player);
  if (!geometry.vertical || geometry.support === 'none') return false;
  const hitbox = getSophiaWorldHitbox(player);
  const side = geometry.orientation === 'left-wall' ? 'right' : 'left';
  const col = geometry.orientation === 'left-wall'
    ? Math.floor(hitbox.right / TILE_SIZE)
    : Math.floor((hitbox.left - 0.01) / TILE_SIZE);
  const firstRow = Math.floor((hitbox.top + 0.01) / TILE_SIZE);
  const lastRow = Math.floor((hitbox.bottom - 0.01) / TILE_SIZE);
  const target = geometry.orientation === 'left-wall' ? 'right-wall' : 'left-wall';

  for (let row = firstRow; row <= lastRow; row++) {
    const point = { x: col * TILE_SIZE, y: row * TILE_SIZE };
    if (!getSophiaVisibleGridGround(state, point)) continue;
    const adjacent = {
      x: point.x + (geometry.orientation === 'left-wall' ? -TILE_SIZE : TILE_SIZE),
      y: point.y,
    };
    const decision = evaluateSophiaGroundContact({
      kind: 'side',
      orientation: geometry.orientation,
      side,
      groundVisible: true,
      adjacentGroundVisible: Boolean(getSophiaVisibleGridGround(state, adjacent)),
      onGround: player.onGround,
      engagedHover: player.sophiaHovering,
      underWater: player.inWater,
      jumpRise: player.jumpRise,
      canAttachToWall: canSophiaTransitionToSurface(player, target),
    });
    if (decision.target && decision.action.startsWith('attach-')) {
      const ground = {
        left: point.x, top: point.y,
        right: point.x + TILE_SIZE, bottom: point.y + TILE_SIZE,
      };
      if (attachSophiaToSurfaceImmediately(player, decision.target, ground)) return true;
    }
  }

  for (const platform of state.platforms) {
    if (player.onPlatform && player.standingPlatformId === platform.id) continue;
    const verticalOverlap = hitbox.bottom > platform.y && hitbox.top < platform.y + platform.height;
    const sideOverlap = geometry.orientation === 'left-wall'
      ? hitbox.right >= platform.x && hitbox.left < platform.x + platform.width
      : hitbox.left <= platform.x + platform.width && hitbox.right > platform.x;
    if (!verticalOverlap || !sideOverlap) continue;
    const centerY = (Math.max(hitbox.top, platform.y) + Math.min(hitbox.bottom, platform.y + platform.height)) / 2;
    const adjacentX = geometry.orientation === 'left-wall'
      ? Math.floor((platform.x - TILE_SIZE) / TILE_SIZE) * TILE_SIZE
      : Math.floor((platform.x + platform.width) / TILE_SIZE) * TILE_SIZE;
    const adjacentY = Math.floor(centerY / TILE_SIZE) * TILE_SIZE;
    const decision = evaluateSophiaGroundContact({
      kind: 'side',
      orientation: geometry.orientation,
      side,
      groundVisible: true,
      adjacentGroundVisible: Boolean(getSophiaVisibleGridGround(state, { x: adjacentX, y: adjacentY })),
      onGround: player.onGround,
      engagedHover: player.sophiaHovering,
      underWater: player.inWater,
      jumpRise: player.jumpRise,
      canAttachToWall: canSophiaTransitionToSurface(player, target),
    });
    if (decision.target && decision.action.startsWith('attach-')) {
      if (attachSophiaToSurfaceImmediately(
        player,
        decision.target,
        { left: platform.x, top: platform.y, right: platform.x + platform.width, bottom: platform.y + platform.height },
        { id: platform.id, x: platform.x, y: platform.y }
      )) return true;
    }
  }
  return false;
}

/** Match Sophia.checkState()'s three-point support scan before detaching. */
function hasSophiaAttachedGridSupport(state: GameState, player: HeroEntity): boolean {
  const orientation = getSophiaGeometry(player).orientation;
  const bounds = getSophiaWorldHitbox(player);
  const grid = (value: number) => Math.floor(value / TILE_SIZE) * TILE_SIZE;
  const points = orientation === 'left-wall'
    ? [bounds.bottom, player.y, bounds.top].map(y => ({ x: grid(bounds.left - TILE_SIZE), y: grid(y) }))
    : orientation === 'right-wall'
      ? [bounds.bottom, player.y, bounds.top].map(y => ({ x: grid(bounds.right), y: grid(y) }))
      : orientation === 'ceiling'
        ? [bounds.left, player.x, bounds.right].map(x => ({ x: grid(x), y: grid(bounds.top - TILE_SIZE) }))
        : [];
  return points.some(point => getSophiaVisibleGridGround(state, point) !== null);
}


/** Port Sophia.groundBelow() when an attached ceiling has visible ground beneath it. */
function resolveSophiaCeilingContact(state: GameState, player: HeroEntity): boolean {
  if (player.type !== 'sophia' || getSophiaGeometry(player).orientation !== 'ceiling') return false;
  const hitbox = getSophiaWorldHitbox(player);
  const row = Math.floor((hitbox.bottom + 0.01) / TILE_SIZE);
  const firstCol = Math.floor((hitbox.left + 2) / TILE_SIZE);
  const lastCol = Math.floor((hitbox.right - 2) / TILE_SIZE);
  for (let col = firstCol; col <= lastCol; col++) {
    const point = { x: col * TILE_SIZE, y: row * TILE_SIZE };
    if (!getSophiaVisibleGridGround(state, point)) continue;
    const decision = evaluateSophiaGroundContact({
      kind: 'below', orientation: 'ceiling', groundVisible: true,
      hasPlatformSupport: player.onPlatform, groundIsPlatform: false,
    });
    if (decision.action === 'detach') {
      detachSophiaFromCeiling(player);
      // groundBelow() detaches from ST_CLIMB, whose original callback keeps onGround true.
      player.onGround = true;
      return true;
    }
  }

  for (const platform of state.platforms) {
    if (
      hitbox.right > platform.x && hitbox.left < platform.x + platform.width &&
      hitbox.bottom >= platform.y && hitbox.top < platform.y + platform.height
    ) {
      const decision = evaluateSophiaGroundContact({
        kind: 'below', orientation: 'ceiling', groundVisible: true,
        hasPlatformSupport: player.onPlatform, groundIsPlatform: true,
      });
      if (decision.action === 'detach') {
        detachSophiaFromCeiling(player);
        player.onGround = true;
        return true;
      }
    }
  }
  return false;
}

/** Run Sophia.checkWallsForClimb() after surface movement and collision resolution. */
function evaluateSophiaSurfaceMovement(state: GameState, player: HeroEntity, input: InputSnapshot): void {
  if (
    player.type !== 'sophia' || player.sophiaWallTransitionActive ||
    player.climbingVine || player.sophiaHovering || player.goalState
  ) return;

  const geometry = getSophiaGeometry(player);
  if (geometry.support === 'none') return;
  if (
    geometry.orientation !== 'floor' &&
    !player.onPlatform &&
    !hasSophiaAttachedGridSupport(state, player)
  ) {
    detachSophiaFromSurface(player);
    return;
  }
  if (geometry.orientation === 'floor' && !player.onGround && !player.onPlatform) return;

  const hitbox = getSophiaWorldHitbox(player);
  const localInput = mapSophiaDirectionalInput(input, geometry.orientation);
  const getVisibleGround = (point: { x: number; y: number }) => {
    const ground = getSophiaVisibleGridGround(state, point);
    if (!ground) return null;
    return {
      left: point.x,
      top: point.y,
      right: point.x + TILE_SIZE,
      bottom: point.y + TILE_SIZE,
    };
  };

  let evaluation:
    | ReturnType<typeof evaluateSophiaVerticalWallClimb>
    | ReturnType<typeof evaluateSophiaHorizontalSurfaceClimb>;
  let transitionPlatform: { id: string; x: number; y: number } | undefined;
  if (geometry.vertical) {
    const platform = player.onPlatform && player.standingPlatformId
      ? state.platforms.find(candidate => candidate.id === player.standingPlatformId)
      : undefined;
    if (platform) {
      transitionPlatform = { id: platform.id, x: platform.x, y: platform.y };
      const target = getSophiaWallPlatformTransition(localInput);
      const clip = assets.getClip('Sophia');
      const startFrame = clip?.labels?.wallTransStart;
      const endFrame = clip?.labels?.wallTransEnd;
      if (target && startFrame !== undefined && endFrame !== undefined) {
        if (startSophiaWallTransition(
          player,
          target,
          { left: platform.x, top: platform.y, right: platform.x + platform.width, bottom: platform.y + platform.height },
          false,
          startFrame,
          endFrame,
          transitionPlatform
        )) return;
      }
    }
    evaluation = evaluateSophiaVerticalWallClimb({
      orientation: geometry.orientation as 'left-wall' | 'right-wall',
      x: player.x,
      y: player.y,
      centerY: (hitbox.top + hitbox.bottom) / 2,
      velocityY: player.vy,
      scaleX: geometry.scaleX,
      checkZeroVelocity: false,
      input: localInput,
      getVisibleGround,
    });
  } else {
    const platform = player.onPlatform && player.standingPlatformId
      ? state.platforms.find(candidate => candidate.id === player.standingPlatformId)
      : undefined;
    if (platform) transitionPlatform = { id: platform.id, x: platform.x, y: platform.y };
    evaluation = evaluateSophiaHorizontalSurfaceClimb({
      orientation: geometry.orientation as 'floor' | 'ceiling',
      x: player.x,
      y: player.y,
      centerX: (hitbox.left + hitbox.right) / 2,
      velocityX: player.vx,
      scaleX: geometry.scaleX,
      checkZeroVelocity: false,
      input: localInput,
      getVisibleGround,
      platform: platform
        ? {
            left: platform.x,
            width: platform.width,
            top: platform.y,
            bottom: platform.y + platform.height,
          }
        : undefined,
    });
  }

  if (evaluation.transition && evaluation.transitionGround) {
    const inverted = evaluation.path === 'inverted';
    const clip = assets.getClip('Sophia');
    const labels = clip?.labels;
    const startFrame = labels?.[inverted ? 'wallTransInvStart' : 'wallTransStart'];
    const endFrame = labels?.[inverted ? 'wallTransInvEnd' : 'wallTransEnd'];
    if (startFrame !== undefined && endFrame !== undefined) {
      startSophiaWallTransition(
        player,
        evaluation.transition,
        evaluation.transitionGround,
        inverted,
        startFrame,
        endFrame,
        transitionPlatform
      );
    }
    return;
  }

  if ('snapY' in evaluation && evaluation.snapY !== null) {
    player.y = evaluation.snapY;
    if (evaluation.stopVerticalVelocity) player.vy = 0;
  }
  if ('snapX' in evaluation && evaluation.snapX !== null) {
    player.x = evaluation.snapX;
    if (evaluation.stopHorizontalVelocity) player.vx = 0;
  }
}

export function isSolidAt(state: GameState, col: number, row: number): boolean {
  if (col < 0 || col >= state.cols) return true;
  if (row < 0) return false;
  if (row >= state.rows) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;
  if (tile.hidden && !tile.revealed) return false;
  return isSolidTileKind(tile.kind, false, tile.revealed !== false);
}

export function getHeroCrouchHeight(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'samus':
    case 'simon':
    case 'ryu':
    case 'sophia':
      return 31;
    default:
      return 30;
  }
}

export function getHeroHitboxDimensions(p: HeroEntity): { width: number; height: number } {
  const meta = CHAR_META[p.type];
  if (p.morphBall) {
    return { width: meta.baseWidth, height: 26 };
  }
  if (p.crouching || p.slideTimer > 0) {
    return { width: meta.baseWidth, height: getHeroCrouchHeight(p.type) };
  }
  return {
    width: meta.baseWidth,
    height: p.powerTier > 0 ? meta.tallHeight : meta.baseHeight,
  };
}

export function canOccupyBox(
  state: GameState,
  x: number,
  y: number,
  width: number,
  height: number
): boolean {
  const halfW = width / 2;
  const leftCol = Math.floor((x - halfW + 2) / TILE_SIZE);
  const rightCol = Math.floor((x + halfW - 2) / TILE_SIZE);
  const topRow = Math.floor((y - height + 1) / TILE_SIZE);
  const botRow = Math.floor((y - 3) / TILE_SIZE);
  for (let r = topRow; r <= botRow; r++) {
    for (let c = leftCol; c <= rightCol; c++) {
      if (isSolidAt(state, c, r)) {
        return false;
      }
    }
  }
  return true;
}

/** Determine exact pickup kind to spawn when hitting a block based on hero state + AS3 PickupInfo. */
export function resolveBlockPickupKind(itemName: string, player: HeroEntity): string {
  const lower = itemName.toLowerCase();
  // Level XML stores pickup identifiers with their original UPG_ prefix.
  const normalized = lower.startsWith('upg_') ? lower.slice(4) : lower;
  if (normalized === 'coin' || normalized === 'multicoin') return 'coin';
  if (normalized === 'star') return 'star';
  if (normalized === 'oneupmushroom' || lower === '1up') return 'oneUp';
  if (normalized === 'poisonmushroom') return 'poisonMushroom';
  if (normalized === 'vine') return 'vine';
  if (normalized === 'hammer') return 'hammer';
  if (normalized === 'clock') return 'clock';
  if (normalized === 'wing') return 'wing';
  if (normalized === 'hudsonbee') return 'hudsonBee';
  if (normalized === 'atom') return 'atom';
  if (normalized === 'explodingrabbit') return 'explodingRabbit';

  if (normalized === 'mushroom') {
    if (player.type === 'mario' || player.type === 'luigi') {
      return player.powerTier === 0 ? 'mushroom' : 'fireFlower';
    }
    return 'mushroom';
  }
  if (normalized === 'fireflower') {
    if (player.type === 'mario' || player.type === 'luigi') {
      return player.powerTier === 0 ? 'mushroom' : 'fireFlower';
    }
    return 'fireFlower';
  }
  return itemName || 'mushroom';
}

export function spawnPickupFromBlock(state: GameState, itemName: string, col: number, row: number): void {
  const resolved = resolveBlockPickupKind(itemName, state.player);
  const cx = col * TILE_SIZE + TILE_SIZE / 2;
  const topY = row * TILE_SIZE;

  if (resolved === 'coin') {
    state.coins += 1;
    if (state.coins >= 100) {
      state.coins -= 100;
      state.lives += 1;
      soundManager.playSound('1up');
      spawnScoreEffect(state, cx, topY - 12, 0, '1UP');
    } else {
      soundManager.playSound('coin');
    }
    spawnCoinPop(state, cx, topY - 6);
    return;
  }

  if (resolved === 'vine') {
    soundManager.playSound('vine');
    state.vines.push({
      id: nextUid('vine'),
      x: cx,
      y: topY,
      topY: topY - 8,
      targetTopY: Math.max(TILE_SIZE, topY - TILE_SIZE * 7),
      active: true,
    });
    return;
  }

  soundManager.playSound('powerupAppear');

  const bounces = resolved === 'star' || resolved === 'clock' || resolved === 'wing';
  const movesHorizontally =
    resolved === 'mushroom' ||
    resolved === 'oneUp' ||
    resolved === 'poisonMushroom' ||
    resolved === 'star';

  const pickup: PickupEntity = {
    id: nextUid('pk'),
    kind: resolved,
    x: cx,
    y: topY,
    vx: movesHorizontally ? 85 : 0,
    vy: bounces ? -240 : 0,
    width: 26,
    height: 28,
    emergeTimer: 0.36,
    emergeStartY: topY + TILE_SIZE,
    bounces,
    gravityScale: movesHorizontally || bounces ? 1 : 0,
    age: 0,
    collected: false,
  };
  state.pickups.push(pickup);
}

export function hitBlockFromBelow(state: GameState, col: number, row: number, canBreakBrick: boolean): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;

  // Reveal invisible block on upward head-hit
  if (tile.hidden && !tile.revealed) {
    tile.revealed = true;
    tile.hidden = false;
  }

  if (tile.kind === 'brick' || tile.kind === 'qblock') {
    // Check if there are enemies standing directly above this block and launch/kill them!
    const blockLeft = col * TILE_SIZE;
    const blockRight = blockLeft + TILE_SIZE;
    const blockTop = row * TILE_SIZE;
    for (const en of state.enemies) {
      if (en.state === 'dead' || en.state === 'squished') continue;
      if (en.x + en.width / 2 > blockLeft && en.x - en.width / 2 < blockRight && Math.abs(en.y - blockTop) < 10) {
        en.vy = -260;
        en.hp = 0;
        en.state = 'dead';
        en.stateTimer = 0.8;
        en.gravityAffected = true;
        soundManager.playSound('kick');
        spawnScoreEffect(state, en.x, en.y - 24, en.scoreValue);
      }
    }

    if (tile.item && (tile.coinsLeft ?? 0) > 0) {
      tile.bumpOffset = -10;
      tile.bumpVel = 80;
      const itemToSpawn = tile.item;
      tile.coinsLeft = (tile.coinsLeft ?? 1) - 1;
      if (tile.coinsLeft <= 0) {
        tile.kind = 'hard';
        tile.used = true;
        tile.token = 'groundBlock';
        tile.variant = 'groundBlock';
        tile.item = undefined;
      }
      spawnPickupFromBlock(state, itemToSpawn, col, row);
      return true;
    }

    if (tile.kind === 'brick') {
      if (canBreakBrick) {
        tile.kind = 'empty';
        tile.broken = true;
        soundManager.playSound('brickBreak');
        spawnBrickDebris(state, col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
        state.score += 50;
      } else {
        tile.bumpOffset = -9;
        tile.bumpVel = 75;
        soundManager.playSound('bump');
      }
      return true;
    }
  }

  soundManager.playSound('bump');
  return false;
}

export function damagePlayer(state: GameState, sourceX?: number, forceKill = false): void {
  const p = state.player;
  if (p.dead || p.goalState || p.pipeState) return;
  if (!forceKill && (p.invulnTimer > 0 || p.starTimer > 0 || state.activeCheats?.invincible)) return;

  if (!forceKill && (p.powerTier > 0 || p.hp > 1)) {
    if (p.hp > 1) {
      p.hp -= 1;
    }
    if (p.powerTier > 0) {
      p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      if (p.powerTier === 0 && (p.type === 'mario' || p.type === 'luigi')) {
        p.height = CHAR_META[p.type].baseHeight;
      }
    }
    p.invulnTimer = p.type === 'mario' || p.type === 'luigi' ? 2.5 : 1.25;

    // Character.as damage handling is specialized by character. MarioBase
    // does not apply a physical boost; other originals use distinct impulses.
    const knockbackDir = sourceX !== undefined
      ? (p.x < sourceX ? -1 : 1)
      : (p.facing > 0 ? -1 : 1);
    switch (p.type) {
      case 'mario':
      case 'luigi':
        break;
      case 'link':
        p.vx = knockbackDir * 500;
        break;
      case 'samus':
        p.vx = knockbackDir * 185;
        if (p.onGround) p.vy = -250;
        break;
      case 'simon':
        p.vx = knockbackDir * 565;
        p.vy = -300;
        p.onGround = false;
        break;
      case 'ryu':
        p.vx = knockbackDir * 150;
        p.vy = -385;
        p.onGround = false;
        break;
      case 'megaman':
      case 'bass':
        p.vx = knockbackDir * 80;
        p.vy = 0;
        break;
      case 'sophia': {
        const geometry = getSophiaGeometry(p);
        if (p.sophiaWallTransitionActive) {
          cancelSophiaWallTransition(p);
        } else if (geometry.orientation !== 'floor') {
          detachSophiaFromSurface(p);
        } else if (p.onGround) {
          p.vx = knockbackDir * (p.vx === 0 ? 1000 : 50);
        }
        break;
      }
      case 'bill':
        // Bill's source damage response freezes the character; it has no
        // physical knockback impulse.
        break;
      default:
        // Characters without a verified source-specific impulse are not
        // given the former generic, non-original knockback.
        break;
    }
    soundManager.playSound('powerdown');
    return;
  }

  p.dead = true;
  p.deathTimer = 2.0;
  p.vy = -520;
  p.vx = 0;
  p.crouching = false;
  p.morphBall = false;
  soundManager.stopAllLoops();
  soundManager.stopBgm();
  soundManager.playSound('die');
}

export function findGoalBonus(flagHeightRatio: number): number {
  if (flagHeightRatio >= 0.9) return 5000;
  if (flagHeightRatio >= 0.65) return 2000;
  if (flagHeightRatio >= 0.4) return 800;
  if (flagHeightRatio >= 0.2) return 400;
  return 100;
}

function beginGoalCelebration(state: GameState, p: HeroEntity, targetX: number, fireworkDigit: number): void {
  if (!p.goalState) return;
  p.goalState.phase = 'celebrating';
  p.goalState.timer = 0;
  const fireworkCount = state.flagpole && !state.activeCheats?.infiniteTime &&
    (fireworkDigit === 1 || fireworkDigit === 3 || fireworkDigit === 6)
    ? fireworkDigit
    : 0;
  if (fireworkCount > 0) {
    const offsets = [
      [-TILE_SIZE, -TILE_SIZE * 4],
      [-TILE_SIZE * 3, -TILE_SIZE],
      [TILE_SIZE * 3, -TILE_SIZE * 3],
      [TILE_SIZE * 3, 0],
      [0, -TILE_SIZE * 3],
      [-TILE_SIZE * 3, -TILE_SIZE],
    ];
    const baseX = state.castleFlag?.x ?? targetX;
    const baseY = (state.castleFlag?.y ?? p.y - TILE_SIZE * 4) - TILE_SIZE;
    const levelNum = Number(state.levelId.split('-').pop());
    p.goalState.fireworkPositions = offsets.slice(0, fireworkCount).map(([x, y]) => ({
      x: baseX + x + (levelNum === 3 ? TILE_SIZE : 0),
      y: baseY + y,
    }));
    p.goalState.fireworkIndex = 1;
    p.goalState.fireworkTimer = 0;
    p.goalState.fireworksFinished = false;
    const first = p.goalState.fireworkPositions[0];
    spawnFirework(state, first.x, first.y);
    state.score += 500; // ScoreValue.FIREWORK
  } else {
    p.goalState.celebrationDuration = state.flagpole ? 2 : 3.5;
  }
}

function updateMovingPlatforms(state: GameState, p: HeroEntity, dt: number): void {
  updateMovingPlatforms(state, p, dt);

  // Platforms update after player collision in this port. Apply their exact
  // post-collision displacement now so the hero ends each frame on the visible
  // platform, matching the original Level loop's updateGround-before-collision order.
  if (p.onPlatform && p.standingPlatformId) {
    const support = state.platforms.find((platform) => platform.id === p.standingPlatformId);
    if (support) {
      p.x += support.x - (p.standingPlatformX ?? support.x);
      p.y += support.y - (p.standingPlatformY ?? support.y);
      p.standingPlatformX = support.x;
      p.standingPlatformY = support.y;
    } else {
      p.onPlatform = false;
      p.standingPlatformId = undefined;
      p.standingPlatformX = undefined;
      p.standingPlatformY = undefined;
    }
  }

  if (p.goalState?.phase === 'walking') {
    const targetX = state.castleDoor?.x ?? (
      state.flagpole ? state.flagpole.x + TILE_SIZE * 5 : state.worldWidth - TILE_SIZE * 3
    );
    if (p.x >= targetX) {
      p.vx = 0;
      p.vy = 0;
      const lastTimeDigit = Math.ceil(state.timeLeft) % 10;
      if (state.flagpole && !state.activeCheats?.infiniteTime) {
        p.goalState.phase = 'time_bonus';
        soundManager.playSound('points');
        p.goalState.timeBonusRemaining = Math.ceil(state.timeLeft);
        p.goalState.timeBonusAccumulator = 0;
        p.goalState.fireworkDigit = lastTimeDigit;
        p.goalState.fireworkTargetX = targetX;
      } else {
        beginGoalCelebration(state, p, targetX, 0);
      }
    }
  }

  const detachedFromCeiling = resolveSophiaCeilingContact(state, p);
  const attachedToOppositeWall = !detachedFromCeiling && resolveSophiaSideContact(state, p);
  if (!detachedFromCeiling && !attachedToOppositeWall) evaluateSophiaSurfaceMovement(state, p, input);
}
