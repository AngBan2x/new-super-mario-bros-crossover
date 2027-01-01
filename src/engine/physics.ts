/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CHAR_META, SCREEN_HEIGHT, SCREEN_WIDTH, TILE_SIZE, hasMegaManDashJump, hasMegaManDoubleJump, resolveSourceSkinNum } from '../data/catalog';
import { GameState, HeroEntity, PickupEntity, SpringEntity, TileData } from '../types';
import { applyAttackStrengthToSourceDamage } from './combatdamage';
import { soundManager } from '../utils/audio';
import { assets } from './assets';
import {
  spawnBrickDebris,
  spawnBowserBridgeBreak,
  spawnCoinPop,
  spawnExplosion,
  spawnFirework,
  spawnScoreEffect,
  spawnSophiaExplosion,
  spawnStarBurst,
} from './effects';
import { InputSnapshot, isJustPressed } from './input';
import { cancelSophiaWallTransition, detachSophiaFromCeiling, detachSophiaFromSurface, setSophiaGeometry, attachSophiaToSurfaceImmediately, canSophiaTransitionToSurface, canSophiaTransitionToCeilingWithinViewport, evaluateSophiaGroundContact, evaluateSophiaHorizontalSurfaceClimb, evaluateSophiaVerticalWallClimb, getSophiaGeometry, getSophiaWheelFrameDelay, shouldAdvanceSophiaBaseBounce, shouldAnimateSophiaWheels, getSophiaWorldHitbox, getSophiaWallJumpMotion, getSophiaWallPlatformTransition, mapSophiaDirectionalInput, SOPHIA_MAIN_HITBOX_LOCAL, startSophiaWallTransition, updateSophiaCameraOffset, updateSophiaTangentialVelocity, updateSophiaWallTransitionOffset } from './sophia';
import { getEnemyDimensions, nextUid } from './levels';
import { spawnSophiaAmmoDrop } from './sophiaDrops';
import { shouldReleaseSuperArmRetainedArmFrame, tryPickUpSuperArmBrick } from './superArm';
import { getSurvivalCharacterUpgradeCatalog } from './survivalUpgradeCatalog';

export interface PhysicsCallbacks {
  onChangeArea: (destAreaId: string, pipeNum: number) => void;
  onLevelClear: () => void;
  onPlayerDeath: () => void;
}

/** Mirrors MegaManBase.setState() -> endSlide(): the attached Charge Kick
 * graphic and all of its transient gameplay state end with ST_SLIDE. */
