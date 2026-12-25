/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE } from '../data/catalog';
import { GameState, HeroEntity, PickupEntity, TileData } from '../types';
import { soundManager } from '../utils/audio';
import { getCharacterWalkDelayMs } from './animTiming';
import { assets } from './assets';
import {
  spawnBrickDebris,
  spawnCoinPop,
  spawnExplosion,
  spawnFirework,
  spawnScoreEffect,
  spawnSophiaExplosion,
  spawnStarBurst,
} from './effects';
import { recordEnemyDefeatedStats, spawnSophiaAmmoDrop } from './enemies';
import { InputSnapshot, isJustPressed } from './input';
import { getEnemyDimensions, nextUid } from './levels';
import {
  SOPHIA_MAIN_HITBOX_LOCAL,
  attachSophiaToSurfaceImmediately,
  canSophiaTransitionToCeilingWithinViewport,
  canSophiaTransitionToSurface,
  cancelSophiaWallTransition,
  detachSophiaFromCeiling,
  detachSophiaFromSurface,
  evaluateSophiaGroundContact,
  evaluateSophiaHorizontalSurfaceClimb,
  evaluateSophiaVerticalWallClimb,
  getSophiaGeometry,
  getSophiaWallJumpMotion,
  getSophiaWallPlatformTransition,
  getSophiaWheelFrameDelay,
  getSophiaWorldHitbox,
  mapSophiaDirectionalInput,
  setSophiaGeometry,
  shouldAdvanceSophiaBaseBounce,
  shouldAnimateSophiaWheels,
  startSophiaWallTransition,
  updateSophiaCameraOffset,
  updateSophiaTangentialVelocity,
  updateSophiaWallTransitionOffset,
} from './sophia';
import {
  selectAndPrepareNextUpgrade,
  stripUpgradesOnDamage,
} from './upgrades';

export interface PhysicsCallbacks {
  isGuest?: boolean;
  onChangeArea: (destAreaId: string, pipeNum: number) => void;
  onLevelClear: () => void;
  onPlayerDeath: () => void;
}

function updateSophiaAimPoseTimer(
  player: HeroEntity,
  up: boolean,
  previousUp: boolean,
  dt: number
): void {
  // MOVE_PARTS_TMR changes the base 4px and each wheel 2px every 50ms.
  const targetUp = up && (!player.inWater || player.onGround);
  let progress = Math.max(0, Math.min(1, player.sophiaAimUpProgress ?? 0));
  let poseElapsed = player.sophiaAimPoseTimer ?? 0;
  const pressedUp = targetUp && !previousUp;
  const releasedFromUp = previousUp && !up && progress === 1;
  let poseActive = poseElapsed > 0 || progress !== (targetUp ? 1 : 0) || pressedUp || releasedFromUp;
  if (poseActive) {
    poseElapsed += dt;
    while (poseElapsed >= 0.05 && poseActive) {
      poseElapsed -= 0.05;
      if (targetUp && progress < 1) progress = Math.min(1, progress + 1 / 3);
      else if (!targetUp && progress > 0) progress = Math.max(0, progress - 1 / 3);
      else poseActive = false;
      if (progress === (targetUp ? 1 : 0)) poseActive = false;
    }
  }
  player.sophiaAimUpProgress = progress;
  player.sophiaAimPoseTimer = poseActive ? poseElapsed : 0;
}

function prepareSophiaForVine(player: HeroEntity): void {
  if (player.sophiaWallTransitionActive) cancelSophiaWallTransition(player);
  if (getSophiaGeometry(player).orientation !== 'floor') {
    detachSophiaFromSurface(player, { onGround: false });
  }
  deactivateSophiaHover(player);
  setSophiaGeometry(player, 'floor', 'none', player.facing, false);
  player.onGround = false;
  player.wallClinging = false;
  player.wallSide = 0;
  player.walkFrame = 0;
  player.sophiaWheelTimer = 0;
  player.sophiaBaseBounceTimer = 0;
  player.sophiaBaseBounceOffsetY = 0;
  player.sophiaBaseBounceActive = false;
  player.sophiaLandingBounceTimer = 0;
  player.sophiaLandingBouncePose = false;
  player.sophiaTurnTimer = 0;
  player.sophiaAimPoseTimer = 0;
  player.sophiaAimUpProgress = 0;
  player.aimY = 0;
  player.sophiaJumpStartTimer = 0;
  player.sophiaHoverExitTimer = 0;
  player.sophiaHoverTransitionTimer = 0;
  player.sophiaHoverFlameTimer = 0;
}

export function updateSophiaWaterMovement(
  player: HeroEntity,
  input: Pick<InputSnapshot, 'up' | 'down'>,
  dt: number
): void {
  if (player.type !== 'sophia' || !player.inWater || player.onGround || player.jumpRise) return;

  if (input.up && !input.down) {
    player.vy -= 900 * dt;
  } else if (input.down && !input.up) {
    player.vy += 900 * dt;
  } else {
    if (player.vy > 0) player.vy *= Math.pow(0.0000001, dt);
    else if (player.vy < 0) player.vy *= Math.pow(0.01, dt);
    if (player.vy < 5 && player.vy > -5) player.vy = 0;
    // Sophia.movePlayer() adds one world pixel while neutrally swimming.
    player.y += 1;
  }

  const geometry = getSophiaGeometry(player);
  const maxVerticalSpeed = geometry.support !== 'none' && geometry.orientation !== 'floor' ? 80 : 190;
  player.vy = Math.max(-maxVerticalSpeed, Math.min(maxVerticalSpeed, player.vy));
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

/** Port Sophia.checkDropFromWall(true): refuse detachment if the floor pose overlaps visible ground. */
function canSophiaDropFromWall(state: GameState, player: HeroEntity): boolean {
  const geometry = getSophiaGeometry(player);
  if (!geometry.vertical) return true;

  const width = SOPHIA_MAIN_HITBOX_LOCAL.right - SOPHIA_MAIN_HITBOX_LOCAL.left;
  const height = SOPHIA_MAIN_HITBOX_LOCAL.bottom - SOPHIA_MAIN_HITBOX_LOCAL.top;
  const left = geometry.orientation === 'left-wall' ? player.x : player.x - width;
  const top = player.y - height / 2;
  const right = left + width;
  const bottom = top + height;
  const centerX = left + width / 2;
  const points =
    geometry.orientation === 'left-wall'
      ? [
          { x: centerX, y: top },
          { x: centerX, y: bottom },
          { x: right, y: top },
          { x: right, y: bottom },
        ]
      : [
          { x: centerX, y: top },
          { x: centerX, y: bottom },
          { x: left, y: bottom },
          { x: left, y: top },
        ];

  return points.every((point) => {
    const col = Math.floor(point.x / TILE_SIZE);
    const row = Math.floor(point.y / TILE_SIZE);
    return !isSolidAt(state, col, row);
  });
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

/** Resolve the vertical landing that still occurs while Character is in ST_FLAG_SLIDE. */
function getFlagpoleSlideLandingY(
  state: GameState,
  player: HeroEntity,
  previousY: number,
  nextY: number
): number | null {
  const bounds = getHeroCollisionBounds(player);
  const leftCol = Math.max(0, Math.floor((bounds.left + 0.01) / TILE_SIZE));
  const rightCol = Math.min(state.cols - 1, Math.floor((bounds.right - 0.01) / TILE_SIZE));
  let landingY = Number.POSITIVE_INFINITY;

  for (let row = 0; row < state.rows; row++) {
    const top = row * TILE_SIZE;
    const bottom = top + TILE_SIZE;
    if (top > nextY + 0.01 || bottom < previousY - 0.01) continue;
    for (let col = leftCol; col <= rightCol; col++) {
      if (isSolidAt(state, col, row)) landingY = Math.min(landingY, top);
    }
  }

  return Number.isFinite(landingY) ? landingY : null;
}

/** Collision bounds shared by combat, hazards and the physics solver. */
export function getHeroCollisionBounds(player: HeroEntity): {
  left: number;
  top: number;
  right: number;
  bottom: number;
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
function resolveSophiaSideContact(state: GameState, player: HeroEntity, input: InputSnapshot): boolean {
  if (player.type !== 'sophia') return false;
  const geometry = getSophiaGeometry(player);
  if (!geometry.vertical || geometry.support === 'none') return false;
  const hitbox = getSophiaWorldHitbox(player);
  const side = geometry.orientation === 'left-wall' ? 'right' : 'left';
  const col =
    geometry.orientation === 'left-wall'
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
      engagedHover: player.sophiaHoverEngaged === true,
      underWater: player.inWater,
      jumpRise: player.jumpRise,
      canAttachToWall: canSophiaTransitionToSurface(player, target),
    });
    if (decision.target && decision.action.startsWith('attach-')) {
      const ground = {
        left: point.x,
        top: point.y,
        right: point.x + TILE_SIZE,
        bottom: point.y + TILE_SIZE,
      };
      if (attachSophiaToSurfaceImmediately(player, decision.target, ground)) {
        evaluateSophiaSurfaceMovement(state, player, input, true, true, geometry.orientation);
        applySophiaImmediateAttachLanding(player);
        return true;
      }
    }
  }

  for (const platform of state.platforms) {
    if (player.onPlatform && player.standingPlatformId === platform.id) continue;
    const verticalOverlap = hitbox.bottom > platform.y && hitbox.top < platform.y + platform.height;
    const sideOverlap =
      geometry.orientation === 'left-wall'
        ? hitbox.right >= platform.x && hitbox.left < platform.x + platform.width
        : hitbox.left <= platform.x + platform.width && hitbox.right > platform.x;
    if (!verticalOverlap || !sideOverlap) continue;
    const centerY =
      (Math.max(hitbox.top, platform.y) + Math.min(hitbox.bottom, platform.y + platform.height)) / 2;
    const adjacentX =
      geometry.orientation === 'left-wall'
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
      engagedHover: player.sophiaHoverEngaged === true,
      underWater: player.inWater,
      jumpRise: player.jumpRise,
      canAttachToWall: canSophiaTransitionToSurface(player, target),
    });
    if (decision.target && decision.action.startsWith('attach-')) {
      if (
        attachSophiaToSurfaceImmediately(
          player,
          decision.target,
          {
            left: platform.x,
            top: platform.y,
            right: platform.x + platform.width,
            bottom: platform.y + platform.height,
          },
          { id: platform.id, x: platform.x, y: platform.y }
        )
      ) {
        evaluateSophiaSurfaceMovement(state, player, input, true, true, geometry.orientation);
        applySophiaImmediateAttachLanding(player);
        return true;
      }
    }
  }
  return false;
}

function applySophiaImmediateAttachLanding(player: HeroEntity): void {
  player.sophiaJumpReleased = true;
  player.jumpRise = false;
  player.jumpTargetY = undefined;
  player.sophiaJumpTargetX = undefined;
  player.sophiaJumpStartTimer = 0;
  const transitioning = player.sophiaWallTransitionActive;
  player.sophiaLandingBounceTimer = transitioning ? 0 : 0.06;
  player.sophiaLandingBouncePose = transitioning;
  player.sophiaBaseBounceTimer = 0;
  player.sophiaBaseBounceOffsetY = 0;
  player.sophiaBaseBounceActive = false;
}

/**
 * End Sophia's fixed downward ceiling-jump segment when a solid surface
 * interrupts it. Kept separate so this state transition can be regression-tested.
 */
export function finishSophiaCeilingJumpOnLanding(player: HeroEntity): void {
  detachSophiaFromSurface(player, { onGround: true });
  player.jumpRise = false;
  player.jumpTargetY = undefined;
  player.sophiaJumpTargetX = undefined;
  player.sophiaJumpStartTimer = 0;
  player.sophiaJumpReleased = true;
  player.vy = 0;
}

/** Attach a ceiling-jumping Sophia to the side of a block she hits mid-flight. */
function tryStartSophiaCeilingJumpWallTransition(
  player: HeroEntity,
  target: 'left-wall' | 'right-wall',
  ground: { left: number; top: number; right: number; bottom: number }
): boolean {
  if (
    player.type !== 'sophia' ||
    !player.jumpRise ||
    player.jumpTargetY === undefined ||
    getSophiaGeometry(player).orientation !== 'ceiling'
  ) {
    return false;
  }

  const labels = assets.getClip('Sophia')?.labels;
  const startFrame = labels?.wallTransStart;
  const endFrame = labels?.wallTransEnd;
  if (startFrame === undefined || endFrame === undefined) return false;

  const started = startSophiaWallTransition(player, target, ground, false, startFrame, endFrame);
  if (!started) return false;
  player.jumpRise = false;
  player.jumpTargetY = undefined;
  player.sophiaJumpTargetX = undefined;
  player.sophiaJumpStartTimer = 0;
  return true;
}