function endMegaManSlide(player: HeroEntity): void {
  player.slideEndX = undefined;
  player.slideDirection = undefined;
  player.slideCeilingExtended = false;
  player.slideStopPending = false;
  player.slideTimer = 0;
  player.chargeKickActive = false;
  player.chargeKickSlideStarted = false;
  player.chargeKickElapsed = 0;
  player.chargeKickHitIds = [];
  player.chargeKickGroundHitIds = [];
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

export function updateSophiaWaterMovement(player: HeroEntity, input: Pick<InputSnapshot, 'up' | 'down'>, dt: number): void {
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

/** Advances FireBarChild rotation and resolves its 12px hitboxes against the hero. */
export function updateFireBars(state: GameState, dt: number): void {
  const player = state.player;
  const bounds = getHeroCollisionBounds(player);
  for (const fireBar of state.fireBars) {
    fireBar.angle += fireBar.speed * dt;
    if (player.type === 'samus' && player.upgrades.includes('variaSuit')) continue;
    for (let i = 0; i < fireBar.length; i++) {
      const x = fireBar.x + Math.cos(fireBar.angle) * i * 14;
      const y = fireBar.y + Math.sin(fireBar.angle) * i * 14;
      if (aabbOverlap(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top, x - 6, y - 6, 12, 12)) {
        damagePlayer(state, x);
        break;
      }
    }
  }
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
  const points = geometry.orientation === 'left-wall'
    ? [
        { x: centerX, y: top }, { x: centerX, y: bottom },
        { x: right, y: top }, { x: right, y: bottom },
      ]
    : [
        { x: centerX, y: top }, { x: centerX, y: bottom },
        { x: left, y: bottom }, { x: left, y: top },
      ];

  return points.every(point => {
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

/** Collision bounds shared by combat, hazards and the physics solver. */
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

export function getHeroCollisionBounds(player: HeroEntity): {
  left: number; top: number; right: number; bottom: number;
} {
  if (player.type === 'sophia') return getSophiaWorldHitbox(player);
  if ((player.type === 'megaman' || player.type === 'bass') && player.slideEndX !== undefined) {
    // SWF MegaMan/Bass frame hRects: dash = [-13.5,-48,27,48], slide = [-13.5,-30,27,30].
    const dashPose = hasMegaManDashJump(player.type, player.skinNum);
    const poseHeight = dashPose ? 48 : 30;
    return { left: player.x - 13.5, top: player.y - poseHeight, right: player.x + 13.5, bottom: player.y };
  }
  return {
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
      engagedHover: player.sophiaHoverEngaged === true,
      underWater: player.inWater,
      jumpRise: player.jumpRise,
      canAttachToWall: canSophiaTransitionToSurface(player, target),
    });
    if (decision.target && decision.action.startsWith('attach-')) {
      const ground = {
        left: point.x, top: point.y,
        right: point.x + TILE_SIZE, bottom: point.y + TILE_SIZE,
      };
      if (attachSophiaToSurfaceImmediately(player, decision.target, ground)) {
        // activateAttachToWall() immediately re-runs checkWallsForClimb(true, true)
        // after changing orientation, then calls Sophia.landOnGround().
        evaluateSophiaSurfaceMovement(state, player, input, true, true, geometry.orientation);
        applySophiaImmediateAttachLanding(player);
        return true;
      }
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
      engagedHover: player.sophiaHoverEngaged === true,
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
      )) {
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
    player.type !== 'sophia' || !player.jumpRise ||
    player.jumpTargetY === undefined ||
    getSophiaGeometry(player).orientation !== 'ceiling'
  ) return false;

  const labels = assets.getClip('Sophia')?.labels;
  const startFrame = labels?.wallTransStart;
  const endFrame = labels?.wallTransEnd;
  if (startFrame === undefined || endFrame === undefined) return false;

  const started = startSophiaWallTransition(
    player, target, ground, false, startFrame, endFrame
  );
  if (!started) return false;
  // The collision supersedes the fixed 82px ceiling-jump segment.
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
function evaluateSophiaSurfaceMovement(
  state: GameState,
  player: HeroEntity,
  input: InputSnapshot,
  checkZeroVelocity = false,
  disallowWallTransition = false,
  inputOrientation?: ReturnType<typeof getSophiaGeometry>['orientation']
): void {
  if (
    player.type !== 'sophia' || player.sophiaWallTransitionActive ||
    player.climbingVine || player.sophiaHovering || player.sophiaHoverEngaged || player.jumpRise || player.goalState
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
  // activateAttachToWall() calls checkWallsForClimb() before setSophiaDirBtns();
  // the geometry is already new, but the button flags still use the old mapping.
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
    const platform = player.onPlatform && player.standingPlatformId
      ? state.platforms.find(candidate => candidate.id === player.standingPlatformId)
      : undefined;
    if (platform) {
      transitionPlatform = { id: platform.id, x: platform.x, y: platform.y };
      const target = getSophiaWallPlatformTransition(localInput);
      const clip = assets.getClip('Sophia');
      const startFrame = clip?.labels?.wallTransStart;
      const endFrame = clip?.labels?.wallTransEnd;
      const platformGround = {
        left: platform.x, top: platform.y,
        right: platform.x + platform.width, bottom: platform.y + platform.height,
      };
      if (
        target && startFrame !== undefined && endFrame !== undefined &&
        (target !== 'ceiling' || canSophiaTransitionToCeilingWithinViewport(
          platformGround, state.cameraX, SCREEN_WIDTH, SCREEN_HEIGHT
        ))
      ) {
        if (startSophiaWallTransition(
          player,
          target,
          platformGround,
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
      checkZeroVelocity,
      input: localInput,
      getVisibleGround,
      disallowWallTransition,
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
      startFrame !== undefined && endFrame !== undefined &&
      (evaluation.transition !== 'ceiling' || canSophiaTransitionToCeilingWithinViewport(
        evaluation.transitionGround, state.cameraX, SCREEN_WIDTH, SCREEN_HEIGHT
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

/** Returns the bottom edge of the first nearby Ground object overlapping the source slide band. */
function getMegaManSlideOverheadGroundBottom(state: GameState, player: HeroEntity): number | undefined {
  const bounds = getHeroCollisionBounds(player);
  const top = bounds.top - 30;
  const bottom = bounds.bottom - 10;
  const left = bounds.left;
  const right = bounds.right;
  const centerX = (left + right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  const overlapsSlideBand = (ground: { left: number; top: number; right: number; bottom: number }) => {
    const horizontalOverlap = player.facing > 0
      ? left <= ground.right && right > ground.left
      : left < ground.right && right >= ground.left;
    return Math.hypot(centerX - (ground.left + ground.right) / 2, centerY - (ground.top + ground.bottom) / 2) <= 50 &&
      top <= ground.bottom && bottom > ground.top && horizontalOverlap;
  };

  const firstCol = Math.max(0, Math.floor((left - 50) / TILE_SIZE));
  const lastCol = Math.min(state.cols - 1, Math.floor((right + 50) / TILE_SIZE));
  const firstRow = Math.max(0, Math.floor((top - 50) / TILE_SIZE));
  const lastRow = Math.min(state.rows - 1, Math.floor((bottom + 50) / TILE_SIZE));
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      if (isSolidAt(state, col, row)) {
        const ground = {
          left: col * TILE_SIZE, top: row * TILE_SIZE,
          right: (col + 1) * TILE_SIZE, bottom: (row + 1) * TILE_SIZE,
        };
        if (overlapsSlideBand(ground)) return ground.bottom;
      }
    }
  }
  for (const platform of state.platforms) {
    const ground = {
      left: platform.x, top: platform.y, right: platform.x + platform.width,
      bottom: platform.y + platform.height,
    };
    if (overlapsSlideBand(ground)) return ground.bottom;
  }
  // SpringRed (and SpringGreen, which extends it) participates in the source
  // GROUND_STG_DCT scan with its live, non-tile collision rectangle.
  for (const spring of state.springs) {
    // SpringEntity uses center-X / bottom-Y coordinates, unlike Ground's
    // top-left coordinates. The port maps these to the SWF SpringRed hitbox:
    // left = this.x; bottom = this.y + TILE_SIZE; top = bottom - height.
    const ground = {
      left: spring.x - TILE_SIZE / 2,
      top: spring.y - spring.height,
      right: spring.x - TILE_SIZE / 2 + spring.width,
      bottom: spring.y,
    };
    if (overlapsSlideBand(ground)) return ground.bottom;
  }
  return undefined;
}

/** Mirrors MegaManBase.checkState()'s nearby overhead clearance test during a slide. */
export function hasMegaManSlideCeiling(state: GameState, player: HeroEntity): boolean {
  return getMegaManSlideOverheadGroundBottom(state, player) !== undefined;
}

function getMegaManSmallGapRedSpring(
  state: GameState,
  column: number,
  supportY: number
): SpringEntity | undefined {
  return state.springs.find(spring =>
    spring.kind === 'red' &&
    spring.x - TILE_SIZE / 2 === column &&
    spring.y - TILE_SIZE === supportY
  );
}

/**
 * Mirrors Level.checkCrossSmallGap(): while a Mega Man/Bass slide is active,
 * restore support only when both neighboring grid columns contain non-platform
 * Ground at the player's exact current floor height.
 */
export function getMegaManSmallGapSupportY(state: GameState, player: HeroEntity): number | undefined {
  if (
    (player.type !== 'megaman' && player.type !== 'bass') ||
    player.slideEndX === undefined
  ) return undefined;

  const currentColumn = Math.floor(player.x / TILE_SIZE) * TILE_SIZE;
  const leftColumn = currentColumn - TILE_SIZE;
  const rightColumn = currentColumn + TILE_SIZE;
  const mapWidth = state.cols * TILE_SIZE;
  if (leftColumn <= 0 || rightColumn >= mapWidth) return undefined;

  const supportY = Math.floor(player.y / TILE_SIZE) * TILE_SIZE;
  if (supportY !== player.y) return undefined;
  const row = supportY / TILE_SIZE;
  if (row < 0 || row >= state.rows) return undefined;

  const hasGroundInColumn = (column: number) =>
    isSolidAt(state, column / TILE_SIZE, row) ||
    getMegaManSmallGapRedSpring(state, column, supportY) !== undefined;
  if (!hasGroundInColumn(leftColumn) || !hasGroundInColumn(rightColumn)) return undefined;

  return supportY;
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

/** Spawn a pickup for the opt-in #debug-pickups QA overlay; never used by normal gameplay. */
export function spawnDebugPickup(state: GameState, kind: string): void {
  if (state.player.type !== 'sophia') return;
  const player = state.player;
  const moves = kind === 'mushroom' || kind === 'oneUp' || kind === 'poisonMushroom' || kind === 'star';
  const bounces = kind === 'star' || kind === 'clock' || kind === 'wing';
  // Debug pickups must overlap Sophia's oriented HRect. The standing
  // character height is not valid while the vehicle is attached to a wall.
  const hitbox = getHeroCollisionBounds(player);
  const hitboxCenterX = (hitbox.left + hitbox.right) / 2;
  const hitboxCenterY = (hitbox.top + hitbox.bottom) / 2;
  const pickupWidth = 26;
  const pickupHeight = 28;
  // Sophia's registration point sits on a different HRect edge for each wall
  // orientation. Keep the QA pickup centered inside the active oriented HRect.
  // Offsetting it by `facing` is invalid on rotated walls because facing is not
  // the wall normal.
  const pickupX = hitboxCenterX;
  const y = hitboxCenterY + pickupHeight / 2;
  state.pickups.push({
    id: nextUid('pk'),
    kind,
    boomerangGrabbable: kind !== 'vine',
    x: pickupX,
    y,
    vx: moves ? player.facing * 85 : 0,
    vy: bounces ? -240 : 0,
    width: pickupWidth,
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
    if (player.powerTier === 0) return 'mushroom';
    if (classicUpgrades) return 'fireFlower';
    if (player.type === 'sophia') {
      // Brick.addObj(IT_MUSHROOM_RED) calls Pickup.generateNextUpgrade(),
      // which delegates to StatManager.getRandomUpgrade() in modern mode.
      const available = player.sophiaAvailableUpgrades ?? (
        player.sophiaAvailableUpgrades = [...(getSurvivalCharacterUpgradeCatalog('sophia')?.tiers[0] ?? [])]
      );
      const viewed = player.sophiaViewedUpgrades ?? (player.sophiaViewedUpgrades = []);
      const candidates = available.filter((upgrade) => !viewed.includes(upgrade)).filter((upgrade) => {
        if (upgrade === 'UPG_hover') return !player.upgrades.includes('UPG_hover');
        if (upgrade === 'UPG_crusher') return !player.upgrades.includes('crusher');
        if (upgrade === 'UPG_wallClimb') {
          return !player.upgrades.includes('UPG_wallClimb') && !player.upgrades.includes('UPG_ceilingClimb');
        }
        if (upgrade === 'UPG_ceilingClimb') return !player.upgrades.includes('UPG_ceilingClimb');
        return false;
      });
      if (candidates.length > 0) {
        const selected = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
        // StatManager.prepareNextUpgrade() consumes the candidate on reveal,
        // before the player collects the pickup.
        const remaining = available.filter((upgrade) => upgrade !== selected);
        player.sophiaAvailableUpgrades = remaining;
        if (!viewed.includes(selected)) viewed.push(selected);
        if (remaining.length === 0) {
          const obtained = player.survivalObtainedUpgrades ?? [];
          const catalog = getSurvivalCharacterUpgradeCatalog('sophia');
          const tier = catalog?.tiers[0] ?? [];
          const nextTier = tier
            .map((upgrade) => obtained.includes(upgrade) ? catalog?.replaceableUpgrades[upgrade] : upgrade)
            .filter((upgrade): upgrade is string => Boolean(upgrade) && !obtained.includes(upgrade!));
          if (nextTier.length > 0) {
            player.sophiaViewedUpgrades = [];
            player.sophiaAvailableUpgrades = [...new Set(nextTier)];
          }
        }
        return selected;
      }
      return random() < 0.5 ? 'REG_homingMissileAmmo' : 'REG_missileAmmo';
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
  const classicSophiaUpgrades = Boolean(state.settingsSnapshot?.classicUpgrades || state.settingsSnapshot?.powerupMode === 'classic');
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
    state.vines.push({
      id: nextUid('vine'),
      x: cx,
      y: topY,
      topY: topY - 8,
      targetTopY: -TILE_SIZE * 2,
      active: true,
      autoClimb: false,
      yStart: topY - TILE_SIZE,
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
    // Pickup.as: REG_/UPG_ items are grabbable; NON_vine is explicitly not.
    boomerangGrabbable: !itemName.toLowerCase().startsWith('non_') && resolved !== 'vine' && !resolved.toLowerCase().includes('pipetransporter'),
    x: cx,
    y: topY,
    vx: movesHorizontally ? 85 : 0,
    vy: bounces ? -240 : 0,
    width: 26,
    height: 28,
    // Brick.startBounce() takes ~300ms to return; Pickup.exitBrickStart()
    // then rises one tile at 40px/s (800ms).
    emergeTimer: 1.1,
    emergeDelay: 0.3,
    emergeDuration: 0.8,
    emergeStartY: topY + TILE_SIZE,
    bounces,
    gravityScale: movesHorizontally || bounces ? 1 : 0,
    age: 0,
    collected: false,
  };
  state.pickups.push(pickup);
}

/** Apply the original Brick.startBounce() side effects to anything standing above a block. */
function hitEnemiesAboveBlock(state: GameState, col: number, row: number): void {
  const blockLeft = col * TILE_SIZE;
  const blockRight = blockLeft + TILE_SIZE;
  const blockTop = row * TILE_SIZE;
  const blockCenter = blockLeft + TILE_SIZE / 2;

  for (const enemy of state.enemies) {
    // Brick.BOUNCE_HIT_DCT contains only objects actually standing on this
    // ground piece. Being nearby or passing above it is not sufficient.
    const standingOnThisBlock =
      enemy.state !== 'dead' && enemy.state !== 'squished' &&
      enemy.vy === 0 && Math.abs(enemy.y - blockTop) < 0.01 &&
      enemy.x + enemy.width / 2 > blockLeft &&
      enemy.x - enemy.width / 2 < blockRight;
    if (!standingOnThisBlock) continue;

    const bounceEnemy =
      enemy.kind === 'fire_enemy' || enemy.kind === 'spiketop' ||
      enemy.kind === 'spiny' || enemy.kind === 'barrel' || enemy.kind === 'crab' ||
      enemy.kind === 'koopa_green' || enemy.kind === 'koopa_red' ||
      enemy.kind === 'parakoopa_green' || enemy.kind === 'parakoopa_green_horiz' ||
      enemy.kind === 'parakoopa_red';

    if (bounceEnemy) {
      // FireEnemy, SpikeTop, Spiney, Barrel, Crab and KoopaGreen override
      // Enemy.gBounceHit() with the same 350 / 1500 bounce physics.
      enemy.vy = -350;
      enemy.gravity = 1500;
      enemy.gravityAffected = true;
      enemy.facing = enemy.vx >= 0 ? 1 : -1;

      if (enemy.kind === 'koopa_green' || enemy.kind === 'koopa_red' ||
          enemy.kind === 'parakoopa_green' || enemy.kind === 'parakoopa_green_horiz' ||
          enemy.kind === 'parakoopa_red') {
        const dim = getEnemyDimensions(enemy.kind);
        enemy.vx = enemy.x < blockCenter ? -65 : 65;
        enemy.facing = enemy.vx >= 0 ? 1 : -1;
        enemy.state = 'shell';
        enemy.height = dim.shellHeight ?? 26;
        enemy.stateTimer = 4.95; // 3800 + 900 + 250ms original shell timers.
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

    // Enemy.gBounceHit(): score, TYPE_BELOW StarBurst and normal death.
    const scoreBelow = enemy.kind === 'bowser' || enemy.kind === 'bowser_fake' ? 5000
      : enemy.kind === 'hammer_bro' || enemy.kind === 'hammer_bro_chase' ? 1000
      : enemy.kind === 'bullet_bill' ? 200 : 100;
    // Enemy.die() calls RandomDropGenerator for all eligible deaths. Sophia's
    // exact drop table is ported; other character tables remain a separate gap.
    if (state.player.type === 'sophia') spawnSophiaAmmoDrop(state, enemy);
    enemy.vy = -200;
    enemy.vx = state.player.x > enemy.x ? -100 : 100;
    enemy.hp = 0;
    enemy.state = 'dead';
    enemy.stateTimer = 0.8;
    enemy.gravityAffected = true;
    soundManager.playSound('kick');
    spawnScoreEffect(state, enemy.x, enemy.y - enemy.height - 50, scoreBelow);
    spawnStarBurst(state, enemy.x, enemy.y - enemy.height / 2);
  }
}

/** Shared Brick.bounce() item-block transition for head hits and projectile hits. */
function bounceItemBlock(state: GameState, col: number, row: number, tile: TileData): boolean {
  if (!tile.item || (tile.coinsLeft ?? (tile.item === 'MultiCoin' ? 15 : 1)) <= 0) return false;

  tile.bumpOffset = 0;
  tile.bumpVel = -150;
  tile.usedBlockType = tile.kind === 'brick' ? 'brick' : 'qblock';
  const itemToSpawn = tile.item;
  tile.coinsLeft = (tile.coinsLeft ?? (itemToSpawn === 'MultiCoin' ? 15 : 1)) - 1;
  const multiCoinFinishedByTimeout = itemToSpawn === 'MultiCoin' && Boolean(tile.multiCoinLastHit);
  if (tile.coinsLeft <= 0 || multiCoinFinishedByTimeout) {
    tile.kind = 'hard';
    tile.used = true;
    tile.token = 'groundBlock';
    tile.variant = 'groundBlock';
    tile.item = undefined;
    tile.multiCoinTimer = undefined;
    tile.multiCoinLastHit = undefined;
  } else if (itemToSpawn === 'MultiCoin' && tile.multiCoinTimer === undefined) {
    // Brick.coinBrickTmrDur: the six-second window starts on the first hit.
    tile.multiCoinTimer = 6;
  }
  hitEnemiesAboveBlock(state, col, row);
  spawnPickupFromBlock(state, itemToSpawn, col, row);
  soundManager.playSound('bump');
  return true;
}

/** Apply the original Brick.confirmedHitProj() behavior for Sophia cannon shots. */
function maybeDropSophiaAmmoFromBrokenBrick(state: GameState, col: number, row: number): void {
  if (state.player.type !== 'sophia') return;
  // RandomDropGenerator multiplies the character's 25% drop rate by .25 for
  // an empty Brick: the resulting chance is 6.25%.
  spawnSophiaAmmoDrop(
    state,
    { x: col * TILE_SIZE + TILE_SIZE / 2, y: (row + 1) * TILE_SIZE, height: TILE_SIZE },
    undefined,
    undefined,
    0.0625
  );
}

export function hitBlockWithProjectile(state: GameState, col: number, row: number, damageAmount: number): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row]?.[col];
  if (!tile || tile.broken || tile.used || (tile.kind !== 'brick' && tile.kind !== 'qblock')) return false;

  // Original Brick.confirmedHitProj() reaches invisible ItemBlocks too;
  // ItemBlock.bounce() reveals them as part of the shared bounce flow.
  if (tile.hidden && !tile.revealed) {
    tile.usedInvisible = true;
    tile.hidden = false;
    tile.revealed = true;
  }

  if (tile.item && bounceItemBlock(state, col, row, tile)) return true;

  if (tile.kind === 'qblock') {
    // ItemBlock.breakBrick() delegates to bounce(); an empty item block still bumps.
    tile.bumpOffset = 0;
    tile.bumpVel = -150;
    hitEnemiesAboveBlock(state, col, row);
    soundManager.playSound('bump');
    return true;
  }

  if (tile.kind === 'brick') {
    // Brick.takeDamage() truncates dmg * DamageValue.dmgMult in source units.
    // AttackStrength is part of that multiplier; apply its integer step once
    // at the shared projectile entry point, before accumulating brick health.
    const sourceDamage = applyAttackStrengthToSourceDamage(
      damageAmount,
      state.settingsSnapshot.attackStrength,
    );
    // Original HealthValue.BRICK is 125; Sophia deals 100/200/300/400.
    tile.hitCount = (tile.hitCount ?? 0) + sourceDamage;
    if (tile.hitCount >= 125) {
      tile.kind = 'empty';
      tile.broken = true;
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

/** Match Character.brickState !== BRICK_NONE for head-hit collision registration. */
export function canInteractWithBlocksOnHeadHit(player: HeroEntity): boolean {
  if (player.type === 'samus' && player.morphBall) return false;
  if (player.type === 'ryu' && player.wallClinging) return false;
  if (player.type === 'sophia') {
    return (player.sophiaOrientation ?? 'floor') === 'floor' &&
      !player.sophiaHoverEngaged && !player.inWater && !player.sophiaWallTransitionActive;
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

/** Match MegaManBase.hitGround(): Charge Kick attacks IAttackable ground blocks on contact. */
export function hitChargeKickGroundBlocks(state: GameState, player: HeroEntity): number {
  if (!player.chargeKickActive || player.slideTimer <= 0) return 0;

  const bounds = getHeroCollisionBounds(player);
  const left = bounds.left - 1;
  const top = bounds.top - 1;
  const right = bounds.right + 1;
  const bottom = bounds.bottom + 1;
  const firstCol = Math.max(0, Math.floor(left / TILE_SIZE));
  const lastCol = Math.min(state.cols - 1, Math.floor((right - 0.001) / TILE_SIZE));
  const firstRow = Math.max(0, Math.floor(top / TILE_SIZE));
  const lastRow = Math.min(state.rows - 1, Math.floor((bottom - 0.001) / TILE_SIZE));
  const previousHitIds = new Set(player.chargeKickGroundHitIds ?? []);
  const currentHitIds: string[] = [];
  let hitCount = 0;

  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const tile = state.tiles[row]?.[col];
      if (!tile || (tile.kind !== 'brick' && tile.kind !== 'qblock')) continue;
      const tileId = `charge-kick-ground:${col}:${row}`;
      if (!aabbOverlap(left, top, right - left, bottom - top, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE)) continue;
      currentHitIds.push(tileId);
      if (previousHitIds.has(tileId)) continue;
      if (hitBlockWithProjectile(state, col, row, 350)) hitCount++;
    }
  }

  player.chargeKickGroundHitIds = currentHitIds;
  return hitCount;
}

export function hitBlockFromBelow(state: GameState, col: number, row: number, canBreakBrick: boolean): boolean {
  if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return false;
  const tile = state.tiles[row][col];
  if (!tile || tile.broken) return false;

  // Reveal invisible block on upward head-hit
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

    // Empty question blocks retain their original bump response.
    tile.bumpOffset = 0;
    tile.bumpVel = -150;
    hitEnemiesAboveBlock(state, col, row);
    soundManager.playSound('bump');
    return true;
  }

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

function removeClassicUpgrade(player: HeroEntity, pickup: string): void {
  const alias = pickup.startsWith('UPG_') ? pickup.slice(4) : pickup;
  player.upgrades = player.upgrades.filter(upgrade => upgrade !== pickup && upgrade !== alias);
}

function classicBillWeaponUpgrade(weapon: NonNullable<GameState['settingsSnapshot']>['billFirstWeapon']): string {
  return {
    flare_gun: 'UPG_flare', laser_gun: 'UPG_laser',
    machine_gun: 'UPG_machine', spread_gun: 'UPG_spread',
  }[weapon];
}

function applyClassicDamageUpgradeLoss(state: GameState, player: HeroEntity, hadFireFlower: boolean): void {
  const settings = state.settingsSnapshot;
  const catalog = getSurvivalCharacterUpgradeCatalog(player.type);
  const loseEverything = settings?.classicDamageResponse === 'lose_everything';
  const losses: string[] = [];

  if (hadFireFlower) {
    losses.push('UPG_fireFlower', ...(catalog?.classicFireFlowerLossUpgrades ?? catalog?.classicFireFlowerUpgrades ?? []));
    if (player.type === 'megaman' || player.type === 'bass') {
      const weapon = player.type === 'megaman' ? settings?.megaManWeapon : settings?.bassWeapon;
      losses.push(({
        super_arm: 'UPG_superArm', metal_blade: 'UPG_metalBlade', hard_knuckle: 'UPG_hardKnuckle',
        pharaoh_shot: 'UPG_pharaohShot', charge_kick: 'UPG_chargeKick', flame_blast: 'UPG_flameBlast',
        magma_bazooka: 'UPG_magmaBazooka', water_shield: 'UPG_waterShield', screw_crusher: 'UPG_screwCrusher',
      } as const)[weapon ?? 'metal_blade']);
    } else if (player.type === 'samus') {
      losses.push(settings?.samusWeapon === 'ice_beam' ? 'UPG_iceBeam' : 'UPG_waveBeam');
    } else if (player.type === 'bill') {
      losses.push(classicBillWeaponUpgrade(settings?.billSecondWeapon ?? 'spread_gun'));
    }
  }

  if (loseEverything || !hadFireFlower) {
    losses.push('UPG_mushroom', ...(catalog?.classicMushroomLossUpgrades ?? catalog?.classicMushroomUpgrades ?? []));
    if (player.type === 'bill') losses.push(classicBillWeaponUpgrade(settings?.billFirstWeapon ?? 'machine_gun'));
  }

  for (const upgrade of losses) removeClassicUpgrade(player, upgrade);

  if ((player.type === 'mario' || player.type === 'luigi') && !player.upgrades.includes('fireFlower')) {
    player.unlockedWeapons = player.unlockedWeapons.filter(weapon => weapon !== 'fire_flower');
    if (player.subWeapon === 'fire_flower') player.subWeapon = 'none';
  } else if (player.type === 'megaman' || player.type === 'bass') {
    const preference = player.type === 'megaman' ? settings?.megaManWeapon : settings?.bassWeapon;
    if (preference) {
      const weapon = preference as HeroEntity['subWeapon'];
      player.unlockedWeapons = player.unlockedWeapons.filter(candidate => candidate !== weapon);
      if (player.subWeapon === weapon) player.subWeapon = 'none';
      player.megaManPrimaryEnergyWeapon = undefined;
      player.megaManEnergyRefillWeapon = undefined;
      player.megaManEnergyRefillTicksRemaining = 0;
      if (weapon === 'charge_kick') player.chargeKickSecondaryEnabled = false;
    }
  } else if (player.type === 'simon') {
    player.doubleShotLevel = player.upgrades.includes('UPG_triple') ? 3
      : player.upgrades.includes('UPG_double') ? 2 : 1;
  }
}

export function damagePlayer(state: GameState, sourceX?: number, forceKill = false, pitDeath = false): void {
  const p = state.player;
  if (p.dead || p.goalState || p.pipeState) return;
  if (!forceKill && (p.invulnTimer > 0 || p.starTimer > 0 || state.activeCheats?.invincible)) return;
  p.sophiaJumpStartTimer = 0;
  if (p.type === 'simon') {
    // Simon.takeDamageStart() leaves ST_ATTACK and disables further whip contacts.
    p.attackTimer = 0;
    p.simonWhipElapsed = undefined;
    p.simonWhipHitIds = [];
    p.simonWhipHitTileIds = [];
  }
  if (p.type === 'samus') {
    p.samusFlipStartY = undefined;
    p.samusFlipActive = false;
    p.samusScrewAttackFlashActive = false;
  }
  if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
  if (p.type === 'sophia') {
    // Sophia.takeDamageStart() calls landOnGround(): stop the fixed jump
    // segment, clear its target, deactivate hover, and start the 60ms base bounce.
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

  const classicMode = state.settingsSnapshot?.powerupMode === 'classic';
  const classicInstantDeath = classicMode && (
    state.settingsSnapshot?.classicDamageResponse === 'instant_death' || p.type === 'bill'
  );
  const classicHeartCharacter = p.type === 'link' || p.type === 'samus' || p.type === 'sophia';
  if (!forceKill && !classicInstantDeath && (p.powerTier > 0 || (!classicMode && p.hp > 1))) {
    const previousPowerTier = p.powerTier;
    if (p.hp > 1) p.hp -= 1;
    if (classicMode) {
      applyClassicDamageUpgradeLoss(state, p, previousPowerTier === 2);
      p.powerTier = previousPowerTier === 2 && state.settingsSnapshot?.classicDamageResponse !== 'lose_everything' ? 1 : 0;
    } else if (p.powerTier > 0) {
      p.powerTier = (p.powerTier - 1) as 0 | 1 | 2;
      if (p.type === 'sophia' && state.settingsSnapshot?.classicUpgrades && previousPowerTier === 2) {
        p.upgrades = p.upgrades.filter(upgrade =>
          upgrade !== 'crusher' && upgrade !== 'UPG_wallClimb' && upgrade !== 'UPG_ceilingClimb'
        );
      }
    }
    if (p.powerTier === 0 && (p.type === 'mario' || p.type === 'luigi')) {
      p.height = CHAR_META[p.type].baseHeight;
    }
    if (classicMode && !classicHeartCharacter) {
      p.hp = p.powerTier === 2 ? 3 : p.powerTier === 1 ? 2 : 1;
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
          detachSophiaFromSurface(p);
        } else if (geometry.orientation !== 'floor') {
          detachSophiaFromSurface(p);
        } else {
          // Sophia.takeDamageStart() applies this horizontal impulse in air too;
          // only the wall/climb/transfer states detach instead of being pushed.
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
  // Sophia.as uses 2,500ms for both normal and pit death sequences.
  p.deathTimer = p.type === 'sophia' ? 2.5 : 2.0;
  // Sophia.initiateDeath() zeros both velocities; normal death creates an
  // explosion and pit death only plays the pit-death cue.
  p.vy = p.type === 'sophia' ? 0 : -520;
  p.vx = 0;
  p.crouching = false;
  p.morphBall = false;
  soundManager.stopAllLoops();
  soundManager.stopBgm();
  if (p.type === 'sophia') {
    if (pitDeath) soundManager.playSound('sophiaDie');
    else spawnSophiaExplosion(state, 'player', p.x, p.y);
  } else {
    soundManager.playSound('die');
  }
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
  // Platform.as defines distinct motion rules per platform type. Keep unknown
  // types stationary rather than silently turning them into vertical waves.
  for (const plat of state.platforms) {
    const prevPx = plat.x;
    const prevPy = plat.y;
    switch (plat.platformType) {
      case 'ConstantFall':
        plat.vy = 110;
        plat.y += plat.vy * dt;
        if (plat.y > state.worldHeight) plat.y = -plat.height / 2;
        break;
      case 'ConstantRise':
        plat.vy = -110;
        plat.y += plat.vy * dt;
        if (plat.y < -plat.height / 2) plat.y = state.worldHeight;
        break;
      case 'StepFall':
        if (plat.triggered) {
          plat.vy = 225;
          plat.y += plat.vy * dt;
        } else {
          plat.vy = 0;
        }
        break;
      case 'StepConstantRight':
        if (plat.triggered) {
          plat.vx = 120;
          plat.x += plat.vx * dt;
        } else {
          plat.vx = 0;
        }
        break;
      case 'WaveHorizontal':
        plat.x = plat.baseX + Math.sin(plat.phase) * 60;
        plat.phase += 1.5 * dt;
        break;
      case 'WaveVertical':
        plat.y = plat.baseY + Math.sin(plat.phase) * 150;
        plat.phase += dt;
        break;
      case 'PullyFalling':
        plat.vy = Math.min(350, plat.vy + 500 * dt);
        plat.y += plat.vy * dt;
        break;
      case 'Pully': {
        const partner = state.platforms.find((candidate) => candidate.id === plat.pulleyPartnerId);
        if (!partner || plat.id > partner.id) break;

        const active = plat.charOnPlatform
          ? plat
          : partner.charOnPlatform
            ? partner
            : Math.abs(plat.vy) >= Math.abs(partner.vy) ? plat : partner;
        const other = active === plat ? partner : plat;

        if (active.charOnPlatform && active.pulleyLoc === 'bottom') {
          spawnScoreEffect(state, p.x, p.y - p.height / 2, 1000);
          active.platformType = 'PullyFalling';
          other.platformType = 'PullyFalling';
          active.vy = 0;
          other.vy = 0;
          active.charOnPlatform = false;
          other.charOnPlatform = false;
          break;
        }

        if (active.charOnPlatform) {
          active.vy = Math.max(-275, Math.min(275, active.vy + 200 * dt));
        } else if (!other.charOnPlatform && active.vy !== 0) {
          active.vy *= Math.pow(0.0006, dt);
          active.vy = Math.max(-275, Math.min(275, active.vy));
          if (Math.abs(active.vy) < 20) active.vy = 0;
        }

        if (active.vy !== 0) {
          active.y += active.vy * dt;
          other.y = 2 * (active.pulleyYMid ?? active.baseY) - active.y;
          other.vy = -active.vy;

          if (
            active.y <= (active.pulleyYMin ?? active.baseY) ||
            other.y >= (other.pulleyYMax ?? other.baseY)
          ) {
            active.y = active.pulleyYMin ?? active.baseY;
            other.y = other.pulleyYMax ?? other.baseY;
            active.vy = 0;
            other.vy = 0;
            active.pulleyLoc = 'top';
            other.pulleyLoc = 'bottom';
          } else if (
            active.y >= (active.pulleyYMax ?? active.baseY) ||
            other.y <= (other.pulleyYMin ?? other.baseY)
          ) {
            active.y = active.pulleyYMax ?? active.baseY;
            other.y = other.pulleyYMin ?? other.baseY;
            active.vy = 0;
            other.vy = 0;
            active.pulleyLoc = 'bottom';
            other.pulleyLoc = 'top';
          } else {
            active.pulleyLoc = 'mid';
            other.pulleyLoc = 'mid';
          }
        }
        break;
      }
      case 'FlagJump':
      default:
        break;
    }
    if (plat.platformType !== 'StepConstantRight') {
      plat.vx = (plat.x - prevPx) / Math.max(0.001, dt);
    }
    if (plat.platformType !== 'StepFall' && plat.platformType !== 'ConstantFall' && plat.platformType !== 'ConstantRise') {
      plat.vy = (plat.y - prevPy) / Math.max(0.001, dt);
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
  if (p.type === 'samus' && p.samusFlipStartY !== undefined) {
    const interrupted = p.onGround || p.onPlatform || p.morphBall || p.climbingVine || p.dead ||
      Boolean(p.goalState || p.pipeState) || input.up || input.attack || p.shootAnimTimer > 0;
    if (interrupted || (p.samusFlipActive && p.y > p.samusFlipStartY)) {
      p.samusFlipStartY = undefined;
      p.samusFlipActive = false;
      p.samusScrewAttackFlashActive = false;
    } else if (!p.samusFlipActive && p.vy < 0 && p.y < p.samusFlipStartY) {
      p.samusFlipActive = true;
      if (p.upgrades.includes('screwAttack')) soundManager.playSound('samusScrewAttack');
      p.samusScrewAttackFlashActive = p.upgrades.includes('screwAttack');
    }
  }
  // Character.flash() shares flashCtr between Star Power and Screw Attack;
  // startReplaceColor() does not reset that counter.
  if (p.type === 'samus' && (p.starTimer > 0 || p.samusScrewAttackFlashActive)) {
    p.samusScrewAttackFlashElapsed = (p.samusScrewAttackFlashElapsed ?? 0) + dt;
  }
  if ((p.ryuSpringFlipTimer ?? 0) > 0) {
    p.ryuSpringFlipTimer = Math.max(0, (p.ryuSpringFlipTimer ?? 0) - dt);
  }
  if (p.ryuSpringFlipActive && !p.onGround && !p.onPlatform) {
    p.ryuSpringFlipElapsed = (p.ryuSpringFlipElapsed ?? 0) + dt;
  }
  // Match Sophia.groundBelow(): a solid tile below a wall-attached chassis
  // releases any moving-platform support before resolving the vertical contact.
  let sophiaPlatformReleasedByGround = false;
  if (p.type === 'sophia' && !p.pipeState) {
    if ((p.sophiaLandingBounceTimer ?? 0) > 0) {
      p.sophiaLandingBounceTimer = Math.max(0, (p.sophiaLandingBounceTimer ?? 0) - dt);
    }
    if ((p.sophiaHoverExitTimer ?? 0) > 0) {
      p.sophiaHoverExitTimer = Math.max(0, (p.sophiaHoverExitTimer ?? 0) - dt);
    }
  }

  // Update block bump animations & bridge collapse
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const tile = state.tiles[r][c];
      if (tile.item === 'MultiCoin' && tile.multiCoinTimer !== undefined && !tile.multiCoinLastHit) {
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
    if (!vine.active) continue;
    if (vine.topY > vine.targetTopY) {
      vine.topY = Math.max(vine.targetTopY, vine.topY - 60 * dt);
    }
    if (!vine.autoClimb || vine.autoClimbStarted || vine.topY > vine.targetTopY) continue;

    vine.autoClimbStarted = true;
    const player = state.player;
    player.vineHidden = false;
    player.climbingVine = true;
    player.vineId = vine.id;
    player.vineAutoClimb = true;
    player.vineExitPending = false;
    player.x = vine.x;
    // Character.checkVinePosition() clamps the starter to GLOB_STG_BOT - 2 tiles.
    player.y = state.worldHeight - TILE_SIZE * 2;
    player.vx = 0;
    player.vy = -130;
    player.onGround = false;
    player.wallClinging = false;
    player.wallSide = 0;
    if (player.type === 'sophia') prepareSophiaForVine(player);
  }

  // Update bridge collapse animation
  if (state.bridgeCollapse) {
    state.bridgeCollapse.timer -= dt;
    if (state.bridgeCollapse.timer <= 0 && state.bridgeCollapse.tiles.length > 0) {
      const nextTile = state.bridgeCollapse.tiles.shift()!;
      const t = state.tiles[nextTile.row]?.[nextTile.col];
      if (t) {
        t.kind = 'empty';
        t.broken = true;
        spawnBowserBridgeBreak(state, nextTile.col * TILE_SIZE, nextTile.row * TILE_SIZE);
        soundManager.playSound('bridgeBreak');
      }
      state.bridgeCollapse.timer = 0.075;
      const bowser = state.enemies.find((enemy) => enemy.kind === 'bowser' && enemy.state !== 'dead' && enemy.state !== 'squished');
      if (bowser) {
        bowser.bowserBridgeFrame = bowser.bowserBridgeFrame === 'fallStart' ? 'fallEnd' : 'fallStart';
      }
      if (state.bridgeCollapse.tiles.length === 0) {
        if (bowser) {
          bowser.bowserBridgePhase = 'falling';
          bowser.bowserBridgeFrame = 'fallEnd';
          bowser.gravityAffected = true;
          bowser.vx = 0;
          bowser.vy = 0;
          soundManager.playSound('bowserFall');
        }
        state.bridgeCollapse = undefined;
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

  // Pipe warp animation
  if (p.pipeState) {
    p.pipeState.timer -= dt;
    const speed = 72;
    if (p.pipeState.phase === 'enter') {
      if (p.pipeState.dir === 'down') p.y += speed * dt;
      else if (p.pipeState.dir === 'right') p.x += speed * dt;
      else if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
        const { dest, number } = p.pipeState;
        p.pipeState = undefined;
        callbacks.onChangeArea(dest, number);
      }
    } else {
      if (p.pipeState.dir === 'up') p.y -= speed * dt;
      if (p.pipeState.timer <= 0) {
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
        p.goalState.winMusicTrack = 'win';
        soundManager.setBgm('win', false, state);
      }
    } else if (p.goalState.winMusicRemaining !== undefined && p.goalState.winMusicRemaining > 0) {
      const remainingMusic = p.goalState.winMusicRemaining - dt;
      p.goalState.winMusicRemaining = remainingMusic <= 1e-6 ? 0 : remainingMusic;
    }
    if (p.goalState.phase === 'done') {
      if (p.goalState.waitForWinMusic && p.goalState.winMusicDelay === undefined && (p.goalState.winMusicRemaining ?? 0) <= 0) {
        p.goalState.waitForWinMusic = false;
        callbacks.onLevelClear();
      }
      return;
    }
    if (p.goalState.phase === 'sliding' && state.flagpole) {
      // Sophia.slideDownFlagPole() resets the vehicle and detaches from any surface.
      if (p.type === 'sophia') {
        if (p.sophiaWallTransitionActive) cancelSophiaWallTransition(p);
        detachSophiaFromSurface(p, { onGround: false });
        setSophiaGeometry(p, 'floor', 'floor', 1, false);
        p.sophiaScaleX = 1;
        p.aimX = 1;
        p.aimY = 0;
      }
      // FlagPole.initiate(): ny = GLOB_STG_BOT - 3 tiles.
      // Its hRect is 12x300px, so flagStopLoc = hBot - 1.25 tiles.
      const flagStopY = state.flagpole.bottomY - TILE_SIZE * 1.25;
      // MarioBase overrides slideDownFlagPole() to center on the pole; Sophia
      // inherits Character's left-edge anchor and does not flip when the slide ends.
      p.x = state.flagpole.x - (p.type === 'mario' || p.type === 'luigi' ? 0 : 6); // FlagPole's original 12px hitbox half-width.
      p.facing = 1;
      // FlagPole.updateStats() and Character.slideDownFlagPole() descend
      // independently at FLAG_DROP_SPEED=220. Character still collides with
      // the pole-base block/floor while ST_FLAG_SLIDE is active; do not clamp
      // to worldHeight - one tile, which embeds the player in the two-row floor.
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
      state.flagpole.flagY = Math.min(flagStopY, state.flagpole.flagY + 220 * dt);
      if (state.flagpole.flagY >= flagStopY) {
        p.vx = 0;
        p.vy = 0;
        p.crouching = false;
        // Only MarioBase flips here; Sophia inherits Character.stopFlagPoleSlide().
        p.facing = p.type === 'mario' || p.type === 'luigi' ? -1 : 1;
        p.goalState.phase = 'flag_delay';
        p.goalState.timer = 0;
      }
      return;
    }

    if (p.goalState.phase === 'flag_delay') {
      // Character.flagDelayTmrLsr() restores gravity and presses Right after 300ms.
      if (p.goalState.timer < 0.3) return;
      if (p.type === 'mario' || p.type === 'luigi') {
        p.x += 6; // MarioBase.FLAG_POLE_X_OFS
        state.cameraRightScrollOverride = p.x - state.cameraX;
      }
      p.facing = 1;
      // Character.flagDelayTmrLsr() preserves onGround; airborne characters
      // resume in the jump state, while characters already on the floor stay grounded.
      p.vy = 0;
      p.goalState.phase = 'walking';
      p.goalState.timer = 0;
      p.goalState.winMusicDelay = 0.25; // Character.MUSIC_DEL_TMR_DUR
    } else if (p.goalState.phase === 'bridge_break') {
      // BowserAxe.killBridgeTmrCompLsr() calls player.getAxe() immediately
      // after the final 75ms bridge-piece tick; there is no extra fixed delay.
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
        state.score += 50; // StatManager.TIME_PT_VAL / ScoreValue.TIME_REMAINING
      }
      p.goalState.timeBonusAccumulator = accumulator;
      p.goalState.timeBonusRemaining = remaining;
      if (remaining <= 0) {
        beginGoalCelebration(
          state,
          p,
          p.goalState.fireworkTargetX ?? (state.worldWidth - TILE_SIZE * 3),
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
            state.score += 500; // ScoreValue.FIREWORK
            p.goalState.fireworkIndex = (p.goalState.fireworkIndex ?? 0) + 1;
          } else {
            p.goalState.fireworksFinished = true;
            p.goalState.fireworkTimer = 0;
          }
        } else if (p.goalState.fireworksFinished && p.goalState.fireworkTimer >= 1) {
          p.goalState.phase = 'done';
          if ((p.goalState.winMusicRemaining ?? 0) > 0 || p.goalState.winMusicDelay !== undefined) p.goalState.waitForWinMusic = true;
          else callbacks.onLevelClear();
        }
      } else if (p.goalState.timer >= (p.goalState.celebrationDuration ?? 2)) {
        p.goalState.phase = 'done';
        if ((p.goalState.winMusicRemaining ?? 0) > 0) p.goalState.waitForWinMusic = true;
        else callbacks.onLevelClear();
      }
      return;
    } else if (p.goalState.phase === 'entering') {
      return;
    }
    // The walking phase deliberately falls through to normal character
    // movement, gravity, landing and per-character animation below.
  }

  const sophiaWasTransitioning = p.type === 'sophia' && p.sophiaWallTransitionActive === true;
  if (sophiaWasTransitioning) {
    // Independent AS3 timers (MOVE_PARTS_TMR, BASE_TURN_TMR, star/no-damage)
    // keep running while ST_WALL_TRANS suppresses the normal movement loop.
    p.inWater = state.areaType === 'water' || Boolean(state.activeCheats?.waterMode);
    const transitionGeometry = getSophiaGeometry(p);
    const transitionInput = mapSophiaDirectionalInput(input, transitionGeometry.orientation);
    const previousTransitionInput = mapSophiaDirectionalInput(prevInput, transitionGeometry.orientation);
    // press*Btn() ignores new presses during ST_WALL_TRANS, but release*Btn()
    // still runs; continue an existing MOVE_PARTS_TMR without arming a new one.
    const transitionUp = transitionInput.up && !previousTransitionInput.up
      ? previousTransitionInput.up
      : transitionInput.up;
    updateSophiaAimPoseTimer(p, transitionUp, previousTransitionInput.up, dt);
    if (p.sophiaTurnTimer > 0) p.sophiaTurnTimer = Math.max(0, p.sophiaTurnTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.starTimer > 0) {
      p.starTimer = Math.max(0, p.starTimer - dt);
      if (p.starTimer === 0) soundManager.setBgm(state.areaType, state.hurryUp, state);
    }
    if (p.shootAnimTimer > 0) p.shootAnimTimer = Math.max(0, p.shootAnimTimer - dt);
    // Level updates platforms independently of Sophia's 25ms transition timer.
    updateMovingPlatforms(state, p, dt);
    const transition = p.sophiaWallTransition;
    if (transition?.platformId) {
      const support = state.platforms.find(platform => platform.id === transition.platformId);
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

  // Decrement timers
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.starTimer > 0) {
    p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.starTimer === 0) {
      soundManager.setBgm(state.areaType, state.hurryUp, state);
    }
  }
  if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
  if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  if (p.shootAnimTimer > 0) p.shootAnimTimer = Math.max(0, p.shootAnimTimer - dt);
  if ((p.superArmThrowTimer ?? 0) > 0) {
    p.superArmThrowTimer = Math.max(0, p.superArmThrowTimer - dt);
  }
  if (p.superArmRetainedArmFrame && shouldReleaseSuperArmRetainedArmFrame(p)) {
    p.superArmRetainedArmFrame = undefined;
  }
  if (p.superArmAirThrowPose && p.onGround) p.superArmAirThrowPose = undefined;
  if ((p.superArmThrowTimer ?? 0) > 0 && !p.onGround) p.superArmAirThrowPose = true;
  if ((p.stopWhileShootingTimer ?? 0) > 0) {
    p.stopWhileShootingTimer = Math.max(0, (p.stopWhileShootingTimer ?? 0) - dt);
  }
  if ((p.hardKnuckleStopUpdateTimer ?? 0) > 0) {
    p.hardKnuckleStopUpdateTimer = Math.max(0, (p.hardKnuckleStopUpdateTimer ?? 0) - dt);
    if (p.hardKnuckleStopUpdateTimer > 0) {
      updateMovingPlatforms(state, p, dt);
      return;
    }
  }
  if (p.sophiaTurnTimer && p.sophiaTurnTimer > 0) p.sophiaTurnTimer = Math.max(0, p.sophiaTurnTimer - dt);
  if (p.slideTimer > 0 && p.slideEndX === undefined) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
  }
  if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);

  if ((p.wingTimer ?? 0) > 0) p.wingTimer = Math.max(0, (p.wingTimer ?? 0) - dt);
  p.inWater = state.areaType === 'water' || (p.wingTimer ?? 0) > 0 || Boolean(state.activeCheats?.waterMode);

  // Sophia remaps directional controls to her current surface orientation.
  let sophiaGeometry = p.type === 'sophia' ? getSophiaGeometry(p) : undefined;
  const mappedDirectionalInput = sophiaGeometry
    ? mapSophiaDirectionalInput(input, sophiaGeometry.orientation)
    : input;
  const previousDirectionalInput = p.type === 'sophia' && p.sophiaDirectionSyncPending
    ? { left: false, right: false, up: false, down: false }
    : sophiaGeometry
      ? mapSophiaDirectionalInput(prevInput, sophiaGeometry.orientation)
      : prevInput;
  if (p.type === 'sophia' && p.sophiaDirectionSyncPending) p.sophiaDirectionSyncPending = false;
  // Character.flagDelayTmrLsr() presses Right automatically after the flagpole pause.
  // Sophia's movement integrator reads directionalInput directly, unlike other heroes.
  const directionalInput = p.goalState?.phase === 'walking'
    ? { ...mappedDirectionalInput, right: true, left: false }
    : mappedDirectionalInput;
  const movementAxis = sophiaGeometry?.vertical ? 'y' : 'x';

  // Facing & Aiming
  const simonClassicAirborne = p.type === 'simon' &&
    state.settingsSnapshot?.powerupMode === 'classic' &&
    !p.launchedFromGreenSpring && !p.onGround && !p.onPlatform;
  const moveDir = p.goalState?.phase === 'walking'
    ? 1
    : simonClassicAirborne ? 0
      : (directionalInput.right ? 1 : 0) - (directionalInput.left ? 1 : 0);
  if (p.type === 'sophia') {
    // Sophia.movePlayer() keeps reading held tangential input in ST_CLIMB;
    // only ST_WALL_TRANS suppresses these updates. Surface remapping has
    // already converted physical Up/Down into the tangent axis on side walls.
    if (!p.sophiaWallTransitionActive) {
      // Directional input is already remapped into the surface tangent axis.
      // Do not gate it with wallOnLeft/wallOnRight: those flags describe the
      // attached collision side, not a blocked tangent direction. In
      // particular, Up on the left wall and Down on the right wall must turn
      // the chassis while it travels along the wall.
      const heldDirection = directionalInput.right && !directionalInput.left
        ? 1
        : directionalInput.left && !directionalInput.right ? -1 : 0;
      const pressedDirection = directionalInput.right && !previousDirectionalInput.right
        ? 1
        : directionalInput.left && !previousDirectionalInput.left ? -1 : 0;
      const facingBeforeInput = p.sophiaScaleX ?? p.facing;

      if (directionalInput.up && !previousDirectionalInput.up) {
        // sophiaPressUpBtn() stops BASE_TURN_TMR while entering the diag pose.
        p.sophiaTurnTimer = 0;
      }
      if (
        pressedDirection !== 0 &&
        !directionalInput.up &&
        ((p.sophiaAimUpProgress ?? 0) < 1 || previousDirectionalInput.up || (p.sophiaAimPoseTimer ?? 0) > 0) &&
        facingBeforeInput !== pressedDirection
      ) {
        // Sophia.pressLftBtn()/pressRhtBtn() set facing and start the turn
        // timer on the key-down edge; movePlayer() keeps facing in sync later.
        p.facing = pressedDirection as 1 | -1;
        p.sophiaScaleX = pressedDirection as 1 | -1;
        p.sophiaTurnTimer = Math.max(0, 0.12 - dt);
      }
      if (heldDirection !== 0 && facingBeforeInput !== heldDirection) {
        p.facing = heldDirection as 1 | -1;
        p.sophiaScaleX = heldDirection as 1 | -1;
      }
    }
  } else if (
    !p.wallClinging && moveDir !== 0 &&
    !((p.type === 'megaman' || p.type === 'bass') && p.slideEndX !== undefined)
  ) {
    // MegaManBase.movePlayer() owns facing changes while ST_SLIDE is active:
    // only a low-ceiling reversal changes scaleX; cancelling a slide does not.
    p.facing = moveDir as 1 | -1;
  }

  // ST_WALL_TRANS ignores directional handlers in Sophia.as; preserve the
  // previous aim until the original wall-transfer clip has completed.
  if (!(p.type === 'sophia' && p.sophiaWallTransitionActive)) {
    // Bill 8-way aim (allows diagonal downwards when walking!) & Samus/Sophia upward aim
    p.aimX = moveDir !== 0 ? moveDir : p.facing;
    if (directionalInput.up && !directionalInput.down) {
      if (p.type === 'sophia') p.sophiaTurnTimer = 0;
      p.aimY = -1;
      if (moveDir === 0) p.aimX = 0; // straight up
    } else if (directionalInput.down && !directionalInput.up) {
      if (p.type === 'bill') {
        // Bill aims diagonally down when walking/airborne with direction, or straight down in air without horiz
        if (moveDir !== 0 || !p.onGround) {
          p.aimY = 1;
          if (moveDir === 0 && !p.onGround) p.aimX = 0;
        } else {
          // Prone on ground -> horizontal shot low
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

  // Crouching / Morph Ball with ceiling headroom enforcement
  const standingHeight = p.powerTier > 0 ? meta.tallHeight : meta.baseHeight;
  const hasStandHeadroom = () => canOccupyBox(state, p.x, p.y, meta.baseWidth, standingHeight);
  const prevSlideTimer = p.slideTimer;

  const wantsCrouch = !p.goalState && input.down && p.onGround && p.type !== 'sophia';
  let forcedCrouch = false;
  if (p.onGround && p.crouchJump) p.crouchJump = false;
  if (p.crouchJump && !p.onGround && (p.type === 'mario' || p.type === 'luigi')) {
    p.crouching = true;
  } else if (p.type === 'samus' && p.upgrades.includes('morphBall')) {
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
    ? state.vines.find((vine) => vine.id === p.vineId && vine.active)
    : undefined;
  const nearVine = attachedVine ?? state.vines.find(
    (vine) => vine.active &&
      p.x + p.width / 2 > vine.x - 7 && p.x - p.width / 2 < vine.x + 7 &&
      p.y >= vine.topY && p.y - p.height <= vine.y
  );
  if (!p.climbingVine && nearVine && p.y <= (nearVine.yStart ?? nearVine.y)) {
    // Character.getOnVine() changes state to ST_VINE, which ends Mega Man/Bass ST_SLIDE.
    if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
    p.climbingVine = true;
    p.vineId = nearVine.id;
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
    p.vineAutoClimb = false;
    p.vineExitPending = false;
  }

  if (p.climbingVine &&
      ((prevInput.left && !input.left) || (prevInput.right && !input.right))) {
    p.vineExitPending = true;
  }

  if (p.climbingVine && p.vineExitPending && input.left !== input.right) {
    const vine = state.vines.find((candidate) => candidate.id === p.vineId && candidate.active);
    const direction = input.right ? 1 : -1;
    if (vine) p.x = vine.x + direction * (7 + p.width / 2);
    p.climbingVine = false;
    p.vineId = undefined;
    p.vineAutoClimb = false;
    p.vineExitPending = false;
    p.vx = 0;
    p.vy = 0;
  }

  if (p.climbingVine) {
    p.vineAnimElapsed = ((p.vineAnimElapsed ?? 0) + dt) % 0.26;
  } else {
    p.vineAnimElapsed = undefined;
  }

  if (p.climbingVine) {
    if (p.type === 'sophia') {
      // Sophia.getOnVine() deactivates hover; jump input is ignored on vines.
      deactivateSophiaHover(p);
      p.sophiaJumpStartTimer = 0;
    }
    const vine = state.vines.find((candidate) => candidate.id === p.vineId && candidate.active);
    if (!vine) {
      p.climbingVine = false;
      p.vineAutoClimb = false;
      p.vineId = undefined;
    } else {
      const climbDirection = p.vineAutoClimb ? -1 : input.down ? 1 : input.up ? -1 : 0;
      p.vy = climbDirection * 130;
      const nextY = p.y + p.vy * dt;
      const nextHeadY = nextY - p.height;
      p.y = nextY;
      if (nextY < 0 && vine.vineDest) {
        p.climbingVine = false;
        p.vineId = undefined;
        p.vineAutoClimb = false;
        p.vineExitPending = false;
        callbacks.onChangeArea(vine.vineDest, vine.vineExitNumber ?? 0);
      } else if (nextY >= state.worldHeight - TILE_SIZE * 2 && state.mode === 'playing') {
        p.y = state.worldHeight - TILE_SIZE * 2;
        if (p.vy > 0) p.vy = 0;
      } else if (nextHeadY <= vine.topY && nextHeadY > 0) {
        p.y = vine.topY + p.height;
        if (p.vy < 0) p.vy = 0;
        p.vineAutoClimb = false;
      }
    }
  } else {
    // Slide / Dash trigger for MegaMan & Bass
    const isMegaManOrBass = p.type === 'megaman' || p.type === 'bass';
    const sourceSkinNum = isMegaManOrBass ? resolveSourceSkinNum(p.type, p.skinNum) : p.skinNum;
    const slideDisabledBySkin = p.type === 'megaman'
      ? [16, 17, 25, 26].includes(sourceSkinNum)
      : p.type === 'bass' && [7, 8].includes(sourceSkinNum);
    let megaManSlideStartedThisFrame = false;
    const chargeKickCanEnableSlide =
      (p.subWeapon === 'charge_kick' || p.chargeKickSecondaryEnabled === true) &&
      (p.megaManWeaponEnergy?.chargeKick ?? 0) >= 4;
    const bassPrimaryAttackHeld = p.attackButtonsSwapped ? input.special : input.attack;
    const bassRapidFireLock = p.type === 'bass' && p.subWeapon === 'none' && bassPrimaryAttackHeld;
    const megaManGroundedShotLock = isMegaManOrBass && p.onGround &&
      ((p.stopWhileShootingTimer ?? 0) > 0 || bassRapidFireLock);
    if (
      isMegaManOrBass && p.onGround && !megaManGroundedShotLock &&
      (!slideDisabledBySkin || chargeKickCanEnableSlide) &&
      p.slideTimer <= 0 && p.slideEndX === undefined && !p.superArmCarry &&
      input.down && isJustPressed(input, prevInput, 'jump')
    ) {
      // MegaManBase.slide(): 300px/s over 125px (the water-level distance is identical).
      p.slideDirection = p.facing;
      p.slideCeilingExtended = false;
      p.slideStopPending = false;
      p.slideEndX = p.x + p.slideDirection * 125;
      p.slideTimer = 125 / 300;
      megaManSlideStartedThisFrame = true;
      p.vx = p.slideDirection * 300;
    }

    let slideCancelledByInput = false;
    if (p.slideEndX !== undefined && p.slideDirection !== undefined) {
      const oppositeSlideInput = p.slideDirection > 0
        ? input.left && !input.right
        : input.right && !input.left;
      if (oppositeSlideInput) {
        const ceilingAboveSlide = p.onGround && hasMegaManSlideCeiling(state, p);
        if (!ceilingAboveSlide) {
          endMegaManSlide(p);
          p.vx = 0;
          slideCancelledByInput = true;
        } else {
          p.slideDirection = p.slideDirection === 1 ? -1 : 1;
          p.facing = p.slideDirection;
          p.vx = p.slideDirection * 300;
          p.slideStopPending = true;
        }
      }
    }

    // Horizontal Movement
    const isRunning = !p.goalState && (p.type === 'mario' || p.type === 'luigi' || p.type === 'ryu' || p.type === 'sophia') && input.run;
    const maxSpd = p.slideTimer > 0 ? 300 : isRunning ? meta.runSpeed : meta.walkSpeed;
    const waterFactor = p.inWater ? 0.68 : 1;
    const targetVx = forcedCrouch
      ? moveDir * meta.walkSpeed * 0.6 * waterFactor
      : p.crouching && p.type !== 'samus'
        ? 0
        : moveDir * maxSpd * waterFactor;

    if (megaManGroundedShotLock || slideCancelledByInput) {
      // MegaManBase.movePlayer() returns while grounded and stopWhileShooting is active.
      p.vx = 0;
    } else if (p.type === 'sophia' && p.slideTimer <= 0) {
      if (p.sophiaWallTransitionActive) {
        // Original Sophia.movePlayer() returns while cState == ST_WALL_TRANS.
        p.vx = 0;
        p.vy = 0;
      } else {
        // Original Sophia uses ax=800, fx=.001 and a 185px/s cap (130/200 in water).
        const maxSophiaSpeed = p.inWater ? (input.jump ? 200 : 130) : 185;
        const groundedOnSurface = p.onGround || p.onPlatform || sophiaGeometry?.support !== 'none';
        const minimumTangentialSpeed = movementAxis === 'x' || groundedOnSurface ? 5 : 0;
        if (movementAxis === 'y') {
          // Sophia.movePlayer() continues processing the wall tangent during
          // jumpRise; only the fixed normal vx impulse is preserved.
          p.vy = updateSophiaTangentialVelocity(p.vy, directionalInput, groundedOnSurface, dt, maxSophiaSpeed, minimumTangentialSpeed);
          if (!(p.jumpRise && p.sophiaJumpTargetX !== undefined)) p.vx = 0;
        } else {
          p.vx = updateSophiaTangentialVelocity(p.vx, directionalInput, groundedOnSurface, dt, maxSophiaSpeed, minimumTangentialSpeed);
        }
      }
    } else if (p.type === 'simon' && p.launchedFromGreenSpring) {
      // Simon.movePlayer(): the green-spring classicMode override uses direct
      // xSpeed assignment (WALK_SPEED=150), not the generic acceleration ramp.
      if (p.crouching || (p.onGround && p.attackTimer > 0)) p.vx = 0;
      else if (directionalInput.right && !directionalInput.left) p.vx = meta.walkSpeed;
      else if (directionalInput.left && !directionalInput.right) p.vx = -meta.walkSpeed;
      else if (p.goalState?.phase !== 'walking') p.vx = 0;
    } else if (p.slideTimer <= 0 && !simonClassicAirborne) {
      if (meta.acceleration !== undefined) {
        // Mario/Luigi use the original AS3 acceleration and exponential friction.
        const accelerating = moveDir !== 0 && !p.crouching;
        if (accelerating) {
          const accel = input.run && !p.inWater
            ? (meta.runAcceleration ?? meta.acceleration)
            : meta.acceleration;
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
        // Preserve run velocity briefly after releasing Run; AS3 decelerates it
        // with FX_RUN_TO_WALK instead of clamping it instantly to walk speed.
        const maxSpeed = runSpeedAllowed || (Math.abs(p.vx) > meta.walkSpeed && moveDir !== 0)
          ? meta.runSpeed
          : meta.walkSpeed;
        p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx));
        if (!runSpeedAllowed && Math.abs(p.vx) > meta.walkSpeed && moveDir !== 0) {
          p.vx *= Math.pow(0.02, dt);
        }
      } else {
        const accel = p.onGround ? (p.type === 'luigi' ? 920 : 1250) : 780;
        if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
        else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
      }
    }

    // Coyote time & Jump buffer
    if (p.onGround || p.onPlatform) {
      p.coyoteTimer = 0.09;
      p.jumpsRemaining = p.maxJumps;
      p.stompCombo = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (!p.goalState && isJustPressed(input, prevInput, 'jump')) {
      p.jumpBufferTimer = megaManSlideStartedThisFrame ? 0 : 0.11;
    } else {
      p.jumpBufferTimer = p.goalState ? 0 : Math.max(0, p.jumpBufferTimer - dt);
    }

    // MegaManBase.pressJmpBtn() can jump out of ST_SLIDE when overhead clearance allows it.
    const megaManSlideCharacter = p.type === 'megaman' || p.type === 'bass' ? p.type : undefined;
    const megaManSlideActive = megaManSlideCharacter !== undefined &&
      p.slideEndX !== undefined && !megaManSlideStartedThisFrame;
    const megaManSlideGroundJumpAllowed = megaManSlideCharacter !== undefined &&
      (p.onGround || p.onPlatform) && !hasMegaManSlideCeiling(state, p) &&
      (megaManSlideCharacter === 'bass' || hasMegaManDashJump(megaManSlideCharacter, p.skinNum) || !input.down);
    const megaManSlideAirJumpAllowed = megaManSlideCharacter === 'bass' &&
      !p.onGround && !p.onPlatform && hasMegaManDoubleJump(megaManSlideCharacter, p.skinNum) && p.jumpsRemaining > 0;
    const canMegaManJumpOutOfSlide = megaManSlideActive &&
      (megaManSlideGroundJumpAllowed || megaManSlideAirJumpAllowed);
    if (megaManSlideActive && isJustPressed(input, prevInput, 'jump') && !canMegaManJumpOutOfSlide) {
      // Flash handles this as a key event, not a buffered jump after the ceiling/down guard clears.
      p.jumpBufferTimer = 0;
    }

    // Execute Jump / Wall Jump / Swim
    if (p.jumpBufferTimer > 0 && (p.slideTimer <= 0 || canMegaManJumpOutOfSlide)) {
      const sophiaSurfaceJump = p.type === 'sophia' &&
        sophiaGeometry?.orientation !== 'floor' && sophiaGeometry?.support !== undefined &&
        sophiaGeometry.support !== 'none';
      if (p.type === 'sophia') {
        // Sophia.pressJmpBtn() ignores input during wall transitions and vines.
        // Otherwise it arms BASE_VERT_TMR; jump() runs 60ms later.
        // She has no generic double-jump/coyote buffer or swim-jump.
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
      } else if (canMegaManJumpOutOfSlide) {
        p.jumpBufferTimer = 0;
        p.coyoteTimer = 0;
        const canDoubleJumpAfterSlide = megaManSlideCharacter !== undefined &&
          hasMegaManDoubleJump(megaManSlideCharacter, p.skinNum);
        const isDashJump = megaManSlideCharacter !== undefined &&
          hasMegaManDashJump(megaManSlideCharacter, p.skinNum);
        const jumpedFromGround = p.onGround || p.onPlatform;
        if (jumpedFromGround) {
          p.jumpsRemaining = canDoubleJumpAfterSlide
            ? Math.max(0, p.maxJumps - 1)
            : 0;
        } else {
          p.jumpsRemaining = Math.max(0, p.jumpsRemaining - 1);
        }
        p.onGround = false;
        p.onPlatform = false;
        p.vy = jumpedFromGround
          ? p.inWater && !isDashJump ? -560 : -650
          : p.inWater ? -500 : -565;
        p.jumpReleased = false;
        p.jumpRise = false;
        p.jumpTargetY = undefined;
        p.jumpMinY = undefined;
        // setState(ST_JUMP) calls MegaManBase.endSlide(), destroying the attached Charge Kick graphic.
        endMegaManSlide(p);
        soundManager.playSound('jump');
      } else if (p.inWater) {
        p.jumpBufferTimer = 0;
        p.vy = -265;
        soundManager.playSound('swim');
      } else if (p.wallClinging && p.type === 'ryu') {
        p.jumpBufferTimer = 0;
        p.wallClinging = false;
        p.vy = -meta.jumpPower * 0.96;
        p.vx = -p.wallSide * 240;
        p.facing = (-p.wallSide) as 1 | -1;
        soundManager.playSound('jump');
      } else if (p.onGround || p.onPlatform || p.jumpsRemaining > 0) {
        if (!p.onGround && !p.onPlatform) {
          p.jumpsRemaining = Math.max(0, p.jumpsRemaining - 1);
        } else {
          p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
        }
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.onGround = false;
        p.onPlatform = false;
        if (p.type === 'bill') p.billJumped = true;
        const highJumpBonus = p.upgrades.includes('highJump') ? 1.14 : 1;
        const isMarioFamily = p.type === 'mario' || p.type === 'luigi';
        // MarioBase.jump() deliberately keeps the crouch frame when Down is
        // held at takeoff; preserve that pose and the corresponding low hitbox
        // until landing instead of clearing crouch on the next airborne tick.
        p.crouchJump = isMarioFamily && input.down && p.crouching;
        const isRunJump = isMarioFamily && Math.abs(p.vx) >= (meta.jumpRunThreshold ?? 175);
        const jumpSpeed = isMarioFamily && meta.jumpSpeedNormal !== undefined
          ? (isRunJump ? (meta.jumpSpeedRun ?? meta.jumpSpeedNormal) : meta.jumpSpeedNormal)
          : meta.jumpPower;
        p.vy = -jumpSpeed * highJumpBonus;
        p.jumpReleased = false;
        if (isMarioFamily && meta.jumpHeightNormal !== undefined) {
          p.jumpRise = true;
          p.jumpTargetY = p.y - (isRunJump
            ? (meta.jumpHeightRun ?? meta.jumpHeightNormal)
            : meta.jumpHeightNormal) * highJumpBonus;
          p.jumpMinY = p.y - (meta.jumpHeightMin ?? 38) * highJumpBonus;
        } else {
          p.jumpRise = false;
          p.jumpTargetY = undefined;
          p.jumpMinY = undefined;
        }
        if (p.type === 'samus') {
          p.samusFlipStartY = moveDir !== 0 && !p.morphBall ? p.y - 60 : undefined;
          p.samusFlipActive = false;
          p.samusScrewAttackFlashActive = false;
        }
        soundManager.playSound(p.type === 'link' ? 'linkJump' : p.powerTier > 0 ? 'bigJump' : 'jump');
      }
    }

    // AS3 MarioBase: releasing jump only shortens the rise to its minimum
    // height; gravity remains disabled until the selected apex/minimum is met.
    if (p.type !== 'sophia' && p.jumpRise && prevInput.jump && !input.jump) {
      p.jumpReleased = true;
      // AS3 relJmpBtn(): if the minimum height has already been crossed,
      // stop variable-height lift immediately without snapping back down.
      if (p.jumpMinY !== undefined && p.y <= p.jumpMinY) {
        p.jumpRise = false;
      }
    }
    // Sophia's BASE_VERT_TMR waits 60ms after pressJmpBtn() before jump().
    // Decrement after input handling so a newly armed timer includes this frame.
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
          // A wall jump replaces the previous surface-tangent motion. Keeping
          // the climb velocity would carry Sophia vertically after detaching.
          const jump = getSophiaWallJumpMotion(orientation, p.x);
          p.vx = jump.vx;
          // Sophia.jump() leaves vy untouched for a wall jump.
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

    // Apex clamping is resolved after vertical integration below. Checking the
    // previous position here lets the next movement step overshoot the target,
    // then snaps the hero downward on the following frame.

    // Sophia's original hover is a second jump-button press after takeoff,
    // gated by UPG_hover. Its ammo changes on discrete 300ms/2000ms timers.
    if (p.type === 'sophia') {
      const starPowered = p.starTimer > 0;
      const infiniteAmmo = Boolean(state.activeCheats?.infiniteAmmo);
      const springActive = state.springs.some((spring) =>
        spring.compressTimer > 0 &&
        Math.abs(p.x - spring.x) < (p.width + spring.width) / 2 &&
        p.y <= spring.y &&
        p.y > spring.y - spring.height - 8
      );

      // Sophia's onGround flag is also used during wall/ceiling attachment.
      // Only floor/platform contact runs landOnGround() and clears engagedHover.
      const sophiaSupported = sophiaGeometry?.orientation === 'floor' &&
        (p.onGround || p.onPlatform || sophiaGeometry.support === 'floor');
      if (sophiaSupported) {
        deactivateSophiaHover(p);
        // landOnGround() marks the first jump cycle released even if jump is
        // still held; the next hover still requires a fresh press edge.
        if (!input.jump) p.sophiaJumpReleased = true;
      } else if (!input.jump) {
        // Treat an unheld button as released even if blur/visibility loss
        // erased the previous input edge before this simulation tick.
        p.sophiaJumpReleased = true;
        if (p.sophiaHovering) {
          // Releasing jump stops hover, but engagedHover remains true until landing.
          p.sophiaHovering = false;
          p.sophiaHoverTransitionTimer = 0;
        }
      }

      const canReengageHover = getSophiaGeometry(p).orientation === 'floor' || !p.sophiaHoverEngaged;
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
        // Sophia.pressJmpBtn() enters hoverTrans only on the first engagement.
        const firstEngagement = !p.sophiaHoverEngaged;
        p.sophiaHovering = true;
        p.sophiaHoverEngaged = true;
        p.sophiaHoverTransitionTimer = firstEngagement ? 0.06 : 0;
        p.sophiaHoverFlameTimer = 0.025;
        p.sophiaHoverFlameFrame = 'big';
        p.sophiaHoverExitTimer = 0;
        p.sophiaSupport = 'none';
        // pressJmpBtn() detaches Sophia from a wall/ceiling when hover engages.
        // Preserve airborne state; a floor-supported pose would immediately
        // deactivate hover on the following simulation step.
        if (getSophiaGeometry(p).orientation !== 'floor') {
          detachSophiaFromSurface(p, { onGround: false });
        }
        // LOSE_HOVER_TMR pauses while hover is released and resumes its
        // remaining interval. Only initialize an exhausted timer at the cycle boundary.
        if (p.sophiaHoverDrainTimer <= 0) p.sophiaHoverDrainTimer = 0.3;
        p.jumpRise = false;
        p.jumpTargetY = undefined;
        p.sophiaJumpTargetX = undefined;
      }

      if (p.inWater && (p.sophiaHovering || p.sophiaHoverEngaged)) {
        // enterWater() calls deactivateHoverMode(), even after the button was released.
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

    // Sophia's attached surface constrains the normal axis; gravity must not
    // pull her away from a wall or ceiling. Tangential movement remains active.
    const sophiaAttached = p.type === 'sophia' &&
      sophiaGeometry?.support !== undefined &&
      sophiaGeometry.support !== 'none' &&
      sophiaGeometry.orientation !== 'floor';
    const sophiaWallAttached = sophiaAttached && sophiaGeometry?.vertical === true;
    const sophiaCeilingAttached = sophiaAttached && sophiaGeometry?.orientation === 'ceiling';
    const sophiaAttachedPlatform = sophiaAttached && p.onPlatform && Boolean(p.standingPlatformId);
    // Sophia.checkState() keeps defyGrav active underwater; movePlayer() handles swim drift itself.
    updateSophiaWaterMovement(p, directionalInput, dt);
    const grav = p.climbingVine || sophiaAttached || (p.type === 'sophia' && p.inWater)
      ? 0
      : p.inWater ? meta.gravity * (p.type === 'simon' ? 0.5 : 0.34) : p.wallClinging ? 140 : meta.gravity;
    if (!p.jumpRise && !p.sophiaHovering && !sophiaAttached && !p.onGround && p.sophiaJumpStartTimer <= 0) {
      const maxFallSpeed = p.inWater ? (p.type === 'sophia' || p.type === 'simon' ? 250 : 260) : (meta.maxFallSpeed ?? 720);
      p.vy = Math.min(maxFallSpeed, p.vy + grav * dt);
    }
    if (p.type === 'sophia' && p.inWater && !p.jumpRise) {
      // enterWater() sets 190px/s, or 80px/s while cState == ST_CLIMB.
      const waterSpeedLimit = sophiaAttached ? 80 : 190;
      p.vy = Math.max(-waterSpeedLimit, Math.min(waterSpeedLimit, p.vy));
    }

    // Move & Collide X
    if (
      p.slideEndX !== undefined && p.slideTimer <= 0 && p.onGround &&
      !hasMegaManSlideCeiling(state, p)
    ) {
      endMegaManSlide(p);
      p.vx = 0;
    }
    if (p.slideEndX !== undefined && p.slideDirection !== undefined && p.vx !== 0) {
      // A wall collision sets vx to zero; Flash keeps that stopped slide until
      // an explicit direction change or the low ceiling clears.
      p.vx = p.slideDirection * 300;
    }
    const prevX = p.x;
    p.x += p.vx * dt;
    const halfW = p.width / 2;
    const getCollisionBounds = () => getHeroCollisionBounds(p);
    const xBounds = getCollisionBounds();
    const topRow = Math.floor((xBounds.top + 3) / TILE_SIZE);
    const botRow = Math.floor((xBounds.bottom - 3) / TILE_SIZE);
    let sophiaAttachedDuringXCollision = false;

    p.wallClinging = false;
    if (p.vx > 0) {
      const rightCol = Math.floor(xBounds.right / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, rightCol, r)) {
          p.x -= xBounds.right - rightCol * TILE_SIZE + 0.01;
          const ground = {
            left: rightCol * TILE_SIZE, top: r * TILE_SIZE,
            right: (rightCol + 1) * TILE_SIZE, bottom: (r + 1) * TILE_SIZE,
          };
          const wallJumpImpact = p.type === 'sophia' && p.jumpRise &&
            p.sophiaJumpTargetX !== undefined &&
            getSophiaGeometry(p).orientation === 'left-wall';
          const adjacentGround = getSophiaVisibleGridGround(state, {
            x: (rightCol - 1) * TILE_SIZE, y: r * TILE_SIZE,
          });
          const attachedToWall = wallJumpImpact && !adjacentGround &&
            attachSophiaToSurfaceImmediately(p, 'right-wall', ground);
          const ceilingJumpTransition = !attachedToWall &&
            tryStartSophiaCeilingJumpWallTransition(p, 'right-wall', ground);
          if (attachedToWall || ceilingJumpTransition) {
            p.sophiaJumpTargetX = undefined;
            sophiaAttachedDuringXCollision = true;
          } else {
            p.vx = 0;
          }
          if (p.type === 'ryu' && !p.onGround && input.right) {
            p.wallClinging = true;
            p.wallSide = 1;
            p.vy = Math.min(p.vy, 60);
          }
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(xBounds.left / TILE_SIZE);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidAt(state, leftCol, r)) {
          p.x += (leftCol + 1) * TILE_SIZE - xBounds.left + 0.01;
          const ground = {
            left: leftCol * TILE_SIZE, top: r * TILE_SIZE,
            right: (leftCol + 1) * TILE_SIZE, bottom: (r + 1) * TILE_SIZE,
          };
          const wallJumpImpact = p.type === 'sophia' && p.jumpRise &&
            p.sophiaJumpTargetX !== undefined &&
            getSophiaGeometry(p).orientation === 'right-wall';
          const adjacentGround = getSophiaVisibleGridGround(state, {
            x: (leftCol + 1) * TILE_SIZE, y: r * TILE_SIZE,
          });
          const attachedToWall = wallJumpImpact && !adjacentGround &&
            attachSophiaToSurfaceImmediately(p, 'left-wall', ground);
          const ceilingJumpTransition = !attachedToWall &&
            tryStartSophiaCeilingJumpWallTransition(p, 'left-wall', ground);
          if (attachedToWall || ceilingJumpTransition) {
            p.sophiaJumpTargetX = undefined;
          } else {
            p.vx = 0;
          }
          if (p.type === 'ryu' && !p.onGround && input.left) {
            p.wallClinging = true;
            p.wallSide = -1;
            p.vy = Math.min(p.vy, 60);
          }
          break;
        }
      }
    }

    if (p.slideEndX !== undefined && p.slideDirection !== undefined) {
      // MegaManBase.checkState() uses strict nx > slideEndX / nx < slideEndX.
      // Reaching the exact coordinate is not enough; the source exits only after crossing it.
      const reachedSlideEnd = p.slideDirection > 0
        ? p.x > p.slideEndX
        : p.x < p.slideEndX;
      const ceilingAboveSlide = hasMegaManSlideCeiling(state, p);
      if (reachedSlideEnd && ceilingAboveSlide) p.slideCeilingExtended = true;
      if ((reachedSlideEnd || p.vx === 0 || p.slideStopPending) && !ceilingAboveSlide) {
        endMegaManSlide(p);
        p.vx = 0;
      } else {
        // The original keeps ST_SLIDE past slideEndX while overhead clearance is blocked.
        p.slideTimer = Math.max(dt, Math.abs(p.slideEndX - p.x) / 300);
      }
    }

    // Sophia.groundOnSide() also receives side hits against Platform objects.
    // The old port only tested solid map tiles above, so a wall-jumping Sophia
    // passed through a moving platform's side and retained an airborne wall pose.
    if (
      !sophiaAttachedDuringXCollision && p.type === 'sophia' &&
      (getSophiaGeometry(p).orientation === 'left-wall' || getSophiaGeometry(p).orientation === 'right-wall') &&
      getSophiaGeometry(p).support === 'none' && !p.onGround && !p.sophiaHoverEngaged &&
      (!p.inWater || p.jumpRise) && !p.sophiaWallTransitionActive && p.vx !== 0
    ) {
      const geometry = getSophiaGeometry(p);
      const previousHitbox = getSophiaWorldHitbox(p, prevX, p.y);
      for (const platform of state.platforms) {
        const platformLeft = platform.x;
        const platformRight = platform.x + platform.width;
        const crossedSide = p.vx > 0
          ? previousHitbox.right <= platformLeft + 0.01 && xBounds.right >= platformLeft
          : previousHitbox.left >= platformRight - 0.01 && xBounds.left <= platformRight;
        const verticalOverlap = xBounds.bottom > platform.y && xBounds.top < platform.y + platform.height;
        if (!crossedSide || !verticalOverlap) continue;

        const centerY = (Math.max(xBounds.top, platform.y) + Math.min(xBounds.bottom, platform.y + platform.height)) / 2;
        const adjacentX = p.vx > 0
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
        if (!attachSophiaToSurfaceImmediately(p, target, ground, {
          id: platform.id, x: platform.x, y: platform.y,
        })) continue;

        // Platform.setCharOnPlat() is part of activateAttachToWall()'s
        // successful side-contact path in the original.
        if (platform.platformType === 'StepFall' || platform.platformType === 'StepConstantRight') {
          platform.triggered = true;
        } else if (platform.platformType === 'Pully') {
          platform.charOnPlatform = true;
        }
        p.sophiaJumpTargetX = undefined;
        evaluateSophiaSurfaceMovement(state, p, input, true, true, geometry.orientation);
        applySophiaImmediateAttachLanding(p);
        sophiaAttachedDuringXCollision = true;
        break;
      }
    }

    // Match Level.SCREEN_UNWALKABLE_BUFFER: preserve the original 6px
    // invisible wall at both global stage boundaries.
    const worldBounds = getCollisionBounds();
    if (worldBounds.left <= SCREEN_UNWALKABLE_BUFFER) {
      p.x += SCREEN_UNWALKABLE_BUFFER - worldBounds.left;
      if (p.vx < 0) p.vx = 0;
    }
    if (worldBounds.right >= state.worldWidth - SCREEN_UNWALKABLE_BUFFER) {
      p.x -= worldBounds.right - (state.worldWidth - SCREEN_UNWALKABLE_BUFFER);
      if (p.vx > 0) p.vx = 0;
    }
    // A new surface attach/transition has already positioned the rotated HRect.
    // Do not run the old orientation's vertical collision pass on that pose.
    if (sophiaAttachedDuringXCollision) return;
    if (
      p.type === 'sophia' && p.jumpRise && p.sophiaJumpTargetX !== undefined &&
      (getSophiaGeometry(p).orientation === 'left-wall' || getSophiaGeometry(p).orientation === 'right-wall')
    ) {
      const reached = p.sophiaJumpTargetX > prevX
        ? p.x >= p.sophiaJumpTargetX
        : p.x <= p.sophiaJumpTargetX;
      if (reached) {
        p.x = p.sophiaJumpTargetX;
        detachSophiaFromSurface(p, { onGround: false, preserveJump: true });
        p.jumpRise = false;
        p.sophiaJumpTargetX = undefined;
      }
    }
    void prevX;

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
      const reachedCutApex = Boolean(p.jumpReleased && p.jumpMinY !== undefined && p.y <= p.jumpMinY);
      if (reachedFullApex || reachedCutApex) {
        p.y = reachedCutApex ? p.jumpMinY! : p.jumpTargetY;
        // Match MarioBase: defyGrav ends at the predicted position, without
        // allowing one extra upward integration step after the apex clamp.
        p.jumpRise = false;
      }
    }
    // Sophia.checkState(): once the fixed jump segment ends, vertical friction
    // depends on whether Jump was released. FY_DEF is used after release;
    // a held button uses the gentler FY_HOLD_JMP multiplier.
    if (
      p.type === 'sophia' && !p.inWater && !p.sophiaHovering && !p.jumpRise && !p.climbingVine &&
      getSophiaGeometry(p).orientation === 'floor' && p.vy < 0
    ) {
      p.vy *= Math.pow(p.sophiaJumpReleased ? 1e-11 : 0.5, dt);
    }
    // MarioBase keeps frictionY active while the released jump is still rising.
    // Apply it continuously; applying it only once creates a velocity mismatch.
    if (p.type !== 'sophia' && p.jumpReleased && !p.jumpRise && p.vy < 0) {
      p.vy *= Math.pow(meta.jumpCutFriction ?? 0.000001, dt);
    }
    p.onGround = false;
    if (!sophiaAttachedPlatform) p.onPlatform = false;
    if (!sophiaAttachedPlatform) {
      for (const platform of state.platforms) {
        if (platform.platformType === 'Pully') platform.charOnPlatform = false;
      }
    }

    const yBounds = getCollisionBounds();
    const leftCol = Math.floor((yBounds.left + 2) / TILE_SIZE);
    const rightCol = Math.floor((yBounds.right - 2) / TILE_SIZE);

    if (sophiaWallAttached && getSophiaGeometry(p).vertical) {
      // On a wall, vertical motion is tangential. Test the rotated HRect's
      // leading edge instead of treating p.y as a floor-anchored bottom.
      if (p.vy >= 0) {
        // Sophia.groundBelow() resolves a vertical chassis against platform tops
        // at half the main HRect width. The generic floor landing path is skipped
        // while attached to a side wall, so reproduce that platform contact here.
        const platform = state.platforms.find(plat =>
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
          if (platform.platformType === 'StepFall' || platform.platformType === 'StepConstantRight') {
            platform.triggered = true;
          } else if (platform.platformType === 'Pully') {
            platform.charOnPlatform = true;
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
            p.y = decision.snapY ?? (p.y - yBounds.bottom + contactRow * TILE_SIZE);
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
            p.y = decision.snapY ?? (p.y + (contactRow + 1) * TILE_SIZE - yBounds.top);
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
      // Ceiling attachment constrains the normal axis except during its original downward jump.
      if (!p.jumpRise) p.vy = 0;
      p.onGround = false;
      if (!sophiaAttachedPlatform) p.onPlatform = false;
    } else if (p.vy >= 0) {
      const ceilingJump = p.type === 'sophia' && p.jumpRise &&
        p.jumpTargetY !== undefined &&
        getSophiaGeometry(p).orientation === 'ceiling';
      const footRow = ceilingJump
        ? Math.floor((yBounds.bottom + 0.01) / TILE_SIZE)
        : Math.floor(p.y / TILE_SIZE);
      const firstFootRow = ceilingJump || p.type === 'sophia'
        ? footRow
        : Math.max(0, Math.floor(prevY / TILE_SIZE));
      const lastFootRow = Math.min(state.rows - 1, footRow);
      for (let row = firstFootRow; row <= lastFootRow && !p.onGround; row++) {
        for (let c = leftCol; c <= rightCol; c++) {
          if (!isSolidAt(state, c, row)) continue;
          if (ceilingJump) p.y += row * TILE_SIZE - yBounds.bottom;
          else p.y = row * TILE_SIZE;
          p.vy = 0;
          p.onGround = true;
          break;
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
            p.standingPlatformId = plat.id;
            p.standingPlatformX = plat.x;
            p.standingPlatformY = plat.y;
            if (plat.platformType === 'StepFall') {
              plat.triggered = true;
            } else if (plat.platformType === 'StepConstantRight') {
              plat.triggered = true;
            } else if (plat.platformType === 'Pully') {
              plat.charOnPlatform = true;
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
        ceilingJump && p.onGround && !p.onPlatform &&
        getSophiaGeometry(p).orientation === 'ceiling'
      ) {
        // Sophia.jump() ends its ceiling jump when the vehicle contacts the
        // first solid surface below it. The original then resolves the normal
        // floor state; retaining jumpRise/jumpTargetY leaves the fixed jump
        // segment alive with vy=0 and can make Sophia appear to climb in air.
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
        if (isSolidAt(state, c, headRow) || tile.hidden) candidates.push(c);
      }

      // AS3 corner rounding nudge (up to CORNER_ROUNDING_AMOUNT px) when grazing outer edge of a single ceiling block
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
          const horizontalOverlap = hitbox.right > platform.x && hitbox.left < platform.x + platform.width;
          if (!horizontalOverlap || previousHead < platformBottom || currentHead > platformBottom) continue;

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
              { left: platform.x, top: platform.y, right: platform.x + platform.width, bottom: platformBottom },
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
          Math.abs(best * TILE_SIZE + TILE_SIZE / 2 - p.x) ? candidate : best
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
              left: point.x, top: point.y,
              right: point.x + TILE_SIZE, bottom: point.y + TILE_SIZE,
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
          // On a side wall this is tangential contact, not a cannon headbutt.
          p.vy = 0;
        } else {
          // Character.groundAbove() uses CIELING_DISPLACE = 100 in the original.
          // A tiny value makes the post-headbutt fall look like reduced gravity.
          p.vy = 100;
          p.jumpRise = false;
          p.jumpTargetY = undefined;
          p.jumpMinY = undefined;
          p.jumpReleased = false;
          const canBreak = canBreakBricksOnHeadHit(
            p,
            Boolean(state.activeCheats?.alwaysBreakBricks)
          );
          if (p.type === 'sophia') {
            for (const c of candidates) {
              hitBlockFromBelow(state, c, headRow, canBreak);
            }
          } else {
            // Single horizontally closest block to player center (matching AS3 single-block headbutt)
            let bestCol = candidates[0];
            let bestDist = Math.abs((bestCol * TILE_SIZE + TILE_SIZE / 2) - p.x);
            for (let i = 1; i < candidates.length; i++) {
              const c = candidates[i];
              const dist = Math.abs((c * TILE_SIZE + TILE_SIZE / 2) - p.x);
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

    // groundBelow() on original Sophia side walls stops tangential motion but
    // does not convert that contact into a floor landing.
    if (
      p.type === 'sophia' &&
      sophiaGeometry?.vertical &&
      sophiaGeometry.support !== 'none' &&
      p.onGround &&
      !p.onPlatform
    ) {
      p.onGround = false;
    }

    // Water top ceiling clamp (can't jump out of water world ceiling)
    if (p.inWater && p.y - p.height < TILE_SIZE * 1.5) {
      p.y = TILE_SIZE * 1.5 + p.height;
      if (p.vy < 0) p.vy = 0;
    }

    // SpringRed queues Characters until its brownEnd frame (4 ticks at 20fps).
    for (const spr of state.springs) {
      if (spr.pendingPlayerVx !== undefined) {
        if (isJustPressed(input, prevInput, 'jump')) p.springBoost = true;
        spr.compressTimer = Math.max(0, spr.compressTimer - dt);
        p.x = spr.pendingPlayerX ?? p.x;
        p.y = spr.y - spr.height;
        p.vx = 0;
        p.vy = 0;
        p.onGround = false;
        p.onPlatform = false;

        if (spr.compressTimer <= 0) {
          p.vx = spr.pendingPlayerVx;
          const springLaunchPower = p.springBoost
            ? spr.kind === 'red' ? 1000 : ({
                mario: 2750, luigi: 2750, megaman: 3000, bass: 3000,
                bill: 2150, link: 2750, ryu: 2750, samus: 1750,
                simon: 4250, sophia: 3500,
              } as const)[p.type]
            : 500;
          p.vy = -springLaunchPower;
          if (p.type === 'ryu' && p.attackTimer <= 0) {
            p.ryuSpringFlipTimer = 0.4;
            p.ryuSpringFlipActive = true;
            p.ryuSpringFlipElapsed = 0;
          }
          if (p.type === 'simon' && spr.kind === 'green') p.launchedFromGreenSpring = true;
          p.springBoost = false;
          p.jumpBufferTimer = 0;
          p.onGround = false;
          p.onPlatform = false;
          p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
          p.coyoteTimer = 0;
          p.jumpRise = false;
          p.jumpTargetY = undefined;
          p.jumpMinY = undefined;
          p.jumpReleased = false;
          spr.pendingPlayerVx = undefined;
          spr.pendingPlayerX = undefined;
        }
        continue;
      }

      const bounds = getHeroCollisionBounds(p);
      const touchesSpring = aabbOverlap(
        bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top,
        spr.x - spr.width / 2, spr.y - spr.height - 32, spr.width, spr.height
      );
      if (
        touchesSpring &&
        p.vy >= 0 &&
        (p.type !== 'sophia' || getSophiaGeometry(p).orientation === 'floor')
      ) {
        spr.pendingPlayerVx = p.vx;
        spr.pendingPlayerX = p.x;
        spr.compressTimer = 0.2;
        p.y = spr.y - spr.height;
        p.vx = 0;
        p.vy = 0;
        p.onGround = false;
        p.onPlatform = false;
        soundManager.playSound('spring');
      }
    }
    // Level.checkCrossSmallGap() runs after collision resolution and before
    // MegaManBase transitions out of ST_SLIDE. Its source gate is lastOnGround
    // plus canCrossSmallGaps, represented here by wasGrounded and slideEndX.
    if (
      wasGrounded &&
      !p.onGround &&
      !p.onPlatform &&
      p.vy >= 0 &&
      (p.type === 'megaman' || p.type === 'bass')
    ) {
      const smallGapSupportY = getMegaManSmallGapSupportY(state, p);
      if (smallGapSupportY !== undefined) {
        const currentColumn = Math.floor(p.x / TILE_SIZE) * TILE_SIZE;
        const rightGapSpring = getMegaManSmallGapRedSpring(
          state,
          currentColumn + TILE_SIZE,
          smallGapSupportY
        );
        if (rightGapSpring) {
          // groundBelow(SpringRed) queues the character for its spring launch;
          // unlike ordinary Ground, it deliberately does not set onGround.
          rightGapSpring.pendingPlayerVx = p.vx;
          rightGapSpring.pendingPlayerX = p.x;
          rightGapSpring.compressTimer = 0.2;
          p.y = rightGapSpring.y - rightGapSpring.height;
          p.vx = 0;
          p.vy = 0;
          p.onGround = false;
          p.onPlatform = false;
          soundManager.playSound('spring');
        } else {
          p.y = smallGapSupportY;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }

    // Walking off a ledge does not grant a fresh jump. Keep only explicit
    // extra-air-jump charges (e.g. character abilities/powerups).
    if (wasGrounded && !p.onGround && !p.onPlatform && p.vy >= 0) {
      p.jumpsRemaining = Math.max(0, p.maxJumps - 1);
      p.coyoteTimer = 0;
      if ((p.type === 'megaman' || p.type === 'bass') && p.slideEndX !== undefined) {
        // MegaManBase.checkState() first moves the falling slide below any
        // nearby Ground object overlapping its clearance band, then enters ST_JUMP.
        const overheadGroundBottom = getMegaManSlideOverheadGroundBottom(state, p);
        if (overheadGroundBottom !== undefined) {
          const slideBounds = getHeroCollisionBounds(p);
          p.y = overheadGroundBottom + slideBounds.bottom - slideBounds.top;
        }
        // setState() calls endSlide() and removes the Charge Kick graphic.
        endMegaManSlide(p);
      }
    }

    if (
      (p.type === 'megaman' || p.type === 'bass') && !wasGrounded &&
      (p.onGround || p.onPlatform) && (p.stopWhileShootingTimer ?? 0) > 0
    ) p.vx = 0;

    if (p.type === 'bill' && (p.onGround || p.onPlatform)) p.billJumped = false;

    if (p.type === 'sophia' && !wasGrounded && (p.onGround || p.onPlatform)) {
      // Sophia.landOnGround() immediately deactivates hover and starts a
      // one-shot BASE_JUMP_BOUNCE_Y pose for 60ms.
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
    }

    // SophiaWheel is advanced by its own speed-dependent GameLoopTimer.
    if (p.type === 'sophia') {
      const geometry = getSophiaGeometry(p);
      const wheelSpeed = geometry.vertical ? Math.abs(p.vy) : Math.abs(p.vx);
      const classicMode = state.settingsSnapshot?.powerupMode === 'classic';
      const waterReset = p.inWater && (classicMode || !p.jumpRise);
      const onSophiaSurface = p.onGround || p.onPlatform || geometry.support !== 'none';
      const movingOnSurface = onSophiaSurface && wheelSpeed > 0;
      // In Sophia.checkState(), airborne wheels follow held tangential buttons,
      // not residual inertia. On a surface, velocity controls the animation.
      const airborneWheelInput = directionalInput.left !== directionalInput.right;
      const shouldAnimateWheels = shouldAnimateSophiaWheels(
        onSophiaSurface, wheelSpeed, airborneWheelInput, p.sophiaHoverEngaged === true
      );
      const canBounceBase = !p.sophiaHovering && (p.sophiaLandingBounceTimer ?? 0) <= 0;
      if (movingOnSurface && canBounceBase) p.sophiaBaseBounceActive = true;
      const aimProgress = p.sophiaAimUpProgress ?? (p.aimY < 0 ? 1 : 0);
      const baseOffset = p.sophiaBaseBounceOffsetY ?? 0;
      const atBouncePose = baseOffset === 2 &&
        (aimProgress === 0 || (aimProgress === 1 && directionalInput.up));

      // Airborne checkState() stops BASE_VERT_TMR. On a stationary surface,
      // it stops only when the base is already at its bounce coordinate; from
      // neutral it allows one last timer event before stopping on the next tick.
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
        // Airborne land wheels always tick at 45ms; surface speed selects
        // 100/70/45ms. Water's airborne wheel has its own 60/30ms cadence.
        const delay = onSophiaSurface
          ? getSophiaWheelFrameDelay(wheelSpeed)
          : p.inWater ? getSophiaWheelFrameDelay(wheelSpeed, waterReset) : 0.045;
        const elapsed = (p.sophiaWheelTimer ?? 0) + dt;
        const steps = Math.floor(elapsed / delay);
        if (steps > 0) {
          const frameCount = waterReset && !onSophiaSurface ? 2 : 4;
          p.walkFrame = (p.walkFrame + steps) % frameCount;
        }
        p.sophiaWheelTimer = elapsed - steps * delay;
      } else {
        // stopWheelAnimation() freezes the current MovieClip frame; it does
        // not rewind. In particular, release input in mid-air must freeze it.
        p.sophiaWheelTimer = 0;
      }
    } else if (p.onGround && Math.abs(p.vx) > 15) {
      p.animTimer += dt * (Math.abs(p.vx) / 140);
      p.walkFrame = Math.floor(p.animTimer * 6) % 4;
    } else {
      p.walkFrame = 0;
    }
  }

  // Check Lava Hazard
  const feetCol = Math.floor(p.x / TILE_SIZE);
  const feetRow = Math.floor((p.y - 4) / TILE_SIZE);
  if (state.tiles[feetRow]?.[feetCol]?.kind === 'lava' && !state.activeCheats?.invincible) {
    damagePlayer(state, p.x, true);
    return;
  }

  // Check Bottom Pit / PitTransfer
  if (p.y - p.height > state.worldHeight + 24) {
    const pit = state.teleporters.find((tp) => tp.kind === 'pitStart');
    const pitEnd = pit ? state.teleporters.find((tp) => tp.kind === 'pitEnd' && tp.number === pit.number) : undefined;
    if (pitEnd) {
      p.x = pitEnd.col * TILE_SIZE + TILE_SIZE / 2;
      p.y = (pitEnd.row + 1) * TILE_SIZE;
      p.vy = 0;
      soundManager.playSound('pipe');
    } else {
      damagePlayer(state, p.x, true, true);
      return;
    }
  }

  // Sophia.enterPipeVert()/enterPipeHorz() reject pipe entry while attached
  // to a wall/ceiling or while the wall-transition animation is active.
  const sophiaCanEnterPipe = p.type !== 'sophia' || (
    getSophiaGeometry(p).orientation === 'floor' && !p.sophiaWallTransitionActive
  );
  // Check Pipe Warps
  for (const warp of state.pipeWarps) {
    if (warp.isExitOnly) continue;
    const wx = warp.col * TILE_SIZE;
    const wy = warp.row * TILE_SIZE;
    if (warp.dir === 'down' && input.down && p.onGround && sophiaCanEnterPipe) {
      if (Math.abs(p.x - (wx + TILE_SIZE)) < 22 && Math.abs(p.y - wy) < 10) {
        if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
        if (p.type === 'sophia') {
          // Sophia.enterPipeVert() stops the wheel animation and calls
          // setUpWheelsForLand(); do not carry the 60ms hoverTrans pose into the pipe.
          p.sophiaHoverExitTimer = 0;
          p.sophiaHoverTransitionTimer = 0;
          p.sophiaWheelTimer = 0;
          p.walkFrame = 0;
        }
        p.pipeState = { phase: 'enter', dir: 'down', timer: 0.45, dest: warp.dest, number: warp.number };
        soundManager.playSound('pipe');
        return;
      }
    } else if (warp.dir === 'right' && input.right && p.onGround && sophiaCanEnterPipe) {
      if (Math.abs(p.x + p.width / 2 - wx) < 16 && Math.abs(p.y - (wy + TILE_SIZE)) < 18) {
        if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
        p.pipeState = { phase: 'enter', dir: 'right', timer: 0.45, dest: warp.dest, number: warp.number };
        soundManager.playSound('pipe');
        return;
      }
    }
  }

  // Check Same-Area Teleporters
  for (const tp of state.teleporters) {
    if (tp.kind === 'start' || tp.kind === 'startOne') {
      const tx = tp.col * TILE_SIZE;
      const ty = tp.row * TILE_SIZE;
      if ((() => { const bounds = getHeroCollisionBounds(p); return aabbOverlap(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top, tx, ty, TILE_SIZE, TILE_SIZE); })()) {
        const dest = state.teleporters.find((d) => d.kind === 'end' && d.number === tp.number);
        if (dest) {
          p.x = dest.col * TILE_SIZE + TILE_SIZE / 2;
          p.y = (dest.row + 1) * TILE_SIZE;
          p.vx = 0;
          p.vy = 0;
          // Character.teleport() forces a camera recenter even when left-scrolling is disabled.
          state.cameraForceShiftToPlayer = true;
          soundManager.playSound('pipe');
          break;
        }
      }
    }
  }

  // Check Halfway Checkpoint
  if (state.checkpoint && !state.checkpoint.reached) {
    if (p.x >= state.checkpoint.col * TILE_SIZE) {
      state.checkpoint.reached = true;
      soundManager.playSound('checkpoint');
      spawnStarBurst(state, state.checkpoint.col * TILE_SIZE + 16, state.checkpoint.row * TILE_SIZE, '#4ADE80');
      spawnScoreEffect(state, p.x, p.y - p.height - 14, 500, 'CHECKPOINT');
    }
  }

  // Check Flagpole Goal
  if (state.flagpole && !state.flagpole.triggered) {
    // The original flag trigger is 12px wide. Test the actual character
    // HRect, not its registration point; Sophia can touch it before her center.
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
      const playerMidY = (playerBounds.top + playerBounds.bottom) / 2;
      const ratio = Math.max(
        0,
        Math.min(1, (state.flagpole.bottomY - playerMidY) / Math.max(1, state.flagpole.bottomY - state.flagpole.topY))
      );
      const bonus = findGoalBonus(ratio);
      spawnScoreEffect(state, state.flagpole.x, playerMidY, bonus);
      soundManager.stopBgm();
      soundManager.playSound('flagpole');
      p.vx = 0;
      p.vy = 0;
      // Sophia.slideDownFlagPole() resets the vehicle once, at pole contact.
      if (p.type === 'sophia') {
        const wasHoverEngaged = p.sophiaHovering || p.sophiaHoverEngaged;
        deactivateSophiaHover(p);
        // The original immediately calls setUpWheelsForLand() after
        // deactivateHoverMode(), replacing hoverTrans rather than displaying it.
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
      // FlagPole.rcvFlag() initializes the flag at the pole top when the level loads.
      // Touching the pole activates that existing flag; it does not reposition it.
      if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
      p.goalState = { phase: 'sliding', timer: 0, flagY: state.flagpole.flagY };
      return;
    }
  }

  // Check Bowser Axe Goal
  if (state.axe && !state.axe.triggered) {
    if (Math.abs(p.x - state.axe.x) < 26 && Math.abs(p.y - state.axe.y) < 38) {
      state.axe.triggered = true;
      state.axe.triggeredAt = state.elapsedTime;
      soundManager.stopAllLoops();
      if (p.type === 'megaman' || p.type === 'bass') endMegaManSlide(p);
      const hasActiveBowser = state.enemies.some((enemy) => enemy.kind === 'bowser' && enemy.state !== 'dead' && enemy.state !== 'squished');
      p.goalState = {
        phase: hasActiveBowser ? 'bridge_break' : 'walking',
        timer: 0,
        flagY: 0,
        winMusicTrack: 'winCastle',
      };
      soundManager.setBgm('winCastle', false, state);
      spawnExplosion(state, state.axe.x, state.axe.y - 16, '#FACC15');
      const bridgeTiles: Array<{ row: number; col: number }> = [];
      for (let c = state.cols - 1; hasActiveBowser && c >= 0; c--) {
        for (let r = 0; r < state.rows; r++) {
          if (state.tiles[r][c]?.kind === 'bridge') {
            bridgeTiles.push({ row: r, col: c });
          }
        }
      }
      state.bridgeCollapse = bridgeTiles.length > 0 ? { tiles: bridgeTiles, timer: 0.075 } : undefined;
      if (bridgeTiles.length > 0) {
        const bowser = state.enemies.find((enemy) => enemy.kind === 'bowser' && enemy.state !== 'dead' && enemy.state !== 'squished');
        if (bowser) {
          bowser.bowserBridgePhase = 'breaking';
          bowser.bowserBridgeFrame = 'fallStart';
          bowser.vx = 0;
          bowser.vy = 0;
          bowser.gravityAffected = false;
        }
      }
      p.vx = 0;
      p.vy = 0;
      return;
    }
  }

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
  const attachedToOppositeWall = !detachedFromCeiling && resolveSophiaSideContact(state, p, input);
  // Original groundBelow() returns immediately after releasing a platform and
  // snapping a vertical Sophia to solid ground. checkState() reevaluates wall
  // support on the next frame; doing it here would collapse that frame ordering.
  if (!detachedFromCeiling && !attachedToOppositeWall && !sophiaPlatformReleasedByGround) {
    evaluateSophiaSurfaceMovement(state, p, input);
  }
  // Character landing ends the original Ryu flip loop and Simon spring override.
  if (p.onGround || p.onPlatform) {
    if (p.type === 'simon') p.launchedFromGreenSpring = false;
    if (p.type === 'ryu') {
      p.ryuSpringFlipActive = false;
      p.ryuSpringFlipElapsed = undefined;
    }
  }
  updateFireBars(state, dt);
  hitChargeKickGroundBlocks(state, p);
  tryPickUpSuperArmBrick(state, p, input.attack, input.special);
}