/** Match Sophia.checkState()'s three-point support scan before detaching. */
function hasSophiaAttachedGridSupport(state: GameState, player: HeroEntity): boolean {
  const orientation = getSophiaGeometry(player).orientation;
  const bounds = getSophiaWorldHitbox(player);
  const grid = (value: number) => Math.floor(value / TILE_SIZE) * TILE_SIZE;
  const points =
    orientation === 'left-wall'
      ? [bounds.bottom, player.y, bounds.top].map((y) => ({ x: grid(bounds.left - TILE_SIZE), y: grid(y) }))
      : orientation === 'right-wall'
        ? [bounds.bottom, player.y, bounds.top].map((y) => ({ x: grid(bounds.right), y: grid(y) }))
        : orientation === 'ceiling'
          ? [bounds.left, player.x, bounds.right].map((x) => ({ x: grid(x), y: grid(bounds.top - TILE_SIZE) }))
          : [];
  return points.some((point) => getSophiaVisibleGridGround(state, point) !== null);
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
      kind: 'below',
      orientation: 'ceiling',
      groundVisible: true,
      hasPlatformSupport: player.onPlatform,
      groundIsPlatform: false,
    });
    if (decision.action === 'detach') {
      detachSophiaFromCeiling(player);
      player.onGround = true;
      return true;
    }
  }

  for (const platform of state.platforms) {
    if (
      hitbox.right > platform.x &&
      hitbox.left < platform.x + platform.width &&
      hitbox.bottom >= platform.y &&
      hitbox.top < platform.y + platform.height
    ) {
      const decision = evaluateSophiaGroundContact({
        kind: 'below',
        orientation: 'ceiling',
        groundVisible: true,
        hasPlatformSupport: player.onPlatform,
        groundIsPlatform: true,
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
function evaluateSophiaSurfaceMovement(
  state: GameState,
  player: HeroEntity,
  input: InputSnapshot,
  checkZeroVelocity = false,
  disallowWallTransition = false,
  inputOrientation?: ReturnType<typeof getSophiaGeometry>['orientation']
): void {
  if (
    player.type !== 'sophia' ||
    player.sophiaWallTransitionActive ||
    player.climbingVine ||
    player.sophiaHovering ||
    player.sophiaHoverEngaged ||
    player.jumpRise ||
    player.goalState
  ) {
    return;
  }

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
  const localInput = mapSophiaDirectionalInput(input, inputOrientation ?? geometry.orientation);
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
    const platform =
      player.onPlatform && player.standingPlatformId
        ? state.platforms.find((candidate) => candidate.id === player.standingPlatformId)
        : undefined;
    if (platform) {
      transitionPlatform = { id: platform.id, x: platform.x, y: platform.y };
      const target = getSophiaWallPlatformTransition(localInput);
      const clip = assets.getClip('Sophia');
      const startFrame = clip?.labels?.wallTransStart;
      const endFrame = clip?.labels?.wallTransEnd;
      const platformGround = {
        left: platform.x,
        top: platform.y,
        right: platform.x + platform.width,
        bottom: platform.y + platform.height,
      };
      if (
        target &&
        startFrame !== undefined &&
        endFrame !== undefined &&
        (target !== 'ceiling' ||
          canSophiaTransitionToCeilingWithinViewport(
            platformGround,
            state.cameraX,
            SCREEN_WIDTH,
            SCREEN_HEIGHT
          ))
      ) {
        if (
          startSophiaWallTransition(
            player,
            target,
            platformGround,
            false,
            startFrame,
            endFrame,
            transitionPlatform
          )
        ) {
          return;
        }
      }
    }
    evaluation = evaluateSophiaVerticalWallClimb({
      orientation: geometry.orientation as 'left-wall' | 'right-wall',
      x: player.x,
      y: player.y,
      centerY: (hitbox.top + hitbox.bottom) / 2,
      velocityY: player.vy,
      scaleX: geometry.scaleX,
      checkZeroVelocity,
      input: localInput,
      getVisibleGround,
      disallowWallTransition,
    });
  } else {
    const platform =
      player.onPlatform && player.standingPlatformId
        ? state.platforms.find((candidate) => candidate.id === player.standingPlatformId)
        : undefined;
    if (platform) transitionPlatform = { id: platform.id, x: platform.x, y: platform.y };
    evaluation = evaluateSophiaHorizontalSurfaceClimb({
      orientation: geometry.orientation as 'floor' | 'ceiling',
      x: player.x,
      y: player.y,
      centerX: (hitbox.left + hitbox.right) / 2,
      velocityX: player.vx,
      scaleX: geometry.scaleX,
      checkZeroVelocity,
      input: localInput,
      getVisibleGround,
      disallowWallTransition,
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
    if (
      startFrame !== undefined &&
      endFrame !== undefined &&
      (evaluation.transition !== 'ceiling' ||
        canSophiaTransitionToCeilingWithinViewport(
          evaluation.transitionGround,
          state.cameraX,
          SCREEN_WIDTH,
          SCREEN_HEIGHT
        ))
    ) {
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

export type HeroBrickState = 'none' | 'bouncer' | 'breaker';

/** Match Character.brickState !== BRICK_NONE for head-hit collision registration. */
export function canInteractWithBlocksOnHeadHit(player: HeroEntity): boolean {
  if (player.type === 'samus' && player.morphBall) return false;
  if (player.type === 'ryu' && (player.wallClinging || player.ryuWallJumpNoBrick)) return false;
  if (player.type === 'sophia') {
    return (
      (player.sophiaOrientation ?? 'floor') === 'floor' &&
      !player.sophiaHoverEngaged &&
      !player.inWater &&
      !player.sophiaWallTransitionActive
    );
  }
  return true;
}

/** Match Character.brickState / Brick.hitCharacterBounceOrBreak() for head impacts. */
export function canBreakBricksOnHeadHit(player: HeroEntity, alwaysBreak = false): boolean {
  if (alwaysBreak) return true;
  if (player.type === 'mario' || player.type === 'luigi') return player.powerTier > 0;
  // MegaManBase grants BRICK_BREAKER only to the two original Cut Man skins.
  return player.type === 'megaman' && (player.skinNum === 13 || player.skinNum === 21);
}

export function getHeroBrickState(state: GameState, p: HeroEntity): HeroBrickState {
  if (!canInteractWithBlocksOnHeadHit(p)) return 'none';
  if (canBreakBricksOnHeadHit(p, Boolean(state.activeCheats?.alwaysBreakBricks))) {
    return 'breaker';
  }
  return 'bouncer';
}

function getGreenSpringBoostPower(charId: HeroEntity['type']): number {
  switch (charId) {
    case 'mario':
    case 'luigi':
    case 'link':
    case 'ryu':
      return 2750;
    case 'megaman':
    case 'bass':
      return 3000;
    case 'bill':
      return 2150;
    case 'samus':
      return 1750;
    case 'simon':
      return 4250;
    case 'sophia':
      return 3500;
  }
}

function getDefaultSpringPower(_charId: HeroEntity['type']): number {
  // AS3 SpringRed.as: defSpringPwr = 500 across all characters.
  return 500;
}

function getRedSpringBoostPower(_charId: HeroEntity['type']): number {
  // AS3 SpringRed.as: boostSpringPwr = 1000 across all characters.
  return 1000;
}

/** Match Level.createTestPickup(): place an oriented pickup overlapping Sophia's active HRect. */
export function spawnDebugPickup(state: GameState, kind: string): void {
  if (state.player.type !== 'sophia') return;
  const player = state.player;
  const moves =
    kind === 'mushroom' ||
    kind === 'oneUp' ||
    kind === 'poisonMushroom' ||
    kind === 'star';
  const bounces = kind === 'star' || kind === 'clock' || kind === 'wing';
  // Debug pickups must overlap Sophia's oriented HRect across floor, wall, and ceiling climbs.
  const hitbox = getHeroCollisionBounds(player);
  const pickupX = (hitbox.left + hitbox.right) / 2;
  const pickupHeight = 28;
  const y = (hitbox.top + hitbox.bottom) / 2 + pickupHeight / 2;
  soundManager.playSound('powerupAppear');
  state.pickups.push({
    id: nextUid('pk'),
    kind,
    x: pickupX,
    y,
    vx: moves ? player.facing * 85 : 0,
    vy: bounces ? -240 : 0,
    width: 26,
    height: pickupHeight,
    emergeTimer: 0,
    emergeStartY: y,
    bounces,
    gravityScale: moves || bounces ? 1 : 0,
    age: 0,
    collected: false,
  });
}

/** Determine exact pickup kind to spawn when hitting a block based on hero state + AS3 PickupInfo. */
export function resolveBlockPickupKind(
  itemName: string,
  player: HeroEntity,
  classicUpgrades = false,
  random: () => number = Math.random
): string {
  const lower = itemName.toLowerCase();
  const normalized = lower.startsWith('upg_') ? lower.slice(4) : lower;
  if (normalized === 'coin' || normalized === 'multicoin') return 'coin';
  if (normalized === 'star') return 'star';
  if (normalized === 'oneupmushroom' || lower === '1up') return 'oneUp';
  if (normalized === 'poisonmushroom') return 'poisonMushroom';
  if (normalized.startsWith('vine')) return 'vine';
  if (normalized === 'hammer') return 'hammer';
  if (normalized === 'clock') return 'clock';
  if (normalized === 'wing') return 'wing';
  if (normalized === 'hudsonbee') return 'hudsonBee';
  if (normalized === 'atom') return 'atom';
  if (normalized === 'explodingrabbit' || normalized === 'explodingrabbitpowerup') {
    return 'explodingRabbit';
  }

  if (normalized === 'mushroom') {
    return selectAndPrepareNextUpgrade(player, classicUpgrades, random);
  }
  if (normalized === 'fireflower') {
    if (player.type === 'mario' || player.type === 'luigi') {
      return player.powerTier === 0 ? 'mushroom' : 'fireFlower';
    }
    return 'fireFlower';
  }
  return itemName || 'mushroom';
}

export function spawnPickupFromBlock(
  state: GameState,
  itemName: string,
  col: number,
  row: number
): void {
  const classicSophiaUpgrades =
    state.settingsSnapshot?.powerupMode !== undefined
      ? state.settingsSnapshot.powerupMode === 'classic'
      : Boolean(state.settingsSnapshot?.classicUpgrades);
  const resolved = resolveBlockPickupKind(itemName, state.player, classicSophiaUpgrades);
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
    spawnCoinPop(state, cx, topY + TILE_SIZE / 2);
    return;
  }

  if (resolved === 'vine') {
    soundManager.playSound('vine');
    const destMatch = itemName.match(/pTransDest=([^&]+)/i);
    const numMatch = itemName.match(/number=(\d+)/i);
    const color = itemName.toLowerCase().includes('blue') ? 'blue' : 'green';
    state.vines.push({
      id: nextUid('vine'),
      x: cx,
      y: topY,
      topY: topY - 8,
      targetTopY: -TILE_SIZE * 2,
      active: true,
      autoClimb: false,
      yStart: topY - TILE_SIZE,
      color,
      dest: destMatch ? destMatch[1] : undefined,
      vineDest: destMatch ? destMatch[1] : undefined,
      pipeNum: numMatch ? parseInt(numMatch[1], 10) : 0,
      vineExitNumber: numMatch ? parseInt(numMatch[1], 10) : 0,
      fromBottom: false,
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
    // Brick.startBounce() takes ~300ms to return; Pickup.exitBrickStart() then rises one tile at 40px/s (800ms).
    emergeTimer: 1.1,
    emergeDelay: 0.3,
    emergeDuration: 0.8,
    emergeStartY: topY + TILE_SIZE,
    bounces,
    gravityScale: movesHorizontally || bounces ? 1 : 0,
    age: 0,
    collected: false,
  };

  // Mushroom.as:66-78: pop stored restorable upgrades when spawning a red Mushroom in Modern mode.
  if (
    resolved === 'mushroom' &&
    !classicSophiaUpgrades &&
    state.player.type !== 'mario' &&
    state.player.type !== 'luigi' &&
    state.player.storedUpgrades &&
    state.player.storedUpgrades.length > 0
  ) {
    pickup.storedUpgrades = [...state.player.storedUpgrades];
    pickup.storedViewedUpgrades = state.player.storedViewedUpgrades
      ? [...state.player.storedViewedUpgrades]
      : undefined;
    pickup.storedUpgradeTier = state.player.storedUpgradeTier ?? null;
    state.player.storedUpgrades = undefined;
    state.player.storedViewedUpgrades = undefined;
    state.player.storedUpgradeTier = null;
  }

  state.pickups.push(pickup);
}

/** Apply the original Brick.startBounce() side effects to anything standing above a block. */
function hitEnemiesAboveBlock(state: GameState, col: number, row: number): void {
  const blockLeft = col * TILE_SIZE;
  const blockRight = blockLeft + TILE_SIZE;
  const blockTop = row * TILE_SIZE;
  const blockCenter = blockLeft + TILE_SIZE / 2;

  for (const enemy of state.enemies) {
    const standingOnThisBlock =
      enemy.state !== 'dead' &&
      enemy.state !== 'squished' &&
      enemy.vy === 0 &&
      Math.abs(enemy.y - blockTop) < 0.01 &&
      enemy.x + enemy.width / 2 > blockLeft &&
      enemy.x - enemy.width / 2 < blockRight;
    if (!standingOnThisBlock) continue;

    const bounceEnemy =
      enemy.kind === 'fire_enemy' ||
      enemy.kind === 'spiketop' ||
      enemy.kind === 'spiny' ||
      enemy.kind === 'barrel' ||
      enemy.kind === 'crab' ||
      enemy.kind === 'koopa_green' ||
      enemy.kind === 'koopa_red' ||
      enemy.kind === 'parakoopa_green' ||
      enemy.kind === 'parakoopa_green_horiz' ||
      enemy.kind === 'parakoopa_red';

    if (bounceEnemy) {
      enemy.vy = -350;
      enemy.gravity = 1500;
      enemy.gravityAffected = true;
      enemy.bounced = true;
      enemy.facing = enemy.vx >= 0 ? 1 : -1;

      if (
        enemy.kind === 'koopa_green' ||
        enemy.kind === 'koopa_red' ||
        enemy.kind === 'parakoopa_green' ||
        enemy.kind === 'parakoopa_green_horiz' ||
        enemy.kind === 'parakoopa_red'
      ) {
        const dim = getEnemyDimensions(enemy.kind);
        enemy.vx = enemy.x < blockCenter ? -65 : 65;
        enemy.facing = enemy.vx >= 0 ? 1 : -1;
        enemy.state = 'shell';
        enemy.height = dim.shellHeight ?? 26;
        enemy.stateTimer = 4.95;
        enemy.shellStage = 1;
        enemy.noHitShellTimer = 0;
        enemy.shellCombo = 0;
      } else if (enemy.kind === 'crab' && !enemy.angry && enemy.frozenTimer <= 0) {
        enemy.angry = true;
        enemy.vx = (enemy.x < blockCenter ? -1 : 1) * Math.abs(enemy.vx) * 1.66;
        if (state.player.x < enemy.x) enemy.vx = -Math.abs(enemy.vx);
        else enemy.vx = Math.abs(enemy.vx);
        enemy.facing = enemy.vx >= 0 ? 1 : -1;
      } else if (enemy.x < blockCenter) {
        enemy.vx = -enemy.vx;
        enemy.facing = enemy.vx >= 0 ? 1 : -1;
      }
      continue;
    }

    const scoreBelow =
      enemy.kind === 'bowser' || enemy.kind === 'bowser_fake'
        ? 5000
        : enemy.kind === 'hammer_bro' || enemy.kind === 'hammer_bro_chase'
          ? 1000
          : enemy.kind === 'bullet_bill'
            ? 200
            : 100;
    if (state.player.type === 'sophia') spawnSophiaAmmoDrop(state, enemy);
    enemy.vy = -200;
    enemy.vx = state.player.x > enemy.x ? -100 : 100;
    enemy.hp = 0;
    enemy.state = 'dead';
    enemy.stateTimer = 0.8;
    enemy.gravityAffected = true;
    recordEnemyDefeatedStats(state, enemy);
    soundManager.playSound('kick');
    spawnScoreEffect(state, enemy.x, enemy.y - enemy.height - 50, scoreBelow);
    spawnStarBurst(state, enemy.x, enemy.y - enemy.height / 2);
  }

  // Mushroom.as:103-113: bouncing pickups above a bumped block flip direction when left of center.
  for (const pk of state.pickups) {
    if (
      pk.emergeTimer <= 0 &&
      pk.gravityScale > 0 &&
      pk.vy === 0 &&
      Math.abs(pk.y - blockTop) < 0.5 &&
      pk.x + pk.width / 2 > blockLeft &&
      pk.x - pk.width / 2 < blockRight
    ) {
      pk.vy = -350;
      if (pk.x < blockCenter) {
        pk.vx = -pk.vx;
      }
    }
  }
}

/** Shared Brick.bounce() item-block transition for head hits and projectile hits. */
function bounceItemBlock(state: GameState, col: number, row: number, tile: TileData): boolean {
  if (!tile.item || (tile.coinsLeft ?? (tile.item === 'MultiCoin' ? 15 : 1)) <= 0) return false;

  tile.bumpOffset = 0;
  tile.bumpVel = -150;
  tile.usedBlockType = tile.kind === 'brick' ? 'brick' : 'qblock';
  const itemToSpawn = tile.item;
  const isMultiCoin = itemToSpawn.toLowerCase() === 'multicoin';
  tile.coinsLeft = (tile.coinsLeft ?? (isMultiCoin ? 15 : 1)) - 1;
  const multiCoinFinishedByTimeout = isMultiCoin && Boolean(tile.multiCoinLastHit);
  if (tile.coinsLeft <= 0 || multiCoinFinishedByTimeout) {
    tile.kind = 'hard';
    tile.used = true;
    tile.token = 'groundBlock';
    tile.variant = 'groundBlock';
    tile.item = undefined;
    tile.multiCoinTimer = undefined;
    tile.multiCoinLastHit = undefined;
    tile.multiCoinStarted = undefined;
  } else if (isMultiCoin && tile.multiCoinTimer === undefined) {
    tile.multiCoinStarted = true;
    tile.multiCoinTimer = 6;
  }
  hitEnemiesAboveBlock(state, col, row);
  spawnPickupFromBlock(state, itemToSpawn, col, row);
  soundManager.playSound('bump');
  return true;
}

/** Apply the original Brick.confirmedHitProj() 6.25% empty-brick Sophia drop rate. */
function maybeDropSophiaAmmoFromBrokenBrick(state: GameState, col: number, row: number): void {
  if (state.player.type !== 'sophia') return;
  spawnSophiaAmmoDrop(
    state,
    { x: col * TILE_SIZE + TILE_SIZE / 2, y: (row + 1) * TILE_SIZE, height: TILE_SIZE },
    undefined,
    undefined,
    0.0625
  );
}

/** Apply the original Brick.confirmedHitProj() behavior for projectile hits. */
export function hitBlockWithProjectile(
  state: GameState,
  col: number,
  row: number,
  damageAmount: number
): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row]?.[col];
  if (!tile || tile.broken || tile.used || (tile.kind !== 'brick' && tile.kind !== 'qblock')) {
    return false;
  }

  if (tile.hidden && !tile.revealed) {
    tile.usedInvisible = true;
    tile.hidden = false;
    tile.revealed = true;
  }

  if (tile.item && bounceItemBlock(state, col, row, tile)) return true;

  if (tile.kind === 'qblock') {
    tile.bumpOffset = 0;
    tile.bumpVel = -150;
    hitEnemiesAboveBlock(state, col, row);
    soundManager.playSound('bump');
    return true;
  }

  if (tile.kind === 'brick') {
    tile.hitCount = (tile.hitCount ?? 0) + damageAmount;
    if (tile.hitCount >= 125) {
      tile.kind = 'empty';
      tile.broken = true;
      state.statDeltas = state.statDeltas || {};
      state.statDeltas.bricksBroken = (state.statDeltas.bricksBroken ?? 0) + 1;
      maybeDropSophiaAmmoFromBrokenBrick(state, col, row);
      hitEnemiesAboveBlock(state, col, row);
      soundManager.playSound('brickBreak');
      spawnBrickDebris(state, col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
      state.score += 50;
    }
    return true;
  }

  return false;
}

export function hitBlockFromBelow(
  state: GameState,
  col: number,
  row: number,
  canBreakBrick: boolean
): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;

  if (tile.hidden && !tile.revealed) {
    tile.usedInvisible = true;
    tile.revealed = true;
    tile.hidden = false;
  }

  if (tile.kind === 'brick' || tile.kind === 'qblock') {
    if (tile.item && bounceItemBlock(state, col, row, tile)) return true;

    if (tile.kind === 'brick') {
      if (canBreakBrick) {
        tile.kind = 'empty';
        tile.broken = true;
        state.statDeltas = state.statDeltas || {};
        state.statDeltas.bricksBroken = (state.statDeltas.bricksBroken ?? 0) + 1;
        maybeDropSophiaAmmoFromBrokenBrick(state, col, row);
        hitEnemiesAboveBlock(state, col, row);
        soundManager.playSound('brickBreak');
        spawnBrickDebris(state, col * TILE_SIZE + TILE_SIZE / 2, row * TILE_SIZE + TILE_SIZE / 2);
        state.score += 50;
      } else {
        tile.bumpOffset = 0;
        tile.bumpVel = -150;
        hitEnemiesAboveBlock(state, col, row);
        soundManager.playSound('bump');
      }
      return true;
    }

    tile.bumpOffset = 0;
    tile.bumpVel = -150;
    hitEnemiesAboveBlock(state, col, row);
    soundManager.playSound('bump');
    return true;
  }

  soundManager.playSound('bump');
  return false;
}

function deactivateSophiaHover(player: HeroEntity): void {
  const wasEngaged = player.sophiaHovering || player.sophiaHoverEngaged;
  if (wasEngaged && (player.sophiaHoverExitTimer ?? 0) <= 0) {
    player.sophiaHoverExitTimer = 0.06;
  }
  player.sophiaHovering = false;
  player.sophiaHoverEngaged = false;
  player.sophiaHoverTransitionTimer = 0;
  player.sophiaHoverFlameTimer = 0;
}

export function damagePlayer(
  state: GameState,
  sourceX?: number,
  forceKill = false,
  pitDeath = false
): void {
  const p = state.player;
  if (p.dead || p.goalState || p.pipeState) return;
  if (state.mode === 'title' && !pitDeath) return;
  if (!forceKill && (p.invulnTimer > 0 || p.starTimer > 0 || state.activeCheats?.invincible)) {
    return;
  }

  p.sophiaJumpStartTimer = 0;
  if (p.type === 'sophia') {
    deactivateSophiaHover(p);
    p.sophiaJumpReleased = true;
    p.jumpRise = false;
    p.jumpTargetY = undefined;
    p.sophiaJumpTargetX = undefined;
    p.sophiaLandingBounceTimer = 0.06;
    p.sophiaBaseBounceTimer = 0;
    p.sophiaBaseBounceOffsetY = 0;
    p.sophiaBaseBounceActive = false;
  }

  const settings = state.settingsSnapshot;
  const isClassicMode = settings?.powerupMode !== 'modern';
  const classicDmg = settings?.classicDamageResponse ?? 'lose_current';
  const modernDmg = settings?.damageResponse ?? 'lose_some';
  const difficulty = settings?.difficulty ?? 'normal';
  const billHasNoMushroom = !isClassicMode && p.type === 'bill';

  const canSurviveHit =
    !forceKill &&
    !billHasNoMushroom &&
    !(isClassicMode && classicDmg === 'instant_death') &&
    (p.powerTier > 0 || p.hp > 1);

  if (canSurviveHit) {
    if (p.hp > 1) {
      p.hp -= 1;
    }
    if (isClassicMode) {
      stripUpgradesOnDamage(p, 'classic', classicDmg, difficulty, settings?.classicWeapons);
      if (classicDmg === 'lose_everything') {
        p.powerTier = 0;
        p.hp = 1;
      } else if (p.powerTier > 0) {
        p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      }
    } else {
      stripUpgradesOnDamage(p, 'modern', modernDmg, difficulty, settings?.classicWeapons);
      if (modernDmg === 'lose_everything') {
        p.powerTier = 0;
        p.hp = 1;
      } else if (modernDmg === 'keep') {
        if ((p.type === 'mario' || p.type === 'luigi') && p.powerTier > 0) {
          p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
        }
      } else if (p.powerTier > 0) {
        p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      }
    }

    if (p.powerTier === 0 && (p.type === 'mario' || p.type === 'luigi')) {
      p.height = CHAR_META[p.type].baseHeight;
    }
    p.invulnTimer = p.type === 'mario' || p.type === 'luigi' ? 2.5 : 1.25;
    if (p.type !== 'sophia' && p.type !== 'samus') {
      if (state.mode !== 'title') state.hitFreezeTimer = 1.0;
      p.transitionTimer = 1.0;
      p.transitionDuration = 1.0;
      p.transitionKind =
        p.type === 'bill'
          ? 'bill_electrocute'
          : p.type === 'mario' || p.type === 'luigi'
            ? 'shrink'
            : 'damage';
    }
    p.wallRotation = 0;
    p.hammerTimer = 0;
    p.hammerWeaponTimer = 0;
    p.jumpSlashActive = false;
    p.attackSlide = false;
    p.linkThrust = undefined;
    p.linkThrustTimer = 0;

    const knockbackDir =
      sourceX !== undefined ? (p.x < sourceX ? -1 : 1) : p.facing > 0 ? -1 : 1;

    const isLongKnockback =
      p.type === 'megaman' &&
      (p.skinNum === 24 ||
        Boolean(CHAR_META.megaman.defaultSkins.find((s) => s.skinNum === p.skinNum)?.isProtoMan));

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
        p.vx = knockbackDir * (isLongKnockback ? 260 : 80);
        p.vy = 0;
        break;
      case 'sophia': {
        const geometry = getSophiaGeometry(p);
        if (p.sophiaWallTransitionActive) {
          cancelSophiaWallTransition(p);
          detachSophiaFromSurface(p);
        } else if (geometry.orientation !== 'floor') {
          detachSophiaFromSurface(p);
        } else {
          p.vx = knockbackDir * (p.vx === 0 ? 1000 : 50);
        }
        break;
      }
      case 'bill':
      default:
        break;
    }
    const dmgSound =
      p.type === 'link'
        ? 'linkTakeDamage'
        : p.type === 'megaman' || p.type === 'bass'
          ? 'megaManTakeDamage'
          : p.type === 'samus'
            ? 'samusTakeDamage'
            : p.type === 'simon'
              ? 'simonTakeDamage'
              : p.type === 'ryu'
                ? 'ryuTakeDamage'
                : p.type === 'sophia'
                  ? 'sophiaTakeDamage'
                  : 'powerdown';
    soundManager.playSound(dmgSound);
    return;
  }

  p.dead = true;
  p.deathTimer = p.type === 'sophia' ? 2.5 : 2.0;
  p.vy = p.type === 'sophia' ? 0 : -520;
  p.vx = 0;
  p.crouching = false;
  p.morphBall = false;
  p.wallRotation = 0;
  p.hammerTimer = 0;
  p.hammerWeaponTimer = 0;
  stopActiveLoopsAndPlayDeathAudio(state, pitDeath);
}

/** AS3 Level.as / SoundManager.as active BGM resolution during active gameplay. */
export function resolveActivePlayingBgmTrack(state: GameState): string {
  if (state.player.starTimer > 0) return 'star';
  if (state.bossBgmTrack) return state.bossBgmTrack;
  return state.areaType;
}

const MEGA_MAN_COLOR_PARTICLE_SKINS = new Set([0, 1, 10, 13, 14, 15, 16, 17, 18, 21, 24, 25]);
const BASS_COLOR_PARTICLE_SKINS = new Set([3, 4, 7, 8]);

/** Damage player handler matching Character.as / MarioBase / MegaManBase / Link / Samus / Simon / Bill / Ryu / Sophia audio. */
function stopActiveLoopsAndPlayDeathAudio(state: GameState, pitDeath: boolean): void {
  const p = state.player;
  soundManager.stopAllLoops();
  if (p.type === 'mario' || p.type === 'luigi' || p.type === 'simon' || p.type === 'ryu') {
    soundManager.setBgm('DIE', false, { charId: p.type, charSkin: p.skinNum });
    return;
  }

  soundManager.stopBgm();
  if (p.type === 'sophia') {
    if (pitDeath) soundManager.playSound('sophiaDie');
    else spawnSophiaExplosion(state, 'player', p.x, p.y);
  } else if (p.type === 'link') {
    soundManager.playSound('linkDie');
  } else if (p.type === 'megaman') {
    soundManager.playSound(
      !pitDeath && MEGA_MAN_COLOR_PARTICLE_SKINS.has(p.skinNum) ? 'megaManDieAlt' : 'megaManDie'
    );
  } else if (p.type === 'bass') {
    soundManager.playSound(
      !pitDeath && BASS_COLOR_PARTICLE_SKINS.has(p.skinNum) ? 'megaManDieAlt' : 'megaManDie'
    );
  } else if (p.type === 'samus') {
    soundManager.playSound('samusDie');
  } else if (p.type === 'bill') {
    soundManager.playSound('billDie');
  }
}

/** Exact FlagPole.as height percentages: 10% / 20% / 40% / 65% / 90% -> 100 / 400 / 800 / 2000 / 5000 */
export function findGoalBonus(flagHeightRatio: number): number {
  if (flagHeightRatio >= 0.9) return 5000;
  if (flagHeightRatio >= 0.65) return 2000;
  if (flagHeightRatio >= 0.4) return 800;
  if (flagHeightRatio >= 0.2) return 400;
  return 100;
}

function beginGoalCelebration(
  state: GameState,
  p: HeroEntity,
  targetX: number,
  fireworkDigit: number
): void {
  if (!p.goalState) return;
  p.goalState.phase = 'celebrating';
  p.goalState.timer = 0;
  const fireworkCount =
    state.flagpole &&
    !state.activeCheats?.infiniteTime &&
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
    state.score += 500;
  } else {
    p.goalState.celebrationDuration = state.flagpole ? 2 : 3.5;
  }
}

function updateMovingPlatforms(state: GameState, p: HeroEntity, dt: number): void {
  const platById = new Map(state.platforms.map((pl) => [pl.id, pl]));
  for (const plat of state.platforms) {
    plat.moved = false;
  }

  for (const plat of state.platforms) {
    const prevPx = plat.x;
    const prevPy = plat.y;
    const pt = plat.platformType;

    if (pt === 'ConstantFall' || pt === 'MoveDown') {
      plat.vy = 110;
      plat.y += plat.vy * dt;
      if (plat.y > state.worldHeight) plat.y = -plat.height / 2;
    } else if (pt === 'ConstantRise' || pt === 'MoveUp') {
      plat.vy = -110;
      plat.y += plat.vy * dt;
      if (plat.y < -plat.height / 2) plat.y = state.worldHeight;
    } else if (pt === 'StepFall') {
      if (plat.triggered || plat.charOnPlatform || plat.charOnPlat) {
        plat.triggered = true;
        plat.vy = 225;
        plat.y += plat.vy * dt;
      } else {
        plat.vy = 0;
      }
    } else if (pt === 'StepConstantRight' || pt === 'Cloud') {
      if (plat.triggered) {
        plat.vx = 120;
        plat.x += plat.vx * dt;
      } else {
        plat.vx = 0;
      }
    } else if (pt === 'WaveHorizontal' || pt === 'MoveHorz') {
      plat.x = plat.baseX + Math.sin(plat.phase) * 60;
      plat.phase += 1.5 * dt;
    } else if (pt === 'WaveVertical' || pt === 'MoveVert') {
      plat.y = plat.baseY + Math.sin(plat.phase) * 150;
      plat.phase += dt;
    } else if (pt === 'PullyFalling') {
      plat.vy = Math.min(350, plat.vy + 500 * dt);
      plat.y += plat.vy * dt;
    } else if (pt === 'Pully') {
      const partnerId = plat.pulleyPartnerId ?? plat.partnerId;
      const partner = partnerId ? platById.get(partnerId) : undefined;
      if (!partner || plat.id > partner.id) continue;

      const platOn = Boolean(plat.charOnPlatform || plat.charOnPlat);
      const partnerOn = Boolean(partner.charOnPlatform || partner.charOnPlat);
      const active = platOn
        ? plat
        : partnerOn
          ? partner
          : Math.abs(plat.vy) >= Math.abs(partner.vy)
            ? plat
            : partner;
      const other = active === plat ? partner : plat;
      const activeOn = Boolean(active.charOnPlatform || active.charOnPlat);
      const otherOn = Boolean(other.charOnPlatform || other.charOnPlat);
      const activeLoc = active.pulleyLoc ?? active.pullyLoc;
      const activeYMid = active.pulleyYMid ?? active.yMid ?? active.baseY;
      const activeYMin = active.pulleyYMin ?? active.yMin ?? active.baseY;
      const activeYMax = active.pulleyYMax ?? active.yMax ?? active.baseY;
      const otherYMin = other.pulleyYMin ?? other.yMin ?? other.baseY;
      const otherYMax = other.pulleyYMax ?? other.yMax ?? other.baseY;

      if (activeOn && activeLoc === 'bottom') {
        spawnScoreEffect(state, p.x, p.y - p.height / 2, 1000);
        active.platformType = 'PullyFalling';
        other.platformType = 'PullyFalling';
        active.vy = 0;
        other.vy = 0;
        active.charOnPlatform = false;
        active.charOnPlat = false;
        other.charOnPlatform = false;
        other.charOnPlat = false;
        continue;
      }

      if (activeOn) {
        active.vy = Math.max(-275, Math.min(275, active.vy + 200 * dt));
      } else if (!otherOn && active.vy !== 0) {
        active.vy *= Math.pow(0.0006, dt);
        active.vy = Math.max(-275, Math.min(275, active.vy));
        if (Math.abs(active.vy) < 20) active.vy = 0;
      }

      if (active.vy !== 0) {
        active.y += active.vy * dt;
        other.y = 2 * activeYMid - active.y;
        other.vy = -active.vy;

        if (active.y <= activeYMin || other.y >= otherYMax) {
          active.y = activeYMin;
          other.y = otherYMax;
          active.vy = 0;
          other.vy = 0;
          active.pulleyLoc = 'top';
          active.pullyLoc = 'top';
          other.pulleyLoc = 'bottom';
          other.pullyLoc = 'bottom';
        } else if (active.y >= activeYMax || other.y <= otherYMin) {
          active.y = activeYMax;
          other.y = otherYMin;
          active.vy = 0;
          other.vy = 0;
          active.pulleyLoc = 'bottom';
          active.pullyLoc = 'bottom';
          other.pulleyLoc = 'top';
          other.pullyLoc = 'top';
        } else {
          active.pulleyLoc = 'mid';
          active.pullyLoc = 'mid';
          other.pulleyLoc = 'mid';
          other.pullyLoc = 'mid';
        }
        other.moved = true;
      }
    }

    if (pt !== 'StepConstantRight' && pt !== 'Cloud') {
      plat.vx = (plat.x - prevPx) / Math.max(0.001, dt);
    }
    if (
      pt !== 'StepFall' &&
      pt !== 'ConstantFall' &&
      pt !== 'MoveDown' &&
      pt !== 'ConstantRise' &&
      pt !== 'MoveUp'
    ) {
      plat.vy = (plat.y - prevPy) / Math.max(0.001, dt);
    }
    if (plat.ropeTopY !== undefined) {
      plat.ropeHeight = Math.max(0, plat.y - plat.ropeTopY);
    }
  }
}

export function updatePlayerPhysics(
  state: GameState,
  input: InputSnapshot,
  prevInput: InputSnapshot,
  dt: number,
  callbacks: PhysicsCallbacks
): void {
  const p = state.player;
  const meta = CHAR_META[p.type];
  const wasGrounded = p.onGround || p.onPlatform;
  let sophiaPlatformReleasedByGround = false;

  if (p.type === 'sophia' && !p.pipeState) {
    if ((p.sophiaLandingBounceTimer ?? 0) > 0) {
      p.sophiaLandingBounceTimer = Math.max(0, (p.sophiaLandingBounceTimer ?? 0) - dt);
    }
    if ((p.sophiaHoverExitTimer ?? 0) > 0) {
      p.sophiaHoverExitTimer = Math.max(0, (p.sophiaHoverExitTimer ?? 0) - dt);
    }
  }

  // Update block bump animations & MultiCoin 6000ms timer (Brick.as)
  if (!callbacks.isGuest) {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const tile = state.tiles[r][c];
        if (
          tile.item?.toLowerCase() === 'multicoin' &&
          tile.multiCoinTimer !== undefined &&
          !tile.multiCoinLastHit
        ) {
          tile.multiCoinTimer = Math.max(0, tile.multiCoinTimer - dt);
          if (tile.multiCoinTimer === 0) tile.multiCoinLastHit = true;
        }
        if ((tile.bumpVel ?? 0) !== 0 || (tile.bumpOffset ?? 0) < 0) {
          tile.bumpOffset = (tile.bumpOffset ?? 0) + (tile.bumpVel ?? 0) * dt;
          tile.bumpVel = (tile.bumpVel ?? 0) + 1000 * dt;
          if (tile.bumpOffset >= 0 && tile.bumpVel > 0) {
            tile.bumpOffset = 0;
            tile.bumpVel = 0;
          }
        }
      }
    }

    // Vine.riseSpeed is 60px/s. Stage-start vines auto-attach the player
    // after their five-tile growth; block vines remain pickups until touched.
    for (const vine of state.vines) {
      if (!vine.active || vine.topY <= vine.targetTopY) continue;
      vine.topY = Math.max(vine.targetTopY, vine.topY - 60 * dt);
      if (!vine.autoClimb || vine.autoClimbStarted || vine.topY > vine.targetTopY) continue;

      vine.autoClimbStarted = true;
      const player = state.player;
      player.vineHidden = false;
      player.climbingVine = true;
      player.vineId = vine.id;
      player.activeVineId = vine.id;
      player.vineAutoClimb = true;
      player.vineExitPending = false;
      player.x = vine.x;
      player.y = state.worldHeight - TILE_SIZE * 2;
      player.vx = 0;
      player.vy = -130;
      player.onGround = false;
      player.wallClinging = false;
      player.wallSide = 0;
      if (player.type === 'sophia') prepareSophiaForVine(player);
    }

    // Update bridge collapse animation (BowserBridge.as)
    if (state.bridgeCollapse) {
      state.bridgeCollapse.timer -= dt;
      if (state.bridgeCollapse.timer <= 0 && state.bridgeCollapse.tiles.length > 0) {
        const nextTile = state.bridgeCollapse.tiles.shift()!;
        const t = state.tiles[nextTile.row]?.[nextTile.col];
        if (t) {
          t.kind = 'empty';
          t.broken = true;
          spawnBrickDebris(
            state,
            nextTile.col * TILE_SIZE + 16,
            nextTile.row * TILE_SIZE + 16,
            '#92400E'
          );
          soundManager.playSound('bridgeBreak');
        }
        state.bridgeCollapse.timer = 0.075;
        if (state.bridgeCollapse.tiles.length === 0) {
          for (const en of state.enemies) {
            if (en.kind === 'bowser' || en.kind === 'bowser_fake') {
              en.state = 'dead';
              en.bowserFallingBridge = true;
              en.vy = 0;
              en.vx = 0;
              en.gravityAffected = true;
              en.stateTimer = 2.0;
              recordEnemyDefeatedStats(state, en);
              soundManager.playSound('bowserFall');
              spawnScoreEffect(state, en.x, en.y - 40, en.scoreValue);
            }
          }
          state.bossBgmTrack = undefined;
          soundManager.setBgm('WIN_CASTLE', false, { charId: p.type, charSkin: p.skinNum });
          state.bridgeCollapse = undefined;
        }
      }
    }
  }

  // Death sequence
  if (p.dead) {
    p.deathTimer -= dt;
    if (p.type !== 'sophia') {
      p.vy += 1200 * dt;
      p.y += p.vy * dt;
    }
    if (p.deathTimer <= 0) {
      callbacks.onPlayerDeath();
    }
    return;
  }

  // Pipe warp animation (Character.as PIPE_ENTER_SPD / PIPE_EXIT_SPD = 50 px/s)
  if (p.pipeState) {
    p.pipeState.timer -= dt;
    const speed = 50;
    if (p.pipeState.phase === 'enter') {
      if (p.pipeState.dir === 'down') p.y += speed * dt;
      else if (p.pipeState.dir === 'right') {
        p.x += speed * dt;
        p.animTimer += dt;
        if (p.animTimer >= 0.08) {
          p.animTimer -= 0.08;
          p.walkFrame = (p.walkFrame + 1) % 12;
        }
      } else if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
        const { dest, number } = p.pipeState;
        p.pipeState = undefined;
        callbacks.onChangeArea(dest, number);
      }
    } else {
      if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
        if (p.pipeState.targetY !== undefined) {
          p.y = p.pipeState.targetY;
        }
        p.onGround = true;
        p.vy = 0;
        p.pipeState = undefined;
      }
    }
    return;
  }

  // Goal / Flagpole / Castle sequence
  if (p.goalState) {
    p.goalState.timer += dt;
    if (p.goalState.winMusicDelay !== undefined) {
      p.goalState.winMusicDelay = Math.max(0, p.goalState.winMusicDelay - dt);
      if (p.goalState.winMusicDelay <= 1e-6) {
        p.goalState.winMusicDelay = undefined;
        p.goalState.winMusicRemaining = (WIN_SONG_DURATIONS_MS[p.type] ?? 5400) / 1000 + 1;
      }
    } else if (
      p.goalState.winMusicRemaining !== undefined &&
      p.goalState.winMusicRemaining > 0
    ) {
      const remainingMusic = p.goalState.winMusicRemaining - dt;
      p.goalState.winMusicRemaining = remainingMusic <= 1e-6 ? 0 : remainingMusic;
    }

    if (p.goalState.phase === 'done') {
      if (
        p.goalState.waitForWinMusic &&
        p.goalState.winMusicDelay === undefined &&
        (p.goalState.winMusicRemaining ?? 0) <= 0
      ) {
        p.goalState.waitForWinMusic = false;
        callbacks.onLevelClear();
      }
      return;
    }

    if (p.goalState.phase === 'sliding' && state.flagpole) {
      if (p.type === 'sophia') {
        if (p.sophiaWallTransitionActive) cancelSophiaWallTransition(p);
        detachSophiaFromSurface(p, { onGround: false });
        setSophiaGeometry(p, 'floor', 'floor', 1, false);
        p.sophiaScaleX = 1;
        p.aimX = 1;
        p.aimY = 0;
      }
      const flagStopY = state.flagpole.bottomY - TILE_SIZE * 1.25;
      p.x = state.flagpole.x - (p.type === 'mario' || p.type === 'luigi' ? 0 : 6);
      p.facing = 1;
      const previousY = p.y;
      const nextY = previousY + 220 * dt;
      const landingY = getFlagpoleSlideLandingY(state, p, previousY, nextY);
      if (landingY !== null) {
        p.y = landingY;
        p.onGround = true;
        p.vy = 0;
      } else {
        p.y = nextY;
        p.onGround = false;
        p.vy = 220;
      }
      const flagTopY = state.flagpole.topY + TILE_SIZE * 0.5;
      state.flagpole.flagY = Math.min(flagStopY, state.flagpole.flagY + 220 * dt);
      const yMid = (flagTopY + flagStopY) * 0.5;
      if (state.flagpole.flagY < yMid) {
        state.flagpole.scoreY = yMid + (yMid - state.flagpole.flagY);
      } else if (state.flagpole.flagY > yMid) {
        state.flagpole.scoreY = yMid - (state.flagpole.flagY - yMid);
      } else {
        state.flagpole.scoreY = yMid;
      }
      if (state.flagpole.flagY >= flagStopY) {
        state.flagpole.scoreY = flagTopY;
        p.vx = 0;
        p.vy = 0;
        p.crouching = false;
        p.facing = p.type === 'mario' || p.type === 'luigi' ? -1 : 1;
        p.goalState.phase = 'flag_delay';
        p.goalState.timer = 0;
      }
      return;
    }

    if (p.goalState.phase === 'flag_delay') {
      if (p.goalState.timer < 0.3) return;
      if (p.type === 'mario' || p.type === 'luigi') {
        p.x += 6;
        state.cameraRightScrollOverride = p.x - state.cameraX;
      }
      p.facing = 1;
      p.vy = 0;
      p.goalState.phase = 'walking';
      p.goalState.timer = 0;
      p.goalState.winMusicDelay = 0.25;
      soundManager.setBgm('WIN', false, { charId: p.type, charSkin: p.skinNum });
    } else if (p.goalState.phase === 'bridge_break') {
      if (state.bridgeCollapse) return;
      p.vx = 0;
      p.vy = 0;
      p.onGround = false;
      p.facing = 1;
      p.goalState.phase = 'walking';
      p.goalState.timer = 0;
    } else if (p.goalState.phase === 'time_bonus') {
      p.vx = 0;
      p.vy = 0;
      p.onGround = true;
      p.onPlatform = false;
      p.crouching = false;
      let accumulator = (p.goalState.timeBonusAccumulator ?? 0) + dt;
      let remaining = p.goalState.timeBonusRemaining ?? 0;
      while (accumulator >= 0.01 && remaining > 0) {
        accumulator -= 0.01;
        remaining--;
        state.timeLeft = remaining;
        state.score += 50;
      }
      p.goalState.timeBonusAccumulator = accumulator;
      p.goalState.timeBonusRemaining = remaining;
      soundManager.setLoop('level-points', 'points', remaining > 0);
      if (remaining <= 0) {
        beginGoalCelebration(
          state,
          p,
          p.goalState.fireworkTargetX ?? state.worldWidth - TILE_SIZE * 3,
          p.goalState.fireworkDigit ?? 0
        );
      }
      return;
    } else if (p.goalState.phase === 'celebrating') {
      p.vx = 0;
      p.vy = 0;
      p.onGround = true;
      p.onPlatform = false;
      p.crouching = false;
      if (state.castleFlag && state.castleFlag.y > state.castleFlag.endY) {
        state.castleFlag.y = Math.max(state.castleFlag.endY, state.castleFlag.y - 90 * dt);
      }

      const positions = p.goalState.fireworkPositions;
      if (positions?.length) {
        p.goalState.fireworkTimer = (p.goalState.fireworkTimer ?? 0) + dt;
        if (!p.goalState.fireworksFinished && p.goalState.fireworkTimer >= 0.4) {
          p.goalState.fireworkTimer -= 0.4;
          const next = positions[p.goalState.fireworkIndex ?? 0];
          if (next) {
            spawnFirework(state, next.x, next.y);
            state.score += 500;
            p.goalState.fireworkIndex = (p.goalState.fireworkIndex ?? 0) + 1;
          } else {
            p.goalState.fireworksFinished = true;
            p.goalState.fireworkTimer = 0;
          }
        } else if (p.goalState.fireworksFinished && p.goalState.fireworkTimer >= 1) {
          p.goalState.phase = 'done';
          if ((p.goalState.winMusicRemaining ?? 0) > 0 || p.goalState.winMusicDelay !== undefined) {
            p.goalState.waitForWinMusic = true;
          } else {
            callbacks.onLevelClear();
          }
        }
      } else if (p.goalState.timer >= (p.goalState.celebrationDuration ?? 2)) {
        p.goalState.phase = 'done';
        if ((p.goalState.winMusicRemaining ?? 0) > 0) {
          p.goalState.waitForWinMusic = true;
        } else {
          callbacks.onLevelClear();
        }
      }
      return;
    } else if (p.goalState.phase === 'entering') {
      return;
    }
  }

  const sophiaWasTransitioning = p.type === 'sophia' && p.sophiaWallTransitionActive === true;
  if (sophiaWasTransitioning) {
    p.inWater =
      state.baseWaterLevel ||
      state.areaType === 'water' ||
      (p.wingTimer ?? 0) > 0 ||
      Boolean(state.activeCheats?.waterMode);
    const transitionGeometry = getSophiaGeometry(p);
    const transitionInput = mapSophiaDirectionalInput(input, transitionGeometry.orientation);
    const previousTransitionInput = mapSophiaDirectionalInput(prevInput, transitionGeometry.orientation);
    const transitionUp =
      transitionInput.up && !previousTransitionInput.up
        ? previousTransitionInput.up
        : transitionInput.up;
    updateSophiaAimPoseTimer(p, transitionUp, previousTransitionInput.up, dt);
    if (p.sophiaTurnTimer > 0) p.sophiaTurnTimer = Math.max(0, p.sophiaTurnTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.starTimer > 0) {
      p.starTimer = Math.max(0, p.starTimer - dt);
      if (p.starTimer === 0) soundManager.setBgm(resolveActivePlayingBgmTrack(state), state.hurryUp);
    }
    if (p.shootAnimTimer > 0) p.shootAnimTimer = Math.max(0, p.shootAnimTimer - dt);
    if (!callbacks.isGuest) {
    updateMovingPlatforms(state, p, dt);
  }
    const transition = p.sophiaWallTransition;
    if (transition?.platformId) {
      const support = state.platforms.find((platform) => platform.id === transition.platformId);
      if (support) {
        const dx = support.x - (transition.platformX ?? support.x);
        const dy = support.y - (transition.platformY ?? support.y);
        p.x += dx;
        p.y += dy;
        transition.x += dx;
        transition.y += dy;
        transition.platformX = support.x;
        transition.platformY = support.y;
      } else {
        cancelSophiaWallTransition(p);
      }
    }
  }
  updateSophiaWallTransitionOffset(p, dt);
  updateSophiaCameraOffset(p, dt);
  if (sophiaWasTransitioning) return;

  // Decrement timers (hammerTimer / hammerWeaponTimer are ticked in enemies.ts)
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.starTimer > 0) {
    p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.starTimer === 0) {
      soundManager.setBgm(resolveActivePlayingBgmTrack(state), state.hurryUp);
    }
  }
  if (p.wingTimer > 0) {
    p.wingTimer = Math.max(0, p.wingTimer - dt);
  }
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.shootAnimTimer > 0) p.shootAnimTimer = Math.max(0, p.shootAnimTimer - dt);
  if (p.sophiaTurnTimer && p.sophiaTurnTimer > 0) {
    p.sophiaTurnTimer = Math.max(0, p.sophiaTurnTimer - dt);
  }
  if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
    if (p.slideTimer === 0) p.attackSlide = false;
  } else {
    p.attackSlide = false;
  }
  if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
  if (p.jumpSpinTimer > 0) p.jumpSpinTimer = Math.max(0, p.jumpSpinTimer - dt);

  p.inWater =
    state.baseWaterLevel ||
    state.areaType === 'water' ||
    (p.wingTimer ?? 0) > 0 ||
    Boolean(state.activeCheats?.waterMode);

  // Sophia remaps directional controls to her current surface orientation.
  let sophiaGeometry = p.type === 'sophia' ? getSophiaGeometry(p) : undefined;
  const mappedDirectionalInput = sophiaGeometry
    ? mapSophiaDirectionalInput(input, sophiaGeometry.orientation)
    : input;
  const previousDirectionalInput =
    p.type === 'sophia' && p.sophiaDirectionSyncPending
      ? { left: false, right: false, up: false, down: false }
      : sophiaGeometry
        ? mapSophiaDirectionalInput(prevInput, sophiaGeometry.orientation)
        : prevInput;
  if (p.type === 'sophia' && p.sophiaDirectionSyncPending) p.sophiaDirectionSyncPending = false;

  const directionalInput =
    p.goalState?.phase === 'walking'
      ? { ...mappedDirectionalInput, right: true, left: false }
      : mappedDirectionalInput;
  const movementAxis = sophiaGeometry?.vertical ? 'y' : 'x';

  const classicSimonLocked =
    Boolean(state.activeCheats?.classicSimon) &&
    p.type === 'simon' &&
    !p.onGround &&
    !p.launchedFromGreenSpring &&
    !p.inWater &&
    p.classicSimonLockedVx !== null &&
    p.classicSimonLockedVx !== undefined;

  // Facing & Aiming
  const moveDir =
    p.goalState?.phase === 'walking'
      ? 1
      : (directionalInput.right ? 1 : 0) - (directionalInput.left ? 1 : 0);

  if (p.type === 'sophia') {
    if (!p.sophiaWallTransitionActive) {
      const heldDirection =
        directionalInput.right && !directionalInput.left
          ? 1
          : directionalInput.left && !directionalInput.right
            ? -1
            : 0;
      const pressedDirection =
        directionalInput.right && !previousDirectionalInput.right
          ? 1
          : directionalInput.left && !previousDirectionalInput.left
            ? -1
            : 0;
      const facingBeforeInput = p.sophiaScaleX ?? p.facing;

      if (directionalInput.up && !previousDirectionalInput.up) {
        p.sophiaTurnTimer = 0;
      }
      if (
        pressedDirection !== 0 &&
        !directionalInput.up &&
        ((p.sophiaAimUpProgress ?? 0) < 1 ||
          previousDirectionalInput.up ||
          (p.sophiaAimPoseTimer ?? 0) > 0) &&
        facingBeforeInput !== pressedDirection
      ) {
        p.facing = pressedDirection as 1 | -1;
        p.sophiaScaleX = pressedDirection as 1 | -1;
        p.sophiaTurnTimer = Math.max(0, 0.12 - dt);
      }
      if (heldDirection !== 0 && facingBeforeInput !== heldDirection) {
        p.facing = heldDirection as 1 | -1;
        p.sophiaScaleX = heldDirection as 1 | -1;
      }
    }
  } else if (!p.wallClinging && moveDir !== 0 && !classicSimonLocked) {
    p.facing = moveDir as 1 | -1;
  }

  if (!(p.type === 'sophia' && p.sophiaWallTransitionActive)) {
    p.aimX = moveDir !== 0 ? moveDir : p.facing;
    if (directionalInput.up && !directionalInput.down) {
      if (p.type === 'sophia') p.sophiaTurnTimer = 0;
      p.aimY = -1;
      if (moveDir === 0) p.aimX = 0;
    } else if (directionalInput.down && !directionalInput.up) {
      if (p.type === 'bill') {
        if (moveDir !== 0 || !p.onGround) {
          p.aimY = 1;
          if (moveDir === 0 && !p.onGround) p.aimX = 0;
        } else {
          p.aimY = 0;
        }
      } else {
        p.aimY = 1;
      }
    } else {
      p.aimY = 0;
    }
  }

  if (p.type === 'sophia' && !p.climbingVine) {
    updateSophiaAimPoseTimer(p, directionalInput.up, previousDirectionalInput.up, dt);
  }

  // Skin traits
  const isQuickMan = p.type === 'bass' && (p.skinNum === 7 || p.skinNum === 8);
  const isRokkoChan = p.type === 'megaman' && p.skinNum === 11;
  const skinDisableSlide =
    isQuickMan ||
    (p.type === 'megaman' &&
      (p.skinNum === 16 || p.skinNum === 17 || p.skinNum === 25 || p.skinNum === 26));
  const isPit = p.type === 'samus' && (p.skinNum === 6 || p.skinNum === 11);

  // Crouching / Morph Ball with ceiling headroom enforcement
  const standingHeight = p.powerTier > 0 ? meta.tallHeight : meta.baseHeight;
  const hasStandHeadroom = () => canOccupyBox(state, p.x, p.y, meta.baseWidth, standingHeight);
  const prevSlideTimer = p.slideTimer;

  const wantsCrouch = !p.goalState && input.down && p.onGround && p.type !== 'sophia';
  let forcedCrouch = false;
  if (p.onGround && p.crouchJump) p.crouchJump = false;
  if (p.crouchJump && !p.onGround && (p.type === 'mario' || p.type === 'luigi')) {
    p.crouching = true;
  } else if (p.type === 'samus' && p.upgrades.includes('morphBall') && !isPit) {
    if (isJustPressed(input, prevInput, 'down') && p.onGround) {
      p.morphBall = !p.morphBall;
      if (!p.morphBall && !hasStandHeadroom()) {
        p.morphBall = true;
      }
    } else if (isJustPressed(input, prevInput, 'up') && p.morphBall) {
      if (hasStandHeadroom()) {
        p.morphBall = false;
      }
    }
    p.crouching = false;
  } else if (p.type === 'bill') {
    const billWantsCrouch = wantsCrouch && moveDir === 0;
    if (p.crouching && !billWantsCrouch && !hasStandHeadroom()) {
      p.crouching = true;
      forcedCrouch = true;
    } else {
      p.crouching = billWantsCrouch;
    }
  } else {
    if ((p.crouching || prevSlideTimer > 0) && !wantsCrouch) {
      if (!hasStandHeadroom()) {
        p.crouching = true;
        forcedCrouch = true;
      } else {
        p.crouching = false;
      }
    } else {
      p.crouching = wantsCrouch;
    }
  }

  // Physical hitbox width & height matching SWF hRect state (bottom-center anchor)
  const dims = getHeroHitboxDimensions(p);
  p.width = dims.width;
  p.height = dims.height;

  // Vine climbing check
  const attachedVine = p.climbingVine
    ? state.vines.find((vine) => vine.id === (p.vineId ?? p.activeVineId) && vine.active)
    : undefined;
  const nearVine =
    attachedVine ??
    state.vines.find(
      (vine) =>
        vine.active &&
        p.x + p.width / 2 > vine.x - 7 &&
        p.x - p.width / 2 < vine.x + 7 &&
        p.y >= vine.topY &&
        p.y - p.height <= vine.y
    );

  if (
    !p.climbingVine &&
    nearVine &&
    p.y <= (nearVine.yStart ?? nearVine.y) &&
    (nearVine.autoClimb || input.up || (input.down && !p.onGround))
  ) {
    p.climbingVine = true;
    p.vineId = nearVine.id;
    p.activeVineId = nearVine.id;
    p.vineAutoClimb = false;
    p.vineExitPending = false;
    p.x = nearVine.x;
    if (p.y - p.height <= nearVine.topY) p.y = nearVine.topY + p.height;
    p.vx = 0;
    p.vy = 0;
    if (p.type === 'sophia') prepareSophiaForVine(p);
  } else if (p.climbingVine && !attachedVine) {
    p.climbingVine = false;
    p.vineId = undefined;
    p.activeVineId = undefined;
    p.vineAutoClimb = false;
    p.vineExitPending = false;
  }

  if (p.climbingVine && ((prevInput.left && !input.left) || (prevInput.right && !input.right))) {
    p.vineExitPending = true;
  }

  if (p.climbingVine && p.vineExitPending && input.left !== input.right) {
    const vine = state.vines.find(
      (candidate) => candidate.id === (p.vineId ?? p.activeVineId) && candidate.active
    );
    const direction = input.right ? 1 : -1;
    if (vine) p.x = vine.x + direction * (7 + p.width / 2);
    p.climbingVine = false;
    p.vineId = undefined;
    p.activeVineId = undefined;
    p.vineAutoClimb = false;
    p.vineExitPending = false;
    p.vx = 0;
    p.vy = 0;
  }

  if (p.climbingVine) {
    if (p.type === 'sophia') {
      deactivateSophiaHover(p);
      p.sophiaJumpStartTimer = 0;
    }
    const vine = state.vines.find(
      (candidate) => candidate.id === (p.vineId ?? p.activeVineId) && candidate.active
    );
    if (!vine) {
      p.climbingVine = false;
      p.vineAutoClimb = false;
      p.vineId = undefined;
      p.activeVineId = undefined;
    } else {
      const climbDirection = p.vineAutoClimb ? -1 : input.down ? 1 : input.up ? -1 : 0;
      p.vy = climbDirection * 130;
      const nextY = p.y + p.vy * dt;
      const nextHeadY = nextY - p.height;
      p.y = nextY;
      const destArea = vine.vineDest ?? vine.dest;
      if (nextY < 0 && destArea) {
        p.climbingVine = false;
        p.vineId = undefined;
        p.activeVineId = undefined;
        p.vineAutoClimb = false;
        p.vineExitPending = false;
        soundManager.playSound('pipe');
        callbacks.onChangeArea(destArea, vine.vineExitNumber ?? vine.pipeNum ?? 0);
        return;
      } else if (nextY >= state.worldHeight - TILE_SIZE * 2 && state.mode === 'playing') {
        p.y = state.worldHeight - TILE_SIZE * 2;
        if (p.vy > 0) p.vy = 0;
      } else if (nextHeadY <= vine.topY && nextHeadY > 0) {
        p.y = vine.topY + p.height;
        if (p.vy < 0) p.vy = 0;
        p.vineAutoClimb = false;
      }
      if (!p.vineAutoClimb && p.type !== 'sophia' && isJustPressed(input, prevInput, 'jump')) {
        p.climbingVine = false;
        p.vineId = undefined;
        p.activeVineId = undefined;
        p.vy = -meta.jumpPower * 0.85;
      }
    }
  } else {
    // Slide / Dash trigger for MegaMan & Bass (MegaManBase.as SLIDE_SPEED = 300)
    if (
      (p.type === 'megaman' || p.type === 'bass') &&
      !skinDisableSlide &&
      p.onGround &&
      input.down &&
      isJustPressed(input, prevInput, 'jump')
    ) {
      p.slideTimer = 0.34;
      p.vx = p.facing * 300;
    } else if (
      isRokkoChan &&
      p.slideTimer > 0 &&
      isJustPressed(input, prevInput, 'jump') &&
      !input.down
    ) {
      p.slideTimer = 0;
      p.vy = -650;
      p.onGround = false;
      p.jumpsRemaining = 0;
      soundManager.playSound('jump');
    }

    // Horizontal Movement
    const isRunning = !p.goalState && Boolean(meta.canSprint) && input.run;
    const baseWalk = isQuickMan ? meta.walkSpeed * 1.3 : meta.walkSpeed;
    const maxSpd = p.slideTimer > 0 ? 300 : isRunning ? meta.runSpeed : baseWalk;
    const walksSlowInWater = p.type === 'mario' || p.type === 'luigi';
    const groundedWaterCap = p.inWater && p.onGround && walksSlowInWater ? 90 : null;
    const waterFactor = p.inWater && walksSlowInWater ? 0.68 : 1;

    const groundAttackStop =
      p.onGround &&
      ((p.type === 'link' && p.attackTimer > 0) ||
        (p.type === 'simon' && p.attackTimer > 0) ||
        (p.type === 'bass' && p.shootAnimTimer > 0) ||
        (isPit && input.up && !input.down));

    const targetVx = groundAttackStop
      ? 0
      : forcedCrouch
        ? moveDir * baseWalk * 0.6 * waterFactor
        : p.crouching && !isPit && p.type !== 'samus'
          ? 0
          : groundedWaterCap !== null
            ? moveDir * groundedWaterCap
            : moveDir * maxSpd * waterFactor;

    if (p.type === 'sophia' && p.slideTimer <= 0) {
      if (p.sophiaWallTransitionActive) {
        p.vx = 0;
        p.vy = 0;
      } else {
        const maxSophiaSpeed = p.inWater ? (input.jump ? 200 : 130) : 185;
        const groundedOnSurface =
          p.onGround || p.onPlatform || sophiaGeometry?.support !== 'none';
        const minimumTangentialSpeed = movementAxis === 'x' || groundedOnSurface ? 5 : 0;
        if (movementAxis === 'y') {
          p.vy = updateSophiaTangentialVelocity(
            p.vy,
            directionalInput,
            groundedOnSurface,
            dt,
            maxSophiaSpeed,
            minimumTangentialSpeed
          );
          if (!(p.jumpRise && p.sophiaJumpTargetX !== undefined)) p.vx = 0;
        } else {
          p.vx = updateSophiaTangentialVelocity(
            p.vx,
            directionalInput,
            groundedOnSurface,
            dt,
            maxSophiaSpeed,
            minimumTangentialSpeed
          );
        }
      }
    } else if (classicSimonLocked) {
      p.vx = p.classicSimonLockedVx!;
    } else if (p.slideTimer <= 0) {
      if (meta.acceleration !== undefined) {
        const accelerating = moveDir !== 0 && !p.crouching && !groundAttackStop;
        if (accelerating) {
          const accel =
            input.run && !p.inWater ? (meta.runAcceleration ?? meta.acceleration) : meta.acceleration;
          p.vx += moveDir * accel * dt;
          if (p.onGround && p.vx * moveDir < 0) {
            p.vx *= Math.pow(meta.skidFriction ?? 0.03, dt);
          }
        } else if (p.onGround) {
          const friction = p.crouching
            ? (meta.crouchFriction ?? meta.groundFriction ?? 0.075)
            : (meta.groundFriction ?? 0.075);
          p.vx *= Math.pow(friction, dt);
          if (Math.abs(p.vx) < 40) p.vx = 0;
        }

        const runSpeedAllowed = input.run && !p.inWater && !p.crouching;
        const effectiveWalkMax = groundedWaterCap ?? meta.walkSpeed * waterFactor;
        const maxSpeed =
          groundedWaterCap !== null
            ? groundedWaterCap
            : runSpeedAllowed || (Math.abs(p.vx) > effectiveWalkMax && moveDir !== 0)
              ? meta.runSpeed
              : effectiveWalkMax;
        p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx));
        if ((!runSpeedAllowed || groundedWaterCap !== null) && Math.abs(p.vx) > effectiveWalkMax && moveDir !== 0) {
          p.vx *= Math.pow(0.02, dt);
          if (accelerating && Math.abs(p.vx) < effectiveWalkMax) {
            p.vx = Math.sign(p.vx) * effectiveWalkMax;
          }
        }
      } else if (meta.instantMove) {
        if (groundAttackStop || (p.crouching && !isPit && p.type !== 'samus')) {
          p.vx = 0;
        } else if (moveDir !== 0) {
          p.vx = targetVx;
        } else if (meta.preservesAirVxOnRelease && !p.onGround && !p.onPlatform) {
          // Bill.as:347 keeps airborne vx when neither left nor right is pressed.
        } else {
          p.vx = 0;
        }
      } else {
        const accel = p.onGround ? 1250 : 780;
        if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
        else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
      }
    }

    // Coyote time & Jump buffer
    if (p.onGround || p.onPlatform) {
      p.coyoteTimer = 0.09;
      p.jumpsRemaining = p.maxJumps;
      p.stompCombo = 0;
      p.classicSimonLockedVx = null;
      p.launchedFromGreenSpring = false;
      p.jumpSlashActive = false;
      p.ryuWallJumpNoBrick = false;
      p.linkThrust = undefined;
      p.linkThrustTimer = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      if (p.type === 'link' && !p.climbingVine && !p.dead && !p.goalState && !p.pipeState && p.attackTimer <= 0) {
        if (input.down && !input.up) {
          p.linkThrustTimer = p.linkThrust === 'down' ? (p.linkThrustTimer ?? 0) + dt : 0;
          p.linkThrust = 'down';
        } else if (input.up && !input.down) {
          p.linkThrustTimer = p.linkThrust === 'up' ? (p.linkThrustTimer ?? 0) + dt : 0;
          p.linkThrust = 'up';
        } else {
          p.linkThrust = undefined;
          p.linkThrustTimer = 0;
        }
      } else if (p.linkThrust) {
        p.linkThrust = undefined;
        p.linkThrustTimer = 0;
      }
    }

    if (!p.goalState && isJustPressed(input, prevInput, 'jump')) {
      p.jumpBufferTimer = 0.11;
    } else {
      p.jumpBufferTimer = p.goalState ? 0 : Math.max(0, p.jumpBufferTimer - dt);
    }

    // Execute Jump / Wall Jump / Swim
    if (p.jumpBufferTimer > 0 && p.slideTimer <= 0) {
      const sophiaSurfaceJump =
        p.type === 'sophia' &&
        sophiaGeometry?.orientation !== 'floor' &&
        sophiaGeometry?.support !== undefined &&
        sophiaGeometry.support !== 'none';

      if (p.type === 'sophia') {
        if (p.sophiaWallTransitionActive || p.climbingVine) {
          p.jumpBufferTimer = 0;
        } else if (p.sophiaJumpStartTimer && p.sophiaJumpStartTimer > 0) {
          p.jumpBufferTimer = 0;
        } else if (p.onGround || p.onPlatform || sophiaSurfaceJump) {
          p.jumpBufferTimer = 0;
          p.sophiaJumpReleased = false;
          p.sophiaJumpStartTimer = 0.06;
          p.sophiaBaseBounceActive = false;
          p.sophiaBaseBounceTimer = 0;
          p.sophiaBaseBounceOffsetY = 0;
        } else {
          p.jumpBufferTimer = 0;
        }
      } else if (p.inWater && (p.type === 'mario' || p.type === 'luigi')) {
        p.jumpBufferTimer = 0;
        p.vy = -(meta.jumpPowerWater ?? 200);
        p.jumpReleased = false;
        p.jumpRise = false;
        soundManager.playSound('swim');
      } else if (p.wallClinging && p.type === 'ryu') {
        p.jumpBufferTimer = 0;
        if (input.down) {
          p.wallClinging = false;
          p.vy = 0;
        } else {
          const adjCol =
            p.wallSide > 0
              ? Math.floor((p.x + p.width / 2 + 1) / TILE_SIZE)
              : Math.floor((p.x - p.width / 2 - 1) / TILE_SIZE);
          const topAdjRow = Math.floor((p.y - p.height - 10) / TILE_SIZE);
          const atTopJumpEdge = !isSolidAt(state, adjCol, topAdjRow);
          const pressingAway =
            (p.wallSide < 0 && input.right) || (p.wallSide > 0 && input.left);
          if (pressingAway || atTopJumpEdge) {
            p.wallClinging = false;
            p.ryuWallJumpNoBrick = true;
            p.vy = -(atTopJumpEdge && !pressingAway ? 430 : 300);
            if (pressingAway) {
              p.vx = -p.wallSide * meta.walkSpeed;
              p.facing = (-p.wallSide) as 1 | -1;
            }
            p.jumpReleased = false;
            soundManager.playSound('ryuJump');
          }
        }
      } else if (p.onGround || p.onPlatform || p.coyoteTimer > 0 || p.jumpsRemaining > 0) {
        if (!p.onGround && !p.onPlatform && p.coyoteTimer <= 0) {
          p.jumpsRemaining = Math.max(0, p.jumpsRemaining - 1);
        } else {
          p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
        }
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.onGround = false;
        p.onPlatform = false;

        const isMarioFamily = p.type === 'mario' || p.type === 'luigi';
        p.crouchJump = isMarioFamily && input.down && p.crouching;
        const isRunJump = isMarioFamily && Math.abs(p.vx) >= (meta.jumpRunThreshold ?? 175);

        let jumpSpeed: number;
        if (isMarioFamily && meta.jumpSpeedNormal !== undefined) {
          jumpSpeed = isRunJump ? (meta.jumpSpeedRun ?? meta.jumpSpeedNormal) : meta.jumpSpeedNormal;
        } else if (p.inWater) {
          if (p.type === 'samus') {
            jumpSpeed = p.upgrades.includes('highJump') ? 580 : 500;
          } else if (p.type === 'bass' && !isQuickMan) {
            jumpSpeed = p.upgrades.includes('highJump')
              ? (meta.jumpPowerWaterHighJump ?? 560)
              : (meta.jumpPowerWater ?? 500);
          } else if (isQuickMan) {
            jumpSpeed = meta.jumpPowerWaterHighJump ?? 560;
          } else {
            jumpSpeed = meta.jumpPowerWater ?? meta.jumpPower;
          }
        } else if (isQuickMan) {
          jumpSpeed = 650;
        } else if (p.type === 'samus') {
          jumpSpeed = p.upgrades.includes('highJump')
            ? (meta.jumpPowerHighJump ?? 580)
            : meta.jumpPower;
        } else if (p.type === 'megaman') {
          jumpSpeed = 650;
        } else if (p.type === 'bass' && p.upgrades.includes('highJump')) {
          jumpSpeed = meta.jumpPowerHighJump ?? 650;
        } else {
          jumpSpeed = meta.jumpPower;
          if (p.type === 'simon' && state.activeCheats?.classicSimon) {
            p.classicSimonLockedVx = moveDir * meta.walkSpeed;
            p.vx = p.classicSimonLockedVx;
          }
        }

        const highJumpBonus =
          p.upgrades.includes('highJump') && p.type !== 'samus' && p.type !== 'bass' ? 1.14 : 1;
        p.vy = -jumpSpeed * highJumpBonus;
        p.jumpReleased = false;

        if (isMarioFamily && meta.jumpHeightNormal !== undefined) {
          p.jumpRise = true;
          p.jumpTargetY =
            p.y -
            (isRunJump
              ? (meta.jumpHeightRun ?? meta.jumpHeightNormal)
              : meta.jumpHeightNormal) *
              highJumpBonus;
          p.jumpMinY = p.y - (meta.jumpHeightMin ?? 38) * highJumpBonus;
        } else {
          p.jumpRise = false;
          p.jumpTargetY = undefined;
          p.jumpMinY = undefined;
        }

        if (p.type === 'samus' && moveDir !== 0 && !p.morphBall) {
          p.jumpSpinTimer = 0.6;
        }
        const isPitHero = p.type === 'samus' && (p.skinNum === 6 || p.skinNum === 11);
        const jumpCue = isPitHero
          ? 'pitJump'
          : p.type === 'samus'
            ? 'samusJump'
            : p.type === 'link'
              ? 'linkJump'
              : p.type === 'ryu'
                ? 'ryuJump'
                : p.powerTier > 0
                  ? 'bigJump'
                  : 'jump';
        soundManager.playSound(jumpCue);
      }
    }

    // AS3 relJmpBtn(): sets frictionY = true & jumpReleased = true ONLY for characters with variable jump cut.
    if (p.type !== 'sophia' && meta.hasVariableJump && prevInput.jump && !input.jump) {
      p.jumpReleased = true;
      if (p.jumpRise && p.jumpMinY !== undefined && p.y <= p.jumpMinY) {
        p.jumpRise = false;
      }
    }

    // Sophia's BASE_VERT_TMR waits 60ms after pressJmpBtn() before jump().
    if (p.type === 'sophia' && (p.sophiaJumpStartTimer ?? 0) > 0) {
      p.sophiaJumpStartTimer = Math.max(0, (p.sophiaJumpStartTimer ?? 0) - dt);
      if (p.sophiaJumpStartTimer === 0) {
        const orientation = getSophiaGeometry(p).orientation;
        p.coyoteTimer = 0;
        p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
        p.onGround = false;
        p.onPlatform = false;
        p.sophiaSupport = 'none';
        p.standingPlatformId = undefined;
        p.standingPlatformX = undefined;
        p.standingPlatformY = undefined;
        p.jumpReleased = false;
        p.sophiaJumpReleased = !input.jump;
        p.jumpRise = true;
        p.jumpMinY = undefined;
        if (orientation === 'left-wall' || orientation === 'right-wall') {
          const jump = getSophiaWallJumpMotion(orientation, p.x);
          p.vx = jump.vx;
          p.sophiaJumpTargetX = jump.targetX;
          p.jumpTargetY = undefined;
        } else {
          const direction = orientation === 'floor' ? 1 : -1;
          const jumpHeight = p.inWater && !directionalInput.down ? 130 : 82;
          p.vy = -400 * direction;
          p.jumpTargetY = p.y - jumpHeight * direction;
          p.sophiaJumpTargetX = undefined;
        }
        soundManager.playSound('sophiaJump');
      }
    }

    if (p.type === 'sophia') sophiaGeometry = getSophiaGeometry(p);

    // Sophia III Hover Thrusters (Sophia.as: HOVER_MAX = 8 ticks)
    if (p.type === 'sophia') {
      const starPowered = p.starTimer > 0;
      const infiniteAmmo = Boolean(state.activeCheats?.infiniteAmmo);
      const springActive = state.springs.some(
        (spring) =>
          spring.compressTimer > 0 &&
          Math.abs(p.x - spring.x) < (p.width + spring.width) / 2 &&
          p.y <= spring.y &&
          p.y > spring.y - spring.height - 8
      );

      const sophiaSupported =
        sophiaGeometry?.orientation === 'floor' &&
        (p.onGround || p.onPlatform || sophiaGeometry.support === 'floor');
      if (sophiaSupported) {
        deactivateSophiaHover(p);
        if (!input.jump) p.sophiaJumpReleased = true;
      } else if (!input.jump) {
        p.sophiaJumpReleased = true;
        if (p.sophiaHovering) {
          p.sophiaHovering = false;
          p.sophiaHoverTransitionTimer = 0;
        }
      }

      const canReengageHover =
        getSophiaGeometry(p).orientation === 'floor' || !p.sophiaHoverEngaged;
      if (
        isJustPressed(input, prevInput, 'jump') &&
        !sophiaSupported &&
        p.sophiaJumpReleased &&
        canReengageHover &&
        !p.sophiaWallTransitionActive &&
        !p.climbingVine &&
        p.upgrades.includes('UPG_hover') &&
        !p.inWater &&
        !springActive &&
        (p.hoverFuel > 0 || starPowered || infiniteAmmo) &&
        canSophiaDropFromWall(state, p)
      ) {
        const firstEngagement = !p.sophiaHoverEngaged;
        p.sophiaHovering = true;
        p.sophiaHoverEngaged = true;
        p.sophiaHoverTransitionTimer = firstEngagement ? 0.06 : 0;
        p.sophiaHoverFlameTimer = 0.025;
        p.sophiaHoverFlameFrame = 'big';
        p.sophiaHoverExitTimer = 0;
        p.sophiaSupport = 'none';
        if (getSophiaGeometry(p).orientation !== 'floor') {
          detachSophiaFromSurface(p, { onGround: false });
        }
        if (p.sophiaHoverDrainTimer <= 0) p.sophiaHoverDrainTimer = 0.3;
        p.jumpRise = false;
        p.jumpTargetY = undefined;
        p.sophiaJumpTargetX = undefined;
      }

      if (p.inWater && (p.sophiaHovering || p.sophiaHoverEngaged)) {
        deactivateSophiaHover(p);
      }
      let hoverActiveDt = 0;
      if (p.sophiaHovering) {
        const transitionRemaining = p.sophiaHoverTransitionTimer ?? 0;
        hoverActiveDt = transitionRemaining > 0 ? Math.max(0, dt - transitionRemaining) : dt;
        p.sophiaHoverTransitionTimer = Math.max(0, transitionRemaining - dt);
      } else {
        p.sophiaHoverTransitionTimer = 0;
        p.sophiaHoverFlameTimer = 0;
      }

      if (p.sophiaHovering) {
        p.sophiaHoverDrainTimer = Math.max(0, p.sophiaHoverDrainTimer - dt);
        while (p.sophiaHoverDrainTimer <= 0) {
          if (!starPowered && !infiniteAmmo) p.hoverFuel = Math.max(0, p.hoverFuel - 1);
          p.sophiaHoverDrainTimer += 0.3;
          if (p.hoverFuel <= 0 && !starPowered && !infiniteAmmo) {
            p.sophiaHovering = false;
            p.sophiaHoverTransitionTimer = 0;
            break;
          }
        }
        if (p.sophiaHovering) {
          p.vy = Math.max(-100, p.vy - 2400 * dt);
        }
      } else if (p.hoverFuel < p.maxHoverFuel) {
        p.sophiaHoverRechargeTimer = Math.max(0, p.sophiaHoverRechargeTimer - dt);
        while (p.sophiaHoverRechargeTimer <= 0 && p.hoverFuel < p.maxHoverFuel) {
          p.hoverFuel += 1;
          p.sophiaHoverRechargeTimer += 2;
        }
      } else {
        p.sophiaHoverRechargeTimer = 2;
      }

      if (p.sophiaHovering && hoverActiveDt > 0) {
        let flameTimer = (p.sophiaHoverFlameTimer ?? 0.025) - hoverActiveDt;
        while (flameTimer <= 0) {
          p.sophiaHoverFlameFrame = p.sophiaHoverFlameFrame === 'small' ? 'big' : 'small';
          flameTimer += 0.025;
        }
        p.sophiaHoverFlameTimer = flameTimer;
      } else if (!p.sophiaHovering) {
        p.sophiaHoverFlameTimer = 0;
      }
      soundManager.setLoop('sophia-hover', 'sophiaHover', p.sophiaHovering);
    }

    if (p.type === 'sophia') sophiaGeometry = getSophiaGeometry(p);

    const sophiaAttached =
      p.type === 'sophia' &&
      sophiaGeometry?.support !== undefined &&
      sophiaGeometry.support !== 'none' &&
      sophiaGeometry.orientation !== 'floor';
    const sophiaWallAttached = sophiaAttached && sophiaGeometry?.vertical === true;
    const sophiaCeilingAttached = sophiaAttached && sophiaGeometry?.orientation === 'ceiling';
    const sophiaAttachedPlatform = sophiaAttached && p.onPlatform && Boolean(p.standingPlatformId);

    updateSophiaWaterMovement(p, directionalInput, dt);

    let grav = meta.gravity;
    if (p.climbingVine || sophiaAttached || (p.type === 'sophia' && p.inWater)) {
      grav = 0;
    } else if (p.inWater) {
      grav = meta.gravityWater ?? meta.gravity * 0.34;
    } else if (p.wallClinging) {
      grav = p.type === 'ryu' ? 0 : 140;
    }

    if (p.wallClinging && p.type === 'ryu') {
      const climbDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      p.vy = climbDir * 120;
    } else if (
      !p.jumpRise &&
      !p.sophiaHovering &&
      !sophiaAttached &&
      !p.onGround &&
      p.sophiaJumpStartTimer <= 0
    ) {
      const maxFallSpeed = p.inWater
        ? p.type === 'sophia'
          ? 250
          : (meta.maxFallSpeedWater ?? meta.maxFallSpeed ?? 260)
        : (meta.maxFallSpeed ?? 720);
      p.vy = Math.min(maxFallSpeed, p.vy + grav * dt);
    }

    if (p.type === 'sophia' && p.inWater && !p.jumpRise) {
      const waterSpeedLimit = sophiaAttached ? 80 : 190;
      p.vy = Math.max(-waterSpeedLimit, Math.min(waterSpeedLimit, p.vy));
    }

    // Pit Vacuum Zones in water levels (PitVacuum.as: horzPullPwr=400, vertPullPwr=600)
    if (
      p.inWater &&
      (p.type === 'mario' || p.type === 'luigi') &&
      (state.pitVacuums?.length ?? 0) > 0
    ) {
      const halfW = p.width / 2;
      for (const pv of state.pitVacuums) {
        if (
          p.x + halfW >= pv.x &&
          p.x - halfW <= pv.x + pv.width &&
          p.y > state.worldHeight - TILE_SIZE * 3
        ) {
          if (pv.dir === 'left') p.vx -= 400 * dt;
          else if (pv.dir === 'right') p.vx += 400 * dt;
          p.vy += 600 * dt;
          break;
        }
      }
    }

    // Move & Collide X
    const prevX = p.x;
    p.x += p.vx * dt;
    const halfW = p.width / 2;
    const getCollisionBounds = () => getHeroCollisionBounds(p);
    const xBounds = getCollisionBounds();
    const topRow = Math.floor((xBounds.top + 3) / TILE_SIZE);
    const botRow = Math.floor((xBounds.bottom - 3) / TILE_SIZE);
    let sophiaAttachedDuringXCollision = false;

    const prevWallCling = p.wallClinging;
    const prevWallSide = p.wallSide;
    p.wallClinging = false;

    if (p.vx > 0 || (prevWallCling && prevWallSide === 1 && input.right)) {
      const rightCol = Math.floor((xBounds.right + 0.5) / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, rightCol, r)) {
          p.x -= xBounds.right - rightCol * TILE_SIZE + 0.01;
          const ground = {
            left: rightCol * TILE_SIZE,
            top: r * TILE_SIZE,
            right: (rightCol + 1) * TILE_SIZE,
            bottom: (r + 1) * TILE_SIZE,
          };
          const wallJumpImpact =
            p.type === 'sophia' &&
            p.jumpRise &&
            p.sophiaJumpTargetX !== undefined &&
            getSophiaGeometry(p).orientation === 'left-wall';
          const adjacentGround = getSophiaVisibleGridGround(state, {
            x: (rightCol - 1) * TILE_SIZE,
            y: r * TILE_SIZE,
          });
          const attachedToWall =
            wallJumpImpact &&
            !adjacentGround &&
            attachSophiaToSurfaceImmediately(p, 'right-wall', ground);
          const ceilingJumpTransition =
            !attachedToWall && tryStartSophiaCeilingJumpWallTransition(p, 'right-wall', ground);
          if (attachedToWall || ceilingJumpTransition) {
            p.sophiaJumpTargetX = undefined;
            sophiaAttachedDuringXCollision = true;
          } else {
            p.vx = 0;
          }
          if (p.type === 'ryu' && !p.onGround && input.right) {
            p.wallClinging = true;
            p.wallSide = 1;
            p.jumpSlashActive = false;
            p.ryuWallJumpNoBrick = false;
            p.vy = Math.min(p.vy, 60);
          }
          break;
        }
      }
    } else if (p.vx < 0 || (prevWallCling && prevWallSide === -1 && input.left)) {
      const leftCol = Math.floor((xBounds.left - 0.5) / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, leftCol, r)) {
          p.x += (leftCol + 1) * TILE_SIZE - xBounds.left + 0.01;
          const ground = {
            left: leftCol * TILE_SIZE,
            top: r * TILE_SIZE,
            right: (leftCol + 1) * TILE_SIZE,
            bottom: (r + 1) * TILE_SIZE,
          };
          const wallJumpImpact =
            p.type === 'sophia' &&
            p.jumpRise &&
            p.sophiaJumpTargetX !== undefined &&
            getSophiaGeometry(p).orientation === 'right-wall';
          const adjacentGround = getSophiaVisibleGridGround(state, {
            x: (leftCol + 1) * TILE_SIZE,
            y: r * TILE_SIZE,
          });
          const attachedToWall =
            wallJumpImpact &&
            !adjacentGround &&
            attachSophiaToSurfaceImmediately(p, 'left-wall', ground);
          const ceilingJumpTransition =
            !attachedToWall && tryStartSophiaCeilingJumpWallTransition(p, 'left-wall', ground);
          if (attachedToWall || ceilingJumpTransition) {
            p.sophiaJumpTargetX = undefined;
            sophiaAttachedDuringXCollision = true;
          } else {
            p.vx = 0;
          }
          if (p.type === 'ryu' && !p.onGround && input.left) {
            p.wallClinging = true;
            p.wallSide = -1;
            p.jumpSlashActive = false;
            p.ryuWallJumpNoBrick = false;
            p.vy = Math.min(p.vy, 60);
          }
          break;
        }
      }
    }

    // Sophia.groundOnSide() also receives side hits against Platform objects.
    if (
      !sophiaAttachedDuringXCollision &&
      p.type === 'sophia' &&
      (getSophiaGeometry(p).orientation === 'left-wall' ||
        getSophiaGeometry(p).orientation === 'right-wall') &&
      getSophiaGeometry(p).support === 'none' &&
      !p.onGround &&
      !p.sophiaHoverEngaged &&
      (!p.inWater || p.jumpRise) &&
      !p.sophiaWallTransitionActive &&
      p.vx !== 0
    ) {
      const geometry = getSophiaGeometry(p);
      const previousHitbox = getSophiaWorldHitbox(p, prevX, p.y);
      for (const platform of state.platforms) {
        const platformLeft = platform.x;
        const platformRight = platform.x + platform.width;
        const crossedSide =
          p.vx > 0
            ? previousHitbox.right <= platformLeft + 0.01 && xBounds.right >= platformLeft
            : previousHitbox.left >= platformRight - 0.01 && xBounds.left <= platformRight;
        const verticalOverlap =
          xBounds.bottom > platform.y && xBounds.top < platform.y + platform.height;
        if (!crossedSide || !verticalOverlap) continue;

        const centerY =
          (Math.max(xBounds.top, platform.y) +
            Math.min(xBounds.bottom, platform.y + platform.height)) /
          2;
        const adjacentX =
          p.vx > 0
            ? Math.floor((platformLeft - TILE_SIZE) / TILE_SIZE) * TILE_SIZE
            : Math.floor(platformRight / TILE_SIZE) * TILE_SIZE;
        const adjacentY = Math.floor(centerY / TILE_SIZE) * TILE_SIZE;
        if (getSophiaVisibleGridGround(state, { x: adjacentX, y: adjacentY })) continue;

        const target = p.vx > 0 ? 'right-wall' : 'left-wall';
        if (!canSophiaTransitionToSurface(p, target)) continue;
        const ground = {
          left: platformLeft,
          top: platform.y,
          right: platformRight,
          bottom: platform.y + platform.height,
        };
        if (
          !attachSophiaToSurfaceImmediately(p, target, ground, {
            id: platform.id,
            x: platform.x,
            y: platform.y,
          })
        ) {
          continue;
        }

        if (
          platform.platformType === 'StepFall' ||
          platform.platformType === 'StepConstantRight' ||
          platform.platformType === 'Cloud'
        ) {
          platform.triggered = true;
        } else if (platform.platformType === 'Pully') {
          platform.charOnPlatform = true;
          platform.charOnPlat = true;
        }
        p.sophiaJumpTargetX = undefined;
        evaluateSophiaSurfaceMovement(state, p, input, true, true, geometry.orientation);
        applySophiaImmediateAttachLanding(p);
        sophiaAttachedDuringXCollision = true;
        break;
      }
    }

    // Clamp to global stage bounds + SCREEN_UNWALKABLE_BUFFER (6px) / classicScreenScroll
    const worldBounds = getCollisionBounds();
    const minLeftBound = Math.max(
      SCREEN_UNWALKABLE_BUFFER,
      state.activeCheats?.classicScreenScroll ? state.minCameraX : 0
    );
    if (worldBounds.left <= minLeftBound) {
      p.x += minLeftBound - worldBounds.left;
      if (p.vx < 0) p.vx = 0;
    }
    if (worldBounds.right >= state.worldWidth - SCREEN_UNWALKABLE_BUFFER) {
      p.x -= worldBounds.right - (state.worldWidth - SCREEN_UNWALKABLE_BUFFER);
      if (p.vx > 0) p.vx = 0;
    }

    if (sophiaAttachedDuringXCollision) return;

    if (
      p.type === 'sophia' &&
      p.jumpRise &&
      p.sophiaJumpTargetX !== undefined &&
      (getSophiaGeometry(p).orientation === 'left-wall' ||
        getSophiaGeometry(p).orientation === 'right-wall')
    ) {
      const reached =
        p.sophiaJumpTargetX > prevX ? p.x >= p.sophiaJumpTargetX : p.x <= p.sophiaJumpTargetX;
      if (reached) {
        p.x = p.sophiaJumpTargetX;
        detachSophiaFromSurface(p, { onGround: false, preserveJump: true });
        p.jumpRise = false;
        p.sophiaJumpTargetX = undefined;
      }
    }

    // Move & Collide Y
    const prevY = p.y;
    p.y += p.vy * dt;
    if (p.type === 'sophia' && p.jumpRise && p.jumpTargetY !== undefined) {
      const orientation = getSophiaGeometry(p).orientation;
      const reached = orientation === 'ceiling' ? p.y >= p.jumpTargetY : p.y <= p.jumpTargetY;
      if (reached) {
        p.y = p.jumpTargetY;
        if (orientation === 'ceiling') {
          detachSophiaFromSurface(p, { onGround: false, preserveJump: true });
        }
        p.jumpRise = false;
        p.jumpTargetY = undefined;
      }
    } else if (p.jumpRise && p.jumpTargetY !== undefined) {
      const reachedFullApex = p.y <= p.jumpTargetY;
      const reachedCutApex = Boolean(
        p.jumpReleased && p.jumpMinY !== undefined && p.y <= p.jumpMinY
      );
      if (reachedFullApex || reachedCutApex) {
        p.y = reachedCutApex ? p.jumpMinY! : p.jumpTargetY;
        p.jumpRise = false;
      }
    }

    if (
      p.type === 'sophia' &&
      !p.inWater &&
      !p.sophiaHovering &&
      !p.jumpRise &&
      !p.climbingVine &&
      getSophiaGeometry(p).orientation === 'floor' &&
      p.vy < 0
    ) {
      p.vy *= Math.pow(p.sophiaJumpReleased ? 1e-11 : 0.5, dt);
    }

    if (
      p.type !== 'sophia' &&
      meta.hasVariableJump &&
      p.jumpReleased &&
      !p.jumpRise &&
      p.vy < 0 &&
      meta.jumpCutFriction !== undefined
    ) {
      p.vy *= Math.pow(meta.jumpCutFriction, dt);
    }

    p.onGround = false;
    if (!sophiaAttachedPlatform) p.onPlatform = false;
    if (!sophiaAttachedPlatform) {
      for (const platform of state.platforms) {
        if (platform.platformType === 'Pully') {
          platform.charOnPlatform = false;
          platform.charOnPlat = false;
        }
      }
    }

    const yBounds = getCollisionBounds();
    const leftCol = Math.floor((yBounds.left + 2) / TILE_SIZE);
    const rightCol = Math.floor((yBounds.right - 2) / TILE_SIZE);

    if (sophiaWallAttached && getSophiaGeometry(p).vertical) {
      if (p.vy >= 0) {
        const platform = state.platforms.find(
          (plat) =>
            !(p.onPlatform && p.standingPlatformId === plat.id) &&
            p.x + halfW > plat.x &&
            p.x - halfW < plat.x + plat.width &&
            prevY + (yBounds.bottom - p.y) <= plat.y + 12 &&
            p.y + (yBounds.bottom - p.y) >= plat.y - Math.max(4, Math.abs(plat.vy) * dt + 4)
        );
        if (platform) {
          p.y = platform.y - (SOPHIA_MAIN_HITBOX_LOCAL.right - SOPHIA_MAIN_HITBOX_LOCAL.left) / 2;
          p.vy = 0;
          p.onPlatform = true;
          p.standingPlatformId = platform.id;
          p.standingPlatformX = platform.x;
          p.standingPlatformY = platform.y;
          if (
            platform.platformType === 'StepFall' ||
            platform.platformType === 'StepConstantRight' ||
            platform.platformType === 'Cloud'
          ) {
            platform.triggered = true;
          } else if (platform.platformType === 'Pully') {
            platform.charOnPlatform = true;
            platform.charOnPlat = true;
          }
        }
        const contactRow = Math.floor((yBounds.bottom - 0.01) / TILE_SIZE);
        for (let c = leftCol; c <= rightCol; c++) {
          if (isSolidAt(state, c, contactRow)) {
            const decision = evaluateSophiaGroundContact({
              kind: 'below',
              orientation: sophiaGeometry!.orientation as 'left-wall' | 'right-wall',
              groundVisible: true,
              groundTop: contactRow * TILE_SIZE,
            });
            p.y = decision.snapY ?? p.y - yBounds.bottom + contactRow * TILE_SIZE;
            p.vy = 0;
            if (p.onPlatform) {
              p.onPlatform = false;
              p.standingPlatformId = undefined;
              p.standingPlatformX = undefined;
              p.standingPlatformY = undefined;
              sophiaPlatformReleasedByGround = true;
            }
            break;
          }
        }
      } else {
        const contactRow = Math.floor(yBounds.top / TILE_SIZE);
        for (let c = leftCol; c <= rightCol; c++) {
          if (isSolidAt(state, c, contactRow)) {
            const decision = evaluateSophiaGroundContact({
              kind: 'above',
              orientation: sophiaGeometry!.orientation as 'left-wall' | 'right-wall',
              groundVisible: true,
              groundBottom: (contactRow + 1) * TILE_SIZE,
              mainHitboxHeight: yBounds.bottom - yBounds.top,
            });
            p.y = decision.snapY ?? p.y + (contactRow + 1) * TILE_SIZE - yBounds.top;
            p.vy = 0;
            break;
          }
        }
      }
      p.onGround = false;
      if (!sophiaAttachedPlatform && !p.onPlatform) {
        p.standingPlatformId = undefined;
        p.standingPlatformX = undefined;
        p.standingPlatformY = undefined;
      }
    } else if (sophiaCeilingAttached && getSophiaGeometry(p).orientation === 'ceiling') {
      if (!p.jumpRise) p.vy = 0;
      p.onGround = false;
      if (!sophiaAttachedPlatform) p.onPlatform = false;
    } else if (p.vy >= 0) {
      const ceilingJump =
        p.type === 'sophia' &&
        p.jumpRise &&
        p.jumpTargetY !== undefined &&
        getSophiaGeometry(p).orientation === 'ceiling';
      const footRow = ceilingJump
        ? Math.floor((yBounds.bottom + 0.01) / TILE_SIZE)
        : Math.floor(p.y / TILE_SIZE);

      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidAt(state, c, footRow)) {
          if (ceilingJump) p.y += footRow * TILE_SIZE - yBounds.bottom;
          else p.y = footRow * TILE_SIZE;
          p.vy = 0;
          p.onGround = true;
          p.wallClinging = false;
          p.jumpSlashActive = false;
          p.ryuWallJumpNoBrick = false;
          p.linkThrust = undefined;
          p.linkThrustTimer = 0;
          break;
        }
      }

      // MarioBase.as:524 / MegaManBase.as:1028: only fast-running Mario/Luigi (>220) or sliding MegaMan/Bass cross 1-tile floor gaps
      const canCrossSmallGaps =
        ((p.type === 'mario' || p.type === 'luigi') && Math.abs(p.vx) > 220) ||
        ((p.type === 'megaman' || p.type === 'bass') && p.slideTimer > 0 && Math.abs(p.vx) >= 150);
      if (
        !p.onGround &&
        !ceilingJump &&
        canCrossSmallGaps &&
        !p.inWater &&
        prevY <= footRow * TILE_SIZE + 4
      ) {
        const curCol = Math.floor(p.x / TILE_SIZE);
        if (isSolidAt(state, curCol - 1, footRow) && isSolidAt(state, curCol + 1, footRow)) {
          p.y = footRow * TILE_SIZE;
          p.vy = 0;
          p.onGround = true;
          p.wallClinging = false;
        }
      }

      // Check moving platforms (one-way top landing & carry)
      if (!p.onGround) {
        for (const plat of state.platforms) {
          const vertSlack = Math.max(4, Math.abs(plat.vy) * dt + 4);
          if (
            p.x + halfW > plat.x &&
            p.x - halfW < plat.x + plat.width &&
            prevY <= plat.y + 12 &&
            p.y >= plat.y - vertSlack
          ) {
            p.y = plat.y;
            p.vy = 0;
            p.onGround = true;
            p.onPlatform = true;
            p.wallClinging = false;
            p.standingPlatformId = plat.id;
            p.standingPlatformX = plat.x;
            p.standingPlatformY = plat.y;
            if (
              plat.platformType === 'StepFall' ||
              plat.platformType === 'StepConstantRight' ||
              plat.platformType === 'Cloud'
            ) {
              plat.triggered = true;
            } else if (plat.platformType === 'Pully') {
              plat.charOnPlatform = true;
              plat.charOnPlat = true;
            }
            break;
          }
        }
      }
      if (!p.onPlatform) {
        p.standingPlatformId = undefined;
        p.standingPlatformX = undefined;
        p.standingPlatformY = undefined;
      }
      if (
        ceilingJump &&
        p.onGround &&
        !p.onPlatform &&
        getSophiaGeometry(p).orientation === 'ceiling'
      ) {
        finishSophiaCeilingJumpOnLanding(p);
      }
    } else if (p.vy < 0) {
      p.standingPlatformId = undefined;
      p.standingPlatformX = undefined;
      p.standingPlatformY = undefined;
      const headRow = Math.floor((p.y - p.height) / TILE_SIZE);
      const candidates: number[] = [];
      const canHitBlocksFromHead = canInteractWithBlocksOnHeadHit(p);
      for (let c = leftCol; c <= rightCol; c++) {
        const tile = state.tiles[headRow]?.[c];
        if (!tile || tile.broken) continue;
        const isBlock = tile.kind === 'brick' || tile.kind === 'qblock';
        if (isBlock && !canHitBlocksFromHead) continue;
        if (isSolidAt(state, c, headRow) || tile.hidden) {
          candidates.push(c);
        }
      }

      // AS3 corner rounding nudge (up to CORNER_ROUNDING_AMOUNT = 9px)
      if (candidates.length === 1 && p.type !== 'sophia') {
        const blkCol = candidates[0];
        const blkLeft = blkCol * TILE_SIZE;
        const blkRight = blkLeft + TILE_SIZE;
        const pLeft = p.x - halfW;
        const pRight = p.x + halfW;
        const rightCornerOverlap = pRight - blkLeft;
        const leftCornerOverlap = blkRight - pLeft;
        const leftNeighbor = state.tiles[headRow]?.[blkCol - 1];
        const rightNeighbor = state.tiles[headRow]?.[blkCol + 1];

        if (
          rightCornerOverlap > 0 &&
          rightCornerOverlap <= CORNER_ROUNDING_AMOUNT &&
          !isSolidAt(state, blkCol - 1, headRow) &&
          !leftNeighbor?.hidden
        ) {
          p.x = blkLeft - halfW - 0.5;
          candidates.length = 0;
        } else if (
          leftCornerOverlap > 0 &&
          leftCornerOverlap <= CORNER_ROUNDING_AMOUNT &&
          !isSolidAt(state, blkCol + 1, headRow) &&
          !rightNeighbor?.hidden
        ) {
          p.x = blkRight + halfW + 0.5;
          candidates.length = 0;
        }
      }

      if (p.type === 'sophia' && sophiaGeometry?.orientation === 'floor' && !p.onPlatform) {
        const hitbox = getSophiaWorldHitbox(p);
        for (const platform of state.platforms) {
          const platformBottom = platform.y + platform.height;
          const previousHead = prevY - p.height;
          const currentHead = p.y - p.height;
          const horizontalOverlap =
            hitbox.right > platform.x && hitbox.left < platform.x + platform.width;
          if (!horizontalOverlap || previousHead < platformBottom || currentHead > platformBottom) {
            continue;
          }

          const decision = evaluateSophiaGroundContact({
            kind: 'above',
            orientation: 'floor',
            groundVisible: true,
            onGround: false,
            underWater: p.inWater,
            jumpRise: p.jumpRise,
            velocityY: p.vy,
            downInput: directionalInput.down,
            engagedHover: p.sophiaHoverEngaged === true,
            canAttachToCeiling: canSophiaTransitionToSurface(p, 'ceiling'),
            jumped: p.jumpRise,
            groundBottom: platformBottom,
            groundIsPlatform: true,
          });
          if (
            decision.action === 'attach-ceiling' &&
            attachSophiaToSurfaceImmediately(
              p,
              'ceiling',
              {
                left: platform.x,
                top: platform.y,
                right: platform.x + platform.width,
                bottom: platformBottom,
              },
              { id: platform.id, x: platform.x, y: platform.y }
            )
          ) {
            candidates.length = 0;
            break;
          }

          p.y = decision.snapY ?? platformBottom + p.height;
          p.vy = 0;
          if (decision.setJumpRiseFalse) p.jumpRise = false;
          candidates.length = 0;
          break;
        }
      }

      if (candidates.length > 0 && p.type === 'sophia' && sophiaGeometry?.orientation === 'floor') {
        const nearestCol = candidates.reduce((best, candidate) =>
          Math.abs(candidate * TILE_SIZE + TILE_SIZE / 2 - p.x) <
          Math.abs(best * TILE_SIZE + TILE_SIZE / 2 - p.x)
            ? candidate
            : best
        );
        const point = { x: nearestCol * TILE_SIZE, y: headRow * TILE_SIZE };
        const ground = getSophiaVisibleGridGround(state, point);
        if (ground) {
          const decision = evaluateSophiaGroundContact({
            kind: 'above',
            orientation: 'floor',
            groundVisible: true,
            onGround: false,
            underWater: p.inWater,
            jumpRise: p.jumpRise,
            velocityY: p.vy,
            downInput: directionalInput.down,
            engagedHover: p.sophiaHoverEngaged === true,
            canAttachToCeiling: canSophiaTransitionToSurface(p, 'ceiling'),
            jumped: p.jumpRise,
            groundBottom: point.y + TILE_SIZE,
          });
          if (decision.action === 'attach-ceiling') {
            const groundRect = {
              left: point.x,
              top: point.y,
              right: point.x + TILE_SIZE,
              bottom: point.y + TILE_SIZE,
            };
            if (attachSophiaToSurfaceImmediately(p, 'ceiling', groundRect)) {
              candidates.length = 0;
            }
          }
        }
      }

      if (candidates.length > 0) {
        p.y = (headRow + 1) * TILE_SIZE + p.height + 0.01;
        if (p.type === 'sophia' && movementAxis === 'y') {
          p.vy = 0;
        } else {
          p.vy = 100;
          p.jumpRise = false;
          p.jumpTargetY = undefined;
          p.jumpMinY = undefined;
          p.jumpReleased = false;
          const brickState = getHeroBrickState(state, p);
          if (brickState !== 'none') {
            const canBreak = canBreakBricksOnHeadHit(
              p,
              Boolean(state.activeCheats?.alwaysBreakBricks)
            );
            if (p.type === 'sophia') {
              for (const c of candidates) {
                hitBlockFromBelow(state, c, headRow, canBreak);
              }
            } else {
              let bestCol = candidates[0];
              let bestDist = Math.abs(bestCol * TILE_SIZE + TILE_SIZE / 2 - p.x);
              for (let i = 1; i < candidates.length; i++) {
                const c = candidates[i];
                const dist = Math.abs(c * TILE_SIZE + TILE_SIZE / 2 - p.x);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestCol = c;
                }
              }
              hitBlockFromBelow(state, bestCol, headRow, canBreak);
            }
          }
        }
      }
    }

    if (
      p.type === 'sophia' &&
      sophiaGeometry?.vertical &&
      sophiaGeometry.support !== 'none' &&
      p.onGround &&
      !p.onPlatform
    ) {
      p.onGround = false;
    }

    // Water top ceiling clamp (can't jump out of underwater ceiling unless using Wing air-swim!)
    if (
      p.inWater &&
      p.wingTimer <= 0 &&
      !state.activeCheats?.waterMode &&
      p.y - p.height < TILE_SIZE * 1.5
    ) {
      p.y = TILE_SIZE * 1.5 + p.height;
      if (p.vy < 0) p.vy = 0;
    }

    // Check Springs (SpringRed & SpringGreen delayed compress launch)
    for (const spr of state.springs) {
      if (spr.compressTimer > 0) {
        spr.compressTimer = Math.max(0, spr.compressTimer - dt);
        if (spr.compressTimer === 0 && spr.pendingLaunch) {
          spr.pendingLaunch = false;
          const useBoost = spr.pendingJumpBoost || input.jump;
          spr.pendingJumpBoost = false;
          if (spr.kind === 'green') {
            p.vy = -(useBoost
              ? getGreenSpringBoostPower(p.type)
              : getDefaultSpringPower(p.type));
            if (p.type === 'simon') p.launchedFromGreenSpring = true;
          } else {
            p.vy = -(useBoost
              ? getRedSpringBoostPower(p.type)
              : getDefaultSpringPower(p.type));
          }
          p.classicSimonLockedVx = null;
          p.onGround = false;
          p.onPlatform = false;
          soundManager.playSound('spring');
        }
      }

      if (
        !spr.pendingLaunch &&
        (() => {
          const bounds = getHeroCollisionBounds(p);
          return aabbOverlap(
            bounds.left,
            bounds.top,
            bounds.right - bounds.left,
            bounds.bottom - bounds.top,
            spr.x - spr.width / 2,
            spr.y - spr.height,
            spr.width,
            spr.height
          );
        })() &&
        p.vy >= 0 &&
        (p.type !== 'sophia' || getSophiaGeometry(p).orientation === 'floor')
      ) {
        p.y = spr.y - spr.height + 6;
        p.vy = 0;
        p.onGround = true;
        spr.compressTimer = 0.08;
        spr.pendingLaunch = true;
        spr.pendingJumpBoost = input.jump;
      }
    }

    if (wasGrounded && !p.onGround && !p.onPlatform && p.vy >= 0) {
      p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
      p.coyoteTimer = 0;
    }

    if (!wasGrounded && (p.onGround || p.onPlatform)) {
      if (p.type === 'sophia') {
        deactivateSophiaHover(p);
        soundManager.playSound('sophiaLand');
        p.sophiaJumpReleased = true;
        p.jumpRise = false;
        p.jumpTargetY = undefined;
        p.sophiaJumpTargetX = undefined;
        p.sophiaLandingBounceTimer = 0.06;
        p.sophiaBaseBounceTimer = 0;
        p.sophiaBaseBounceOffsetY = 0;
        p.sophiaBaseBounceActive = false;
      } else if (p.type === 'megaman' || p.type === 'bass') {
        soundManager.playSound('megaManLand');
      } else if (p.type === 'samus') {
        soundManager.playSound('samusLand');
      } else if (p.type === 'bill') {
        soundManager.playSound('billLand');
      }
    }

    // SophiaWheel & Walk animation
    if (p.type === 'sophia') {
      const geometry = getSophiaGeometry(p);
      const wheelSpeed = geometry.vertical ? Math.abs(p.vy) : Math.abs(p.vx);
      const classicMode = state.settingsSnapshot?.powerupMode === 'classic';
      const waterReset = p.inWater && (classicMode || !p.jumpRise);
      const onSophiaSurface = p.onGround || p.onPlatform || geometry.support !== 'none';
      const movingOnSurface = onSophiaSurface && wheelSpeed > 0;
      const airborneWheelInput = directionalInput.left !== directionalInput.right;
      const shouldAnimateWheels = shouldAnimateSophiaWheels(
        onSophiaSurface,
        wheelSpeed,
        airborneWheelInput,
        p.sophiaHoverEngaged === true
      );
      const canBounceBase = !p.sophiaHovering && (p.sophiaLandingBounceTimer ?? 0) <= 0;
      if (movingOnSurface && canBounceBase) p.sophiaBaseBounceActive = true;
      const aimProgress = p.sophiaAimUpProgress ?? (p.aimY < 0 ? 1 : 0);
      const baseOffset = p.sophiaBaseBounceOffsetY ?? 0;
      const atBouncePose =
        baseOffset === 2 && (aimProgress === 0 || (aimProgress === 1 && directionalInput.up));

      if (!onSophiaSurface || (!movingOnSurface && p.sophiaBaseBounceActive && atBouncePose)) {
        p.sophiaBaseBounceActive = false;
        p.sophiaBaseBounceTimer = 0;
        p.sophiaBaseBounceOffsetY = 0;
      } else if (p.sophiaBaseBounceActive && canBounceBase) {
        const baseDelay = wheelSpeed < 40 ? 0.15 : wheelSpeed < 120 ? 0.125 : 0.1;
        const baseElapsed = (p.sophiaBaseBounceTimer ?? 0) + dt;
        let nextOffset = baseOffset;
        let baseSteps = Math.floor(baseElapsed / baseDelay);
        if (shouldAdvanceSophiaBaseBounce(aimProgress)) {
          while (baseSteps-- > 0) nextOffset = nextOffset === 0 ? 2 : 0;
        }
        p.sophiaBaseBounceOffsetY = nextOffset as 0 | 2;
        p.sophiaBaseBounceTimer = baseElapsed % baseDelay;
      } else if (!p.sophiaBaseBounceActive) {
        p.sophiaBaseBounceTimer = 0;
        p.sophiaBaseBounceOffsetY = 0;
      }

      if (p.sophiaHovering) {
        p.sophiaWheelTimer = 0;
      } else if (shouldAnimateWheels) {
        const delay = onSophiaSurface
          ? getSophiaWheelFrameDelay(wheelSpeed)
          : p.inWater
            ? getSophiaWheelFrameDelay(wheelSpeed, waterReset)
            : 0.045;
        const elapsed = (p.sophiaWheelTimer ?? 0) + dt;
        const steps = Math.floor(elapsed / delay);
        if (steps > 0) {
          const frameCount = waterReset && !onSophiaSurface ? 2 : 4;
          p.walkFrame = (p.walkFrame + steps) % frameCount;
        }
        p.sophiaWheelTimer = elapsed - steps * delay;
      } else {
        p.sophiaWheelTimer = 0;
      }
    } else if (p.onGround && Math.abs(p.vx) > 15) {
      const delaySec = getCharacterWalkDelayMs(p.type, p.skinNum, Math.abs(p.vx), p.onGround, p.inWater) / 1000;
      p.animTimer += dt / delaySec;
      p.walkFrame = Math.floor(p.animTimer) % 12;
      if (p.type === 'samus' && !p.morphBall && p.skinNum !== 6 && p.skinNum !== 11 && !p.pipeState && !p.goalState && !p.dead) {
        p.samusStepTimer = (p.samusStepTimer ?? 0.15) - dt;
        if (p.samusStepTimer <= 0) {
          soundManager.playSound('samusStep');
          p.samusStepTimer += 0.15;
        }
      } else if (p.type === 'samus') {
        p.samusStepTimer = 0.15;
      }
    } else {
      p.walkFrame = 0;
      if (p.type === 'samus') {
        p.samusStepTimer = 0.15;
      }
    }
  }

  // Check Lava Hazard
  const feetCol = Math.floor(p.x / TILE_SIZE);
  const feetRow = Math.floor((p.y - 4) / TILE_SIZE);
  if (state.tiles[feetRow]?.[feetCol]?.kind === 'lava' && !state.activeCheats?.invincible) {
    damagePlayer(state, p.x, true);
    return;
  }

  // Check Bottom Pit / PitTransfer / Cheats.bouncyPits
  if (p.y - p.height > state.worldHeight + 24) {
    const pit = state.teleporters.find((tp) => tp.kind === 'pitStart');
    const pitEnd = pit
      ? state.teleporters.find((tp) => tp.kind === 'pitEnd' && tp.number === pit.number)
      : undefined;
    if (pitEnd) {
      p.x = pitEnd.x ?? (pitEnd.col * TILE_SIZE + TILE_SIZE / 2);
      p.y = pitEnd.y ?? (pitEnd.row + 1) * TILE_SIZE;
      p.vy = 0;
      soundManager.playSound('pipe');
    } else if (state.pitTransferDest) {
      callbacks.onChangeArea(state.pitTransferDest, -1);
      return;
    } else if (state.activeCheats?.bouncyPits && !p.climbingVine) {
      p.y = state.worldHeight;
      p.vy = -(meta.bouncyPitPower ?? 1000);
      p.jumpReleased = true;
      p.jumpRise = false;
      if (p.type === 'sophia') detachSophiaFromSurface(p, { onGround: false });
      soundManager.playSound('spring');
    } else {
      damagePlayer(state, p.x, true, true);
      return;
    }
  }

  // Check Pipe Warps
  const pipeBounds = getHeroCollisionBounds(p);
  const heroBoundsW = Math.max(16, pipeBounds.right - pipeBounds.left);
  const heroBoundsH = Math.max(20, pipeBounds.bottom - pipeBounds.top);
  const sophiaCanEnterPipe =
    p.type !== 'sophia' ||
    (getSophiaGeometry(p).orientation === 'floor' && !p.sophiaWallTransitionActive);
  for (const warp of state.pipeWarps) {
    if (warp.isExitOnly) continue;
    const targetX = warp.x ?? warp.col * TILE_SIZE + TILE_SIZE;
    const targetTopY = warp.y !== undefined ? warp.y - TILE_SIZE : warp.row * TILE_SIZE;
    const wx = warp.x !== undefined ? warp.x - TILE_SIZE / 2 : warp.col * TILE_SIZE;
    const wyBot = warp.y ?? (warp.row + 1) * TILE_SIZE;
    if (warp.dir === 'down' && input.down && p.onGround && sophiaCanEnterPipe) {
      if (Math.abs(p.x - targetX) < 22 && Math.abs(pipeBounds.bottom - targetTopY) < 10) {
        p.x = targetX;
        p.vx = 0;
        p.vy = 0;
        p.crouching = false;
        if (p.type === 'sophia') {
          p.sophiaHoverExitTimer = 0;
          p.sophiaHoverTransitionTimer = 0;
          p.sophiaWheelTimer = 0;
          p.walkFrame = 0;
        }
        p.pipeState = {
          phase: 'enter',
          dir: 'down',
          timer: Math.max(0.45, heroBoundsH / 50),
          dest: warp.dest,
          number: warp.number,
        };
        soundManager.playSound('pipe');
        return;
      }
    } else if (warp.dir === 'right' && input.right && p.onGround && sophiaCanEnterPipe) {
      if (Math.abs(pipeBounds.right - wx) < 12 && Math.abs(pipeBounds.bottom - wyBot) < 18) {
        p.facing = 1;
        p.vx = 50;
        p.vy = 0;
        p.crouching = false;
        p.pipeState = {
          phase: 'enter',
          dir: 'right',
          timer: Math.max(0.45, heroBoundsW / 50),
          dest: warp.dest,
          number: warp.number,
        };
        soundManager.playSound('pipe');
        return;
      }
    }
  }

  // Check Teleporter Checkpoints & Same-Area Maze Teleporters (Teleporter.as / Character.teleport())
  const playerTeleBounds = getHeroCollisionBounds(p);
  for (const tp of state.teleporters) {
    if (tp.kind === 'checkpoint' && !tp.hit) {
      const tx = tp.col * TILE_SIZE;
      const ty = tp.row * TILE_SIZE;
      if (
        aabbOverlap(
          playerTeleBounds.left,
          playerTeleBounds.top,
          playerTeleBounds.right - playerTeleBounds.left,
          playerTeleBounds.bottom - playerTeleBounds.top,
          tx,
          ty,
          TILE_SIZE,
          TILE_SIZE
        )
      ) {
        tp.hit = true;
      }
    }
  }

  for (const tp of state.teleporters) {
    if (tp.kind === 'start' || tp.kind === 'startOne') {
      const tx = tp.col * TILE_SIZE;
      const ty = tp.row * TILE_SIZE;
      if (
        aabbOverlap(
          playerTeleBounds.left,
          playerTeleBounds.top,
          playerTeleBounds.right - playerTeleBounds.left,
          playerTeleBounds.bottom - playerTeleBounds.top,
          tx,
          ty,
          TILE_SIZE,
          TILE_SIZE
        )
      ) {
        const checkpoints = state.teleporters.filter(
          (c) => c.kind === 'checkpoint' && c.number === tp.number
        );
        const conditionMet =
          checkpoints.length === 0 ||
          (tp.kind === 'startOne'
            ? checkpoints.some((c) => c.hit)
            : checkpoints.every((c) => c.hit));
        if (conditionMet) {
          const dest = state.teleporters.find(
            (d) => d.kind === 'end' && d.number === tp.number
          );
          if (dest) {
            for (const c of checkpoints) c.hit = false;
            const offset = (dest.col - tp.col) * TILE_SIZE;
            p.x += offset;
            if (p.sophiaWallTransition) {
              p.sophiaWallTransition.x += offset;
            }
            const maxCam = Math.max(0, state.worldWidth - SCREEN_WIDTH);
            state.cameraX = Math.max(0, Math.min(maxCam, state.cameraX + offset));
            if (state.activeCheats?.classicScreenScroll) {
              state.minCameraX = state.cameraX;
            }
            state.cameraForceShiftToPlayer = true;
            soundManager.playSound('pipe');
            break;
          }
        }
      }
    }
  }

  // Check Halfway Checkpoint (honors lockedCheckpoint unless Cheats.extraCheckpoints)
  if (
    !callbacks.isGuest &&
    state.checkpoint &&
    !state.checkpoint.reached &&
    (!state.checkpoint.locked || state.activeCheats?.extraCheckpoints)
  ) {
    if (p.x >= state.checkpoint.col * TILE_SIZE) {
      state.checkpoint.reached = true;
      soundManager.playSound('checkpoint');
      spawnStarBurst(
        state,
        state.checkpoint.col * TILE_SIZE + 16,
        state.checkpoint.row * TILE_SIZE,
        '#4ADE80'
      );
      spawnScoreEffect(state, p.x, p.y - p.height - 14, 500, 'CHECKPOINT');
    }
  }

  // Check Flagpole Goal (FlagPole.as)
  if (!callbacks.isGuest && state.flagpole && !state.flagpole.triggered) {
    const playerBounds = getHeroCollisionBounds(p);
    const poleLeft = state.flagpole.x - 6;
    const poleRight = state.flagpole.x + 6;
    const touchesPole =
      playerBounds.right >= poleLeft &&
      playerBounds.left <= poleRight &&
      playerBounds.bottom >= state.flagpole.topY &&
      playerBounds.top <= state.flagpole.bottomY;
    if (touchesPole) {
      state.flagpole.triggered = true;
      state.timeAtGoalTouch = Math.max(0, Math.floor(state.timeLeft));
      const playerMidY = (playerBounds.top + playerBounds.bottom) / 2;
      const ratio = Math.max(
        0,
        Math.min(
          1,
          (state.flagpole.bottomY - playerMidY) /
            Math.max(1, state.flagpole.bottomY - state.flagpole.topY)
        )
      );
      const bonus = findGoalBonus(ratio);
      state.score += bonus;
      state.flagpole.bonus = bonus;
      state.flagpole.scoreY = state.flagpole.bottomY - TILE_SIZE * 1.25;
      soundManager.stopBgm();
      soundManager.playSound('flagpole');
      p.vx = 0;
      p.vy = 0;
      p.wallRotation = 0;
      if (p.type === 'sophia') {
        const wasHoverEngaged = p.sophiaHovering || p.sophiaHoverEngaged;
        deactivateSophiaHover(p);
        p.sophiaHoverExitTimer = 0;
        if (wasHoverEngaged) p.walkFrame = 0;
        p.sophiaWheelTimer = 0;
        p.sophiaAimUpProgress = 0;
        p.sophiaAimPoseTimer = 0;
        p.sophiaTurnTimer = 0;
        p.sophiaBaseBounceTimer = 0;
        p.sophiaBaseBounceOffsetY = 0;
        p.sophiaBaseBounceActive = false;
        p.sophiaLandingBounceTimer = 0;
        p.sophiaJumpStartTimer = 0;
      }
      p.goalState = { phase: 'sliding', timer: 0, flagY: state.flagpole.flagY };
      return;
    }
  }

  // Check Bowser Axe Goal (BowserAxe.as)
  if (!callbacks.isGuest && state.axe && !state.axe.triggered) {
    if (Math.abs(p.x - state.axe.x) < 26 && Math.abs(p.y - state.axe.y) < 38) {
      state.axe.triggered = true;
      soundManager.stopAllLoops();
      soundManager.stopBgm();
      state.scenery = state.scenery.filter(
        (sc) => sc.token.split('&&')[0] !== 'bridgeChain'
      );

      const hasLivingBowser = state.enemies.some(
        (en) => (en.kind === 'bowser' || en.kind === 'bowser_fake') && en.state !== 'dead'
      );
      const bridgeTiles: Array<{ row: number; col: number }> = [];
      for (let c = state.cols - 1; c >= 0; c--) {
        for (let r = 0; r < state.rows; r++) {
          if (state.tiles[r][c]?.kind === 'bridge') {
            bridgeTiles.push({ row: r, col: c });
          }
        }
      }
      if (hasLivingBowser && bridgeTiles.length > 0) {
        state.bridgeCollapse = { tiles: bridgeTiles, timer: 0.075 };
        for (const en of state.enemies) {
          if ((en.kind === 'bowser' || en.kind === 'bowser_fake') && en.state !== 'dead') {
            en.bowserFallingBridge = true;
            en.bowserPrepareTimer = 0;
            en.bowserAfterFireTimer = 0;
          }
        }
      } else {
        state.bridgeCollapse = undefined;
        state.bossBgmTrack = undefined;
        soundManager.setBgm('WIN_CASTLE', false, { charId: p.type, charSkin: p.skinNum });
      }
      p.vx = 0;
      p.vy = 0;
      p.wallRotation = 0;
      p.goalState = { phase: 'bridge_break', timer: 0, flagY: 0 };
      return;
    }
  }

  updateMovingPlatforms(state, p, dt);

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
    const targetX =
      state.castleDoor?.x ??
      (state.flagpole ? state.flagpole.x + TILE_SIZE * 5 : state.worldWidth - TILE_SIZE * 3);
    if (p.x >= targetX) {
      p.vx = 0;
      p.vy = 0;
      if (state.flagpole) {
        p.goalHidden = true;
      }
      const lastTimeDigit = Math.ceil(state.timeLeft) % 10;
      if (state.flagpole && !state.activeCheats?.infiniteTime) {
        p.goalState.phase = 'time_bonus';
        soundManager.setLoop('level-points', 'points', true);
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
  const attachedToOppositeWall = !detachedFromCeiling && resolveSophiaSideContact(state, p, input);
  if (!detachedFromCeiling && !attachedToOppositeWall && !sophiaPlatformReleasedByGround) {
    evaluateSophiaSurfaceMovement(state, p, input);
  }
}
