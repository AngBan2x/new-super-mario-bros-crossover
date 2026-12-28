/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HeroEntity } from '../types';

/** The original HUD shows ammunition for the currently selected Sophia weapon only. */
export function getSophiaSelectedAmmo(player: HeroEntity): number | undefined {
  if (player.type !== 'sophia') return undefined;
  if (player.subWeapon === 'sophia_missile') return player.sophiaMissileAmmo ?? 0;
  if (player.subWeapon === 'homing_missile') return player.sophiaHomingMissileAmmo ?? 0;
  return undefined;
}

/** Original Sophia WHEEL_TMR delays, selected from tangential speed. */
export function getSophiaWheelFrameDelay(speed: number, inWater = false): number {
  const magnitude = Math.abs(speed);
  if (inWater) return magnitude <= 130 ? 0.06 : 0.03;
  if (magnitude < 40) return 0.1;
  if (magnitude < 120) return 0.07;
  return 0.045;
}

/** Ground wheels follow residual speed; airborne wheels follow held tangential input. */
export function shouldAdvanceSophiaBaseBounce(aimUpProgress: number): boolean {
  // Sophia.baseVertTmrHandler() only changes the chassis at exact BASE_DEF_Y
  // or BASE_UP_DEF_Y; intermediate MOVE_PARTS_TMR poses are left untouched.
  return aimUpProgress === 0 || aimUpProgress === 1;
}

export function shouldAnimateSophiaWheels(
  onSurface: boolean,
  tangentialSpeed: number,
  hasSingleTangentialInput: boolean,
  hoverEngaged: boolean
): boolean {
  // Sophia.as inherits Character.vxMin/vyMin = 5; residual sub-threshold
  // drift is treated as stopped and must not keep the wheel clips running.
  return onSurface ? tangentialSpeed >= 5 : hasSingleTangentialInput && !hoverEngaged;
}

/** Character.flash() cycles ten PowerUp palette rows at ANIM_FAST_TMR (30Hz). */
export function getSophiaDamagePaletteColumn(elapsedDamageTime: number): number {
  const ticks = Math.floor(Math.max(0, elapsedDamageTime) * 30 + 1e-8);
  return ticks === 0 ? 0 : (ticks % 10) + 1;
}

/** Return the zero-based manifest index for the original one-based Flash HUD frame. */
export function getSophiaHoverBarFrame(hoverFuel: number): number {
  return Math.max(0, Math.min(8, Math.floor(hoverFuel)));
}

/** Back-wheel phase from SophiaWheel.checkFrame(): copy the front label, then rewind one frame. */
export function getSophiaBackWheelFrame(frontFrame: string): string {
  const previousFrame: Record<string, string> = {
    start: 'roll-4',
    'roll-1': 'start',
    'roll-3': 'roll-1',
    'roll-4': 'roll-3',
  };
  return previousFrame[frontFrame] ?? frontFrame;
}

export interface SophiaRenderPose {
  baseFrame: string;
  frontWheelFrame: string;
  backWheelFrame: string;
  syncBackWheelFrame: boolean;
  baseOffsetY: number;
  wheelOffsetY: number;
  frontWheelOffsetX: number;
  backWheelOffsetX: number;
}

/** Reproduce Sophia.as wheel labels and local offsets for the base and wheels. */
export function getSophiaRenderPose(
  player: HeroEntity,
  _elapsedTime: number,
  classicMode = false
): SophiaRenderPose {
  const wheelCycle = ['start', 'roll-1', 'roll-3', 'roll-4'] as const;
  // The airborne checkState() branch resets the base and wheels to water poses
  // in classic mode or after the fixed jump segment ends.
  const geometry = getSophiaGeometry(player);
  // checkState() applies the water reset only in its airborne branch. Surface
  // contacts keep responding to aim input and retain their land/climb offsets.
  const waterBaseReset = player.inWater && (classicMode || !player.jumpRise) &&
    !player.onGround && geometry.support === 'none';
  const aimUpProgress = player.sophiaAimUpProgress ?? (player.aimY < 0 ? 1 : 0);
  const aimPoseTransition = (player.sophiaAimPoseTimer ?? 0) > 0;
  // moveWheelsUp() sets BASE_VERT_OFS_FALL on descending floor jumps and
  // while attached to a climbable wall/ceiling; it is not a universal +2px.
  const fallingOffset = !waterBaseReset && aimUpProgress === 0 && (
    (geometry.orientation === 'floor' && !player.onGround && player.vy >= 0) ||
    (geometry.support !== 'none' && geometry.support !== 'floor')
  ) ? 2 : 0;
  const transientBounceOffset =
    (player.sophiaJumpStartTimer ?? 0) > 0 || (player.sophiaLandingBounceTimer ?? 0) > 0 ||
    player.sophiaLandingBouncePose === true
      ? 4
      : geometry.support !== 'none' ? (player.sophiaBaseBounceOffsetY ?? 0) : 0;
  const chassisOffsetY = waterBaseReset ? 0 :
    -12 * aimUpProgress + fallingOffset + transientBounceOffset;
  let baseFrame = waterBaseReset ? 'horz'
    : aimPoseTransition || aimUpProgress > 0 && aimUpProgress < 1 ? 'diag'
      : aimUpProgress >= 1 ? 'up' : 'horz';
  if (!waterBaseReset && !aimPoseTransition && aimUpProgress === 0 && (player.sophiaTurnTimer ?? 0) > 0) {
    // Sophia.pressLftBtn()/pressRhtBtn() start the timer in any pose, but
    // set sophiaBase.stopAnim=true outside horz/turnStart/turn-2. The base
    // must therefore stay on its current pose throughout the diag return.
    baseFrame = (player.sophiaTurnTimer ?? 0) > 0.06 ? 'turnStart' : 'turn-2';
  }

  if (player.sophiaHovering) {
    const wheelFrame = (player.sophiaHoverTransitionTimer ?? 0) > 0
      ? 'hoverTrans'
      : player.sophiaHoverFlameFrame === 'small' ? 'hoverSmallFlame' : 'hoverBigFlame';
    return {
      baseFrame,
      frontWheelFrame: wheelFrame,
      backWheelFrame: wheelFrame,
      syncBackWheelFrame: false,
      baseOffsetY: chassisOffsetY,
      wheelOffsetY: 0,
      frontWheelOffsetX: 0,
      backWheelOffsetX: 0,
    };
  }

  // deactivateHoverMode() holds both wheels on hoverTrans for 60ms before
  // the wheel timer resumes its normal rolling frames.
  if ((player.sophiaHoverExitTimer ?? 0) > 0) {
    return {
      baseFrame,
      frontWheelFrame: 'hoverTrans',
      backWheelFrame: 'hoverTrans',
      syncBackWheelFrame: false,
      baseOffsetY: chassisOffsetY,
      wheelOffsetY: 0,
      frontWheelOffsetX: -6 * aimUpProgress,
      backWheelOffsetX: 6 * aimUpProgress,
    };
  }

  // relJmpBtn() stops both wheels on FL_WHEEL_HOVER; engagedHover remains
  // true until landing/deactivation, so the wheels do not return to the roll cycle.
  if (player.sophiaHoverEngaged) {
    return {
      baseFrame,
      frontWheelFrame: 'hover',
      backWheelFrame: 'hover',
      syncBackWheelFrame: false,
      baseOffsetY: chassisOffsetY,
      wheelOffsetY: 0,
      frontWheelOffsetX: 0,
      backWheelOffsetX: 0,
    };
  }

  if (waterBaseReset) {
    const waterFrame = (player.walkFrame % 2) + 1;
    return {
      baseFrame,
      frontWheelFrame: 'start',
      backWheelFrame: `water-${waterFrame}`,
      syncBackWheelFrame: false,
      baseOffsetY: 0,
      wheelOffsetY: 0,
      frontWheelOffsetX: 0,
      backWheelOffsetX: 0,
    };
  }

  const wheelFrame = wheelCycle[player.walkFrame % wheelCycle.length];
  return {
    baseFrame,
    frontWheelFrame: wheelFrame,
    backWheelFrame: wheelFrame,
    // SophiaWheel.checkFrame() positions the back wheel one frame behind the front.
    syncBackWheelFrame: true,
    baseOffsetY: chassisOffsetY,
    // Floor jumps raise the wheels at the apex; wall/ceiling jumps keep them
    // down because Sophia.checkState() only calls moveWheelsUp() in ROT_WALL_BOT.
    wheelOffsetY: !waterBaseReset && !player.sophiaHovering && !player.onGround &&
      geometry.support === 'none' &&
      (geometry.orientation !== 'floor' || player.vy < 0) ? 8 : 0,
    // Sophia.movePartsTmrHandler() shifts the wheels inward by 6px in the up-aim pose.
    frontWheelOffsetX: -6 * aimUpProgress,
    backWheelOffsetX: 6 * aimUpProgress,
  };
}

export type SophiaOrientation = 'floor' | 'left-wall' | 'ceiling' | 'right-wall';
export type SophiaSupport = 'none' | SophiaOrientation;

/** Resolve the original normal impulse for a jump launched from a side wall. */
export function getSophiaWallJumpMotion(
  orientation: 'left-wall' | 'right-wall',
  x: number
): { vx: number; targetX: number } {
  const direction = orientation === 'left-wall' ? -1 : 1;
  // Sophia.jump() sets the normal impulse but deliberately preserves vy,
  // the velocity along the wall, for the 130px horizontal jump segment.
  return { vx: -400 * direction, targetX: x - 130 * direction };
}

export interface SophiaDirectionalInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface SophiaMappedInput extends SophiaDirectionalInput {
  movementDirection: -1 | 0 | 1;
  movementAxis: 'x' | 'y';
}

/** Resolve Sophia.as ROT_WALL_* directional remapping without mutating input state. */
export function mapSophiaDirectionalInput(
  input: SophiaDirectionalInput,
  orientation: SophiaOrientation
): SophiaMappedInput {
  let mapped: SophiaDirectionalInput;
  switch (orientation) {
    case 'left-wall':
      // Sophia.pressLftBtn -> sophiaDwnBtn; pressRhtBtn -> sophiaUpBtn.
      mapped = { up: input.right, down: input.left, left: input.up, right: input.down };
      break;
    case 'ceiling':
      mapped = { up: input.down, down: input.up, left: input.left, right: input.right };
      break;
    case 'right-wall':
      // Sophia.pressLftBtn -> sophiaUpBtn; pressRhtBtn -> sophiaDwnBtn.
      mapped = { up: input.left, down: input.right, left: input.up, right: input.down };
      break;
    default:
      mapped = { ...input };
      break;
  }

  const movementAxis = orientation === 'left-wall' || orientation === 'right-wall' ? 'y' : 'x';
  const movementDirection = (mapped.right ? 1 : 0) - (mapped.left ? 1 : 0);
  return {
    ...mapped,
    movementAxis,
    movementDirection: movementDirection as -1 | 0 | 1,
  };
}

/** Sophia.as movePlayer(): accelerate/friction on the surface tangent, then clamp to its speed cap. */
export function updateSophiaTangentialVelocity(
  velocity: number,
  input: Pick<SophiaDirectionalInput, 'left' | 'right'>,
  grounded: boolean,
  dt: number,
  maxSpeed: number,
  minimumSpeed = grounded ? 5 : 0
): number {
  let next = velocity;
  if (input.right && !input.left) {
    next += 800 * dt;
  } else if (input.left && !input.right) {
    next -= 800 * dt;
  } else if ((input.left && input.right) || (!input.left && !input.right && grounded)) {
    next *= Math.pow(0.001, dt);
  }
  next = Math.max(-maxSpeed, Math.min(maxSpeed, next));
  // AnimatedObject.updateLoc() applies vxMin/vyMin after acceleration,
  // regardless of held direction. vxMin=5 is always active; vyMin=5 only
  // while Sophia is attached to a vertical wall.
  if (minimumSpeed > 0 && Math.abs(next) < minimumSpeed) next = 0;
  return next;
}

/** Read geometry while keeping legacy Sophia entities on the default floor surface. */
export function getSophiaGeometry(player: HeroEntity): {
  orientation: SophiaOrientation;
  support: SophiaSupport;
  vertical: boolean;
  reverseScaleX: boolean;
  scaleX: 1 | -1;
} {
  const orientation = player.sophiaOrientation ?? 'floor';
  // A landing restores floor support even if a previous ceiling detach left
  // the explicit support marker at 'none' while Sophia was airborne.
  const support: SophiaSupport = orientation === 'floor' && (player.onGround || player.onPlatform)
    ? 'floor'
    : player.sophiaSupport ?? 'none';
  return {
    orientation,
    support,
    vertical: player.sophiaVertical ?? (orientation === 'left-wall' || orientation === 'right-wall'),
    reverseScaleX: player.sophiaReverseScaleX ?? false,
    scaleX: player.sophiaScaleX ?? player.facing,
  };
}


export interface SophiaRenderTransform {
  facing: 1 | -1;
  scaleX: 1 | -1;
  rotationDeg: 0 | 90 | 180 | -90;
}

/** Match Sophia's DisplayObject rotation and revScaleX independently of physics geometry. */
export function getSophiaRenderTransform(player: HeroEntity): SophiaRenderTransform {
  const geometry = getSophiaGeometry(player);
  const rotationDeg = geometry.orientation === 'left-wall' ? 90
    : geometry.orientation === 'ceiling' ? 180
      : geometry.orientation === 'right-wall' ? -90 : 0;
  return {
    facing: geometry.scaleX,
    scaleX: geometry.reverseScaleX ? -1 : 1,
    rotationDeg,
  };
}


export interface SophiaCannonAim {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
  originX: number;
  originY: number;
  facing: -1 | 1;
  vertical: boolean;
}

/** Transform Sophia's local cannon axis through surface rotation and revScaleX. */
export function getSophiaCannonAim(
  player: HeroEntity,
  input: SophiaDirectionalInput
): SophiaCannonAim {
  const geometry = getSophiaGeometry(player);
  // SophiaBullet.setDir() reads sophiaScaleX directly; reverseScaleX only flips the rendered base.
  const localFacing = geometry.scaleX;
  const dirNumVert = geometry.orientation === 'ceiling' ? -1 : 1;
  const dirNumHorz = geometry.orientation === 'left-wall' ? -1 : 1;
  // Sophia's button remapping is distinct from movement remapping:
  // pressRht aims up on the left wall, pressDwn on the ceiling, pressLft on the right wall.
  const aimUp = geometry.orientation === 'floor' ? input.up && !input.down
    : geometry.orientation === 'left-wall' ? input.right && !input.left
      : geometry.orientation === 'ceiling' ? input.down && !input.up
        : input.left && !input.right;

  let x: -1 | 0 | 1;
  let y: -1 | 0 | 1;
  let originX: number;
  let originY: number;
  if (!geometry.vertical) {
    if (aimUp) {
      x = 0;
      y = -dirNumVert as -1 | 1;
      originX = player.x - 8 * localFacing;
      originY = player.y - 50 * dirNumVert;
    } else {
      x = localFacing as -1 | 1;
      y = 0;
      originX = player.x + 12 * localFacing;
      originY = player.y - 25 * dirNumVert;
    }
  } else if (aimUp) {
    x = -dirNumHorz as -1 | 1;
    y = 0;
    originX = player.x - 50 * dirNumHorz;
    originY = player.y - 8 * localFacing;
  } else {
    x = 0;
    y = localFacing as -1 | 1;
    originX = player.x - 25 * dirNumHorz;
    originY = player.y + 12 * localFacing;
  }

  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
    originX,
    originY,
    facing: localFacing < 0 ? -1 : 1,
    vertical: x === 0,
  };
}
/** Match SophiaBullet.setDir() for every cannon projectile, not its velocity vector. */
export function getSophiaBulletRotation(
  player: HeroEntity,
  aim: SophiaCannonAim
): number | undefined {
  const geometry = getSophiaGeometry(player);
  const surfaceRotation = geometry.orientation === 'left-wall' ? 90
    : geometry.orientation === 'ceiling' ? 180
      : geometry.orientation === 'right-wall' ? -90 : 0;

  // On a side wall, the ordinary shot follows the vertical tangent and the
  // original rotates the clip by -rotation * dirNumHorz. Floor-level shots
  // along the horizontal tangent retain the clip's native orientation.
  if (geometry.vertical && aim.vertical) {
    const horizontalDirection = geometry.orientation === 'left-wall' ? -1 : 1;
    return -surfaceRotation * horizontalDirection;
  }
  if (!geometry.vertical && !aim.vertical) return undefined;

  // Up-aim shots (including the wall-normal equivalent) use the original
  // 270/90 facing rotation plus Sophia's current surface rotation.
  return (aim.facing > 0 ? 270 : 90) + surfaceRotation;
}

/** Triple Missiles keep their launch orientation while their spread curves. */
export function getSophiaTripleMissileRotation(
  player: HeroEntity,
  aim: SophiaCannonAim
): number | undefined {
  return getSophiaBulletRotation(player, aim);
}

/** Keep geometry fields synchronized when a surface transition completes. */
export function setSophiaGeometry(
  player: HeroEntity,
  orientation: SophiaOrientation,
  support: SophiaSupport,
  scaleX: 1 | -1 = player.sophiaScaleX ?? player.facing,
  reverseScaleX = player.sophiaReverseScaleX ?? false
): void {
  player.sophiaOrientation = orientation;
  player.sophiaSupport = support;
  player.sophiaVertical = orientation === 'left-wall' || orientation === 'right-wall';
  player.sophiaScaleX = scaleX;
  player.sophiaReverseScaleX = reverseScaleX;
}


/** Port of Sophia.checkState()'s screen-scroll offset easing. */
export function updateSophiaCameraOffset(player: HeroEntity, dt: number): void {
  if (
    player.type !== 'sophia' ||
    player.screenScrollPosOffset === undefined ||
    player.sophiaWallTransitionActive
  ) {
    return;
  }

  player.screenScrollPosOffset -= (player.screenScrollDist ?? 0) * 5 * dt;
  player.screenScrollPosOffset *= Math.pow(0.01, dt);
  player.screenScrollDist = player.screenScrollPosOffset;

  if (Math.abs(player.screenScrollPosOffset) < 0.5) {
    player.screenScrollPosOffset = undefined;
  }
}

/** Records a Sophia surface snap; detach paths replace any prior offset. */
export function recordSophiaSurfaceReposition(
  player: HeroEntity,
  nxStart: number,
  nx: number,
  accumulate = true
): number {
  const scrollDist = nxStart - nx;
  player.screenScrollDist = scrollDist;
  if (!accumulate || player.screenScrollPosOffset === undefined) {
    player.screenScrollPosOffset = scrollDist;
  } else {
    player.screenScrollPosOffset += scrollDist;
  }
  return scrollDist;
}

/** Starts the camera-offset part of Sophia's original 8/9-frame wall transfer. */
export function beginSophiaWallTransitionOffset(
  player: HeroEntity,
  nxStart: number,
  nx: number,
  wallTransEndNx: number,
  inverted: boolean
): { frameCount: number; scrollIncrement: number } {
  const frameCount = inverted ? 9 : 8;
  const defaultOffset = nxStart - nx;
  if (player.screenScrollPosOffset === undefined) {
    player.screenScrollPosOffset = defaultOffset;
  } else {
    player.screenScrollPosOffset += defaultOffset;
  }
  player.sophiaWallTransitionActive = true;

  const scrollIncrement =
    (wallTransEndNx - nxStart - (player.screenScrollPosOffset - defaultOffset)) /
    (frameCount - 1);
  player.sophiaWallTransitionScrollIncrement = scrollIncrement;
  player.sophiaWallTransitionFramesRemaining = frameCount - 1;
  player.sophiaWallTransitionElapsed = 0;

  return { frameCount, scrollIncrement };
}

/** Advances every elapsed 25ms BASE_VERT_TMR event, including after a delayed simulation frame. */
export function updateSophiaWallTransitionOffset(player: HeroEntity, dt: number): void {
  if (!player.sophiaWallTransitionActive) return;

  player.sophiaWallTransitionElapsed = (player.sophiaWallTransitionElapsed ?? 0) + dt;
  while (player.sophiaWallTransitionActive && player.sophiaWallTransitionElapsed >= 0.025) {
    player.sophiaWallTransitionElapsed -= 0.025;
    const framesRemaining = player.sophiaWallTransitionFramesRemaining ?? 0;
    if (framesRemaining > 0) {
      if (player.screenScrollPosOffset !== undefined) {
        player.screenScrollPosOffset += player.sophiaWallTransitionScrollIncrement ?? 0;
      }
      player.sophiaWallTransitionFramesRemaining = framesRemaining - 1;
      if (player.sophiaWallTransition) {
        player.sophiaWallTransition.frameIndex += 1;
        player.sophiaWallTransitionFrameIndex = player.sophiaWallTransition.frameIndex;
      }
    } else {
      finishSophiaWallTransitionOffset(player);
    }
  }
}

/** Mirrors attachToWall(): the transition ends and the dummy camera offset is discarded. */
export function finishSophiaWallTransitionOffset(player: HeroEntity): void {
  const target = player.sophiaWallTransition;
  if (target) {
    player.x = target.x;
    player.y = target.y;
    player.vx = target.vx;
    player.vy = target.vy;
    const source = getSophiaGeometry(player);
    const nextScaleX = source.scaleX * (source.reverseScaleX ? -1 : 1) *
      (target.reverseScaleX ? -1 : 1) as 1 | -1;
    player.facing = nextScaleX;
    setSophiaGeometry(
      player,
      target.orientation,
      target.orientation,
      nextScaleX,
      target.reverseScaleX
    );
    player.onGround = true;
    player.onPlatform = Boolean(target.platformId);
    player.standingPlatformId = target.platformId;
    player.standingPlatformX = target.platformX;
    player.standingPlatformY = target.platformY;
    player.sophiaWallTransition = undefined;
    player.sophiaWallTransitionFrameIndex = undefined;
  }
  player.screenScrollPosOffset = undefined;
  player.sophiaWallTransitionActive = false;
  player.sophiaWallTransitionScrollIncrement = undefined;
  player.sophiaWallTransitionFramesRemaining = undefined;
  player.sophiaWallTransitionElapsed = undefined;
  // attachToWall() calls resetAllParts() and sets SophiaBase to HORZ.
  player.sophiaAimUpProgress = 0;
  player.sophiaAimPoseTimer = 0;
  player.sophiaTurnTimer = 0;
  player.sophiaBaseBounceTimer = 0;
  player.sophiaBaseBounceActive = false;
  player.sophiaDirectionSyncPending = true;
  player.sophiaLandingBouncePose = false;
  player.sophiaLandingBounceTimer = 0;
}




/** Exact PickupInfo identifiers checked by Sophia.wallTransStart(). */
export const SOPHIA_WALL_CLIMB_UPGRADE = 'UPG_wallClimb';
export const SOPHIA_CEILING_CLIMB_UPGRADE = 'UPG_ceilingClimb';

/** Mirror the original wallTransStart() upgrade gate for a requested surface. */
export function canSophiaTransitionToSurface(player: HeroEntity, target: SophiaOrientation): boolean {
  if (player.type !== 'sophia' || !player.upgrades.includes(SOPHIA_WALL_CLIMB_UPGRADE)) {
    return false;
  }
  return target !== 'ceiling' || player.upgrades.includes(SOPHIA_CEILING_CLIMB_UPGRADE);
}


export interface SophiaGridPoint {
  x: number;
  y: number;
}

export interface SophiaVerticalWallProbePlan {
  direction: -1 | 1;
  /** Probe against the block adjacent to the wall, using the normal 24px offset. */
  directSupport: SophiaGridPoint;
  /** Current HRect-to-tile probe and its one-tile tangential continuation. */
  currentContact: SophiaGridPoint;
  diagonalContact: SophiaGridPoint;
  /** Empty cell required to make a normal transition around the corner. */
  normalCornerSpace: SophiaGridPoint;
  /** Fallback probes used by the original 8px inverted search. */
  invertedDiagonal: SophiaGridPoint;
  invertedSupport: SophiaGridPoint;
  invertedGap: SophiaGridPoint;
  invertedSideGap: SophiaGridPoint;
  invertedTwoTileGap: SophiaGridPoint;
  invertedTwoTileBackCheck: SophiaGridPoint;
}

function floorToSophiaGrid(value: number, tileSize: number): number {
  return Math.floor(value / tileSize) * tileSize;
}

/**
 * Build the exact tile coordinates queried by the vertical branch of
 * Sophia.checkWallsForClimb(). Visibility and state-dependent branch choices
 * remain with the caller; this helper never treats mere adjacency as support.
 */
export function getSophiaVerticalWallProbePlan(
  orientation: 'left-wall' | 'right-wall',
  x: number,
  y: number,
  hitbox: SophiaWorldHitbox,
  velocityY: number,
  scaleX: number,
  checkZeroVelocity: boolean,
  tileSize = 32
): SophiaVerticalWallProbePlan | null {
  let direction: -1 | 1;
  if (velocityY < 0) direction = -1;
  else if (velocityY > 0) direction = 1;
  else if (checkZeroVelocity && scaleX < 0) direction = -1;
  else if (checkZeroVelocity && scaleX > 0) direction = 1;
  else return null;

  const onLeftWall = orientation === 'left-wall';
  const directX = onLeftWall ? hitbox.left : hitbox.right - tileSize;
  const directY = floorToSophiaGrid(y + 24 * direction, tileSize);
  const currentContact = {
    x: floorToSophiaGrid(onLeftWall ? x - tileSize : x, tileSize),
    y: floorToSophiaGrid(y, tileSize),
  };
  // GroundNestedColumnDictionary.getGroundAt() uses exact X keys;
  // unlike Y, these HRect edge coordinates must not be rounded to the grid.
  const invertedX = onLeftWall ? hitbox.left - tileSize : hitbox.right;
  const invertedY = floorToSophiaGrid(y + 8 * direction, tileSize);
  const invertedDiagonal = { x: invertedX, y: invertedY };

  return {
    direction,
    directSupport: { x: directX, y: directY },
    currentContact,
    diagonalContact: { x: currentContact.x, y: currentContact.y + tileSize * direction },
    normalCornerSpace: {
      x: directX + (onLeftWall ? tileSize : -tileSize),
      y: directY - tileSize * direction,
    },
    invertedDiagonal,
    invertedSupport: { x: invertedX, y: invertedY - tileSize * direction },
    invertedGap: { x: invertedX, y: invertedY + tileSize * direction },
    invertedSideGap: {
      x: invertedX + (onLeftWall ? tileSize : -tileSize),
      y: invertedY + tileSize * direction,
    },
    invertedTwoTileGap: {
      x: invertedX + (onLeftWall ? 2 : -2) * tileSize,
      y: invertedY + tileSize * direction,
    },
    invertedTwoTileBackCheck: {
      x: invertedX + (onLeftWall ? 2 : -2) * tileSize,
      y: invertedY,
    },
  };
}


export interface SophiaHorizontalSurfaceProbePlan {
  direction: -1 | 1;
  allowWallTransition: boolean;
  directSupport: SophiaGridPoint;
  /** Ceiling-only probes used to avoid attaching through an occupied diagonal. */
  currentContact: SophiaGridPoint | null;
  diagonalContact: SophiaGridPoint | null;
  /** Optional false-support rectangle candidate across a one-tile gap. */
  falseSupportProbe: SophiaGridPoint;
  falseSupportRect: SophiaGridPoint;
  normalCornerSpace: SophiaGridPoint;
  invertedDiagonal: SophiaGridPoint;
  invertedSupport: SophiaGridPoint;
  invertedGap: SophiaGridPoint;
  invertedSecondGap: SophiaGridPoint;
  invertedTwoTileGap: SophiaGridPoint;
  invertedTwoTileBackCheck: SophiaGridPoint;
}

/**
 * Coordinate plan for the horizontal branch of Sophia.checkWallsForClimb().
 * It preserves the original floor/ceiling asymmetry; visibility and branch
 * decisions are evaluated by the caller, not inferred from adjacency.
 */
export function getSophiaHorizontalSurfaceProbePlan(
  orientation: 'floor' | 'ceiling',
  x: number,
  y: number,
  velocityX: number,
  scaleX: number,
  checkZeroVelocity: boolean,
  input: Pick<SophiaDirectionalInput, 'up' | 'down' | 'left' | 'right'>,
  tileSize = 32
): SophiaHorizontalSurfaceProbePlan | null {
  const onFloor = orientation === 'floor';
  let direction: -1 | 1;
  if (velocityX > 0 || (checkZeroVelocity && scaleX > 0)) direction = 1;
  else if (velocityX < 0 || (checkZeroVelocity && scaleX < 0)) direction = -1;
  else if (onFloor && input.right !== input.left) direction = input.right ? 1 : -1;
  else return null;

  const allowWallTransition = direction > 0
    ? input.right && !input.left
    : input.left && !input.right;
  const directX = floorToSophiaGrid(x + 24 * direction, tileSize);
  const directY = onFloor ? y - tileSize : y;
  const currentContact = onFloor
    ? null
    : {
        x: floorToSophiaGrid(x, tileSize),
        y: floorToSophiaGrid(y - tileSize, tileSize),
      };
  const diagonalContact = currentContact
    ? { x: currentContact.x + tileSize * direction, y: currentContact.y }
    : null;
  const falseSupportProbe = {
    x: directX,
    y: directY + (onFloor ? -tileSize : tileSize),
  };
  const falseSupportRect = {
    x: directX,
    y: directY + (onFloor ? tileSize : -tileSize),
  };
  const invertedX = floorToSophiaGrid(x + 8 * direction, tileSize);
  const invertedY = onFloor ? y : y - tileSize;
  const invertedDiagonal = { x: invertedX, y: invertedY };
  const invertedSupport = { x: invertedX - tileSize * direction, y: invertedY };

  return {
    direction,
    allowWallTransition,
    directSupport: { x: directX, y: directY },
    currentContact,
    diagonalContact,
    falseSupportProbe,
    falseSupportRect,
    normalCornerSpace: {
      x: directX - tileSize * direction,
      y: directY + (onFloor ? -tileSize : tileSize),
    },
    invertedDiagonal,
    invertedSupport,
    invertedGap: { x: invertedX + tileSize * direction, y: invertedY },
    invertedSecondGap: { x: invertedX + tileSize * direction, y: invertedY + tileSize },
    invertedTwoTileGap: { x: invertedX + tileSize * direction, y: invertedY + tileSize * 2 },
    invertedTwoTileBackCheck: { x: invertedX, y: invertedY + tileSize * 2 },
  };
}


export interface SophiaPlatformEdgeAction {
  target: SophiaOrientation | null;
  /** Ceiling-only stop position when no corner transition was requested. */
  snapX: number | null;
}

/**
 * Port the onPlatform edge branch of Sophia.checkWallsForClimb().
 * MovingPlatform.x in this port is its left edge; AS3's gtp uses the
 * platform center plus/minus half-width, which resolves to the same edge.
 */
export function planSophiaPlatformEdgeAction(
  orientation: 'floor' | 'ceiling',
  playerX: number,
  platformLeft: number,
  platformWidth: number,
  direction: -1 | 1,
  input: Pick<SophiaDirectionalInput, 'down' | 'left' | 'right'>
): SophiaPlatformEdgeAction | null {
  const edge = direction > 0 ? platformLeft + platformWidth : platformLeft;
  const stepProbe = playerX + 8 * direction;
  const reached = direction > 0 ? stepProbe >= edge : stepProbe <= edge;
  if (!reached) return null;

  if (orientation === 'floor') {
    return {
      target: input.down ? (direction > 0 ? 'left-wall' : 'right-wall') : null,
      snapX: null,
    };
  }

  const turnRequested = direction > 0 ? input.right : input.left;
  return {
    target: turnRequested ? (direction > 0 ? 'left-wall' : 'right-wall') : null,
    snapX: turnRequested ? null : edge - (8 * direction),
  };
}

/** Original vertical-platform branch: left-only turns to floor; right-only to ceiling. */
export function getSophiaWallPlatformTransition(
  input: Pick<SophiaDirectionalInput, 'left' | 'right'>
): 'ceiling' | 'floor' | null {
  if (input.left && !input.right) return 'floor';
  if (input.right && !input.left) return 'ceiling';
  return null;
}


export interface SophiaVerticalClimbEvaluation {
  transition: 'floor' | 'ceiling' | null;
  /** Registration-point Y correction; null means preserve the current position. */
  snapY: number | null;
  stopVerticalVelocity: boolean;
  falseSupportRect: SophiaSurfaceRect | null;
  path: 'normal' | 'inverted' | 'blocked' | 'none';
  transitionGround?: SophiaSurfaceRect;
}

export interface SophiaVerticalClimbEvaluationOptions {
  orientation: 'left-wall' | 'right-wall';
  x: number;
  y: number;
  centerY: number;
  velocityY: number;
  scaleX: number;
  checkZeroVelocity: boolean;
  input: Pick<SophiaDirectionalInput, 'up' | 'down' | 'left' | 'right'>;
  getVisibleGround: (point: SophiaGridPoint) => SophiaSurfaceRect | null;
  disallowWallTransition?: boolean;
  tileSize?: number;
}

/**
 * Evaluate the vertical branch of Sophia.checkWallsForClimb().
 *
 * Unlike the probe-plan helper, this applies the original ordered visibility,
 * small-gap and distance checks. It remains pure: callers own state mutation,
 * transition startup, support attachment and platform-specific handling.
 */
export function evaluateSophiaVerticalWallClimb(
  options: SophiaVerticalClimbEvaluationOptions
): SophiaVerticalClimbEvaluation {
  const {
    orientation, x, y, centerY, velocityY, scaleX, checkZeroVelocity, input,
    getVisibleGround, disallowWallTransition = false, tileSize = 32,
  } = options;
  const empty: SophiaVerticalClimbEvaluation = {
    transition: null, snapY: null, stopVerticalVelocity: false,
    falseSupportRect: null, path: 'none',
  };
  const hitbox = getSophiaOrientedHitbox(x, y, SOPHIA_MAIN_HITBOX_LOCAL, orientation);
  const plan = getSophiaVerticalWallProbePlan(
    orientation, x, y, hitbox, velocityY, scaleX, checkZeroVelocity, tileSize
  );
  if (!plan) return empty;

  const movingUp = plan.direction < 0;
  const allowTransition = !disallowWallTransition && (
    movingUp ? input.left && !input.right : input.right && !input.left
  );
  const visible = (point: SophiaGridPoint) => getVisibleGround(point);
  const centerOf = (rect: SophiaSurfaceRect) => (rect.top + rect.bottom) / 2;
  let falseSupportRect: SophiaSurfaceRect | null = null;

  const falseSupportProbe = {
    x: plan.directSupport.x + (orientation === 'left-wall' ? tileSize : -tileSize),
    y: plan.directSupport.y,
  };
  // The current HRect contact and its diagonal are checked before the normal
  // support column. This avoids treating a narrow gap as a climbable corner.
  const current = visible(plan.currentContact);
  if (!current && !visible(plan.diagonalContact)) {
    const side = visible(falseSupportProbe);
    if (side) {
      const back = visible({
        x: plan.normalCornerSpace.x,
        y: plan.normalCornerSpace.y,
      });
      if (!back) {
        falseSupportRect = {
          left: plan.directSupport.x,
          top: plan.directSupport.y,
          right: plan.directSupport.x + tileSize,
          bottom: plan.directSupport.y + tileSize,
        };
        if (allowTransition) {
          const requested = movingUp
            ? input.left && !input.right
            : input.right && !input.left;
          if (requested) {
            return {
              transition: movingUp ? 'ceiling' : 'floor',
              snapY: null,
              stopVerticalVelocity: true,
              falseSupportRect,
              transitionGround: falseSupportRect,
              path: 'normal',
            };
          }
        }
        return {
          transition: null,
          snapY: null,
          stopVerticalVelocity: false,
          falseSupportRect,
          path: 'blocked',
        };
      }
    }
  }

  let support = visible(plan.directSupport);
  // Up requests the original one-tile false-ground bridge when the direct
  // support cell is absent but the adjacent column contains visible ground.
  if (!support && input.up) {
    const adjacent = visible(falseSupportProbe);
    if (adjacent) {
      falseSupportRect = {
        left: plan.directSupport.x,
        top: plan.directSupport.y,
        right: plan.directSupport.x + tileSize,
        bottom: plan.directSupport.y + tileSize,
      };
    }
  }

  let normalSnapY: number | null = null;
  let normalStop = false;
  const hasNormalSupport = Boolean(support || falseSupportRect);
  const normalFallback = (): SophiaVerticalClimbEvaluation => ({
    transition: null,
    snapY: normalSnapY,
    stopVerticalVelocity: normalStop,
    falseSupportRect,
    path: hasNormalSupport ? 'normal' : 'none',
  });

  if (support || falseSupportRect) {
    const corner = visible(plan.normalCornerSpace);
    if (!corner && allowTransition) {
      const referenceY = support ? centerOf(support) :
        (falseSupportRect!.top + falseSupportRect!.bottom) / 2;
      if (Math.abs(centerY - referenceY) > 20) {
        return {
          transition: movingUp ? 'ceiling' : 'floor',
          snapY: null, stopVerticalVelocity: true,
          falseSupportRect, transitionGround: support ?? falseSupportRect, path: 'normal',
        };
      }
    }
    if (support) {
      normalSnapY = movingUp ? support.bottom + 24 : support.top - 24;
      normalStop = true;
    }
  }

  // The original checks the inverted branch after a normal snap has stopped
  // tangential velocity; an inverted result can therefore supersede it.
  if (visible(plan.invertedDiagonal)) return normalFallback();
  support = visible(plan.invertedSupport);
  if (!support) return normalFallback();

  let gap = visible(plan.invertedGap);
  if (!gap) gap = visible(plan.invertedSideGap);
  if (input.up && !gap) {
    const twoTile = visible(plan.invertedTwoTileGap);
    if (twoTile) {
      const back = visible(plan.invertedTwoTileBackCheck);
      if (!back) return { ...normalFallback(), path: 'blocked' };
    }
    gap = null;
  }

  if (gap && !input.down) return normalFallback();
  if (Math.abs(centerY - centerOf(support)) >= 30) return normalFallback();

  if (allowTransition) {
    return {
      transition: movingUp ? 'floor' : 'ceiling',
      snapY: null, stopVerticalVelocity: true,
      falseSupportRect, transitionGround: support, path: 'inverted',
    };
  }

  return {
    transition: null,
    snapY: movingUp
      ? plan.invertedDiagonal.y + tileSize + 8
      : plan.invertedDiagonal.y - 8,
    stopVerticalVelocity: true,
    falseSupportRect,
    path: 'inverted',
  };
}

export interface SophiaSurfaceRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}



export type SophiaGroundContactKind = 'side' | 'above' | 'below';
export type SophiaGroundContactAction =
  | 'ignore'
  | 'base'
  | 'attach-left-wall'
  | 'attach-right-wall'
  | 'attach-ceiling'
  | 'detach'
  | 'land'
  | 'hit-ceiling'
  | 'snap'
  | 'platform-support';

export interface SophiaGroundContactOptions {
  kind: SophiaGroundContactKind;
  orientation: SophiaOrientation;
  groundVisible: boolean;
  /** Side of Sophia that touched the ground; used only for side contacts. */
  side?: 'left' | 'right';
  /** Whether the neighboring outward tile is visible and blocks a wall attach. */
  adjacentGroundVisible?: boolean;
  attachedPlatformContact?: boolean;
  hasPlatformSupport?: boolean;
  groundIsPlatform?: boolean;
  state?: 'climb' | 'wall-transition' | 'other';
  onGround?: boolean;
  engagedHover?: boolean;
  underWater?: boolean;
  jumpRise?: boolean;
  velocityY?: number;
  downInput?: boolean;
  canAttachToWall?: boolean;
  canAttachToCeiling?: boolean;
  stuckInWall?: boolean;
  lastStuckInWall?: boolean;
  brickStateActive?: boolean;
  jumped?: boolean;
  groundTop?: number;
  groundBottom?: number;
  mainHitboxWidth?: number;
  mainHitboxHeight?: number;
}

export interface SophiaGroundContactEvaluation {
  action: SophiaGroundContactAction;
  target: 'left-wall' | 'right-wall' | 'ceiling' | null;
  snapY: number | null;
  stopVerticalVelocity: boolean;
  clearPlatformSupport: boolean;
  setJumpRiseFalse: boolean;
  applyCeilingBounce: boolean;
}

/** Pure decision layer for Sophia.groundOnSide(), groundAbove() and groundBelow(). */
export function evaluateSophiaGroundContact(
  options: SophiaGroundContactOptions
): SophiaGroundContactEvaluation {
  const {
    kind, orientation, groundVisible, side, adjacentGroundVisible = false,
    attachedPlatformContact = false, hasPlatformSupport = false, groundIsPlatform = false,
    state = 'other', onGround = false, engagedHover = false,
    underWater = false, jumpRise = false, velocityY = 0, downInput = false,
    canAttachToWall = false, canAttachToCeiling = false, stuckInWall = false, lastStuckInWall = false,
    brickStateActive = false, jumped = false, groundTop = 0, groundBottom = 0,
    mainHitboxWidth = 38, mainHitboxHeight = 31,
  } = options;
  const result = (
    action: SophiaGroundContactAction,
    values: Partial<SophiaGroundContactEvaluation> = {}
  ): SophiaGroundContactEvaluation => ({
    action, target: null, snapY: null, stopVerticalVelocity: false,
    clearPlatformSupport: false, setJumpRiseFalse: false,
    applyCeilingBounce: false, ...values,
  });

  if (kind === 'side') {
    if (attachedPlatformContact) return result('platform-support');
    if (state === 'climb' || state === 'wall-transition') return result('ignore');
    if (onGround || engagedHover || (underWater && !jumpRise)) return result('base');
    if (orientation === 'left-wall' && side === 'right') {
      if (!groundVisible) return result('detach');
      if (!adjacentGroundVisible && canAttachToWall) {
        return result('attach-right-wall', { target: 'right-wall' });
      }
    }
    if (orientation === 'right-wall' && side === 'left') {
      if (!groundVisible) return result('detach');
      if (!adjacentGroundVisible && canAttachToWall) {
        return result('attach-left-wall', { target: 'left-wall' });
      }
    }
    return result('base');
  }

  if (kind === 'above') {
    if (attachedPlatformContact) return result('platform-support', { snapY: groundBottom });
    if (
      state === 'climb' || state === 'wall-transition' || stuckInWall ||
      lastStuckInWall || (!groundVisible && !brickStateActive)
    ) return result('ignore');

    if (
      groundVisible && !onGround && velocityY < 0 &&
      (!underWater || jumpRise) && orientation === 'floor' &&
      !downInput && !engagedHover && canAttachToCeiling
    ) {
      return result('attach-ceiling', { target: 'ceiling', setJumpRiseFalse: true });
    }

    if (orientation === 'floor') {
      return result('hit-ceiling', {
        snapY: groundBottom + mainHitboxHeight,
        stopVerticalVelocity: false,
        setJumpRiseFalse: true,
        applyCeilingBounce: jumped && velocityY < 0 && !engagedHover && !underWater,
      });
    }
    if (orientation === 'left-wall' || orientation === 'right-wall') {
      return result('snap', {
        snapY: groundBottom + mainHitboxHeight / 2,
        stopVerticalVelocity: true,
      });
    }
    return result('snap', { snapY: groundBottom, stopVerticalVelocity: true });
  }

  if (state === 'climb' || state === 'wall-transition') return result('ignore');
  if (orientation === 'ceiling') {
    return result('detach', { clearPlatformSupport: hasPlatformSupport && !groundIsPlatform });
  }
  if (orientation === 'left-wall' || orientation === 'right-wall') {
    return result('snap', {
      snapY: groundTop - mainHitboxWidth / 2,
      stopVerticalVelocity: true,
    });
  }
  return result('land', { clearPlatformSupport: hasPlatformSupport && !groundIsPlatform });
}

export interface SophiaHorizontalClimbEvaluation {
  transition: 'left-wall' | 'right-wall' | null;
  snapX: number | null;
  stopHorizontalVelocity: boolean;
  falseSupportRect: SophiaSurfaceRect | null;
  path: 'normal' | 'inverted' | 'platform' | 'blocked' | 'none';
  transitionGround?: SophiaSurfaceRect;
}

export interface SophiaHorizontalClimbEvaluationOptions {
  orientation: 'floor' | 'ceiling';
  x: number;
  y: number;
  centerX: number;
  velocityX: number;
  scaleX: number;
  checkZeroVelocity: boolean;
  input: Pick<SophiaDirectionalInput, 'up' | 'down' | 'left' | 'right'>;
  getVisibleGround: (point: SophiaGridPoint) => SophiaSurfaceRect | null;
  platform?: { left: number; width: number; top?: number; bottom?: number };
  disallowWallTransition?: boolean;
  tileSize?: number;
}

/** Evaluate the floor/ceiling branch of Sophia.checkWallsForClimb(). */
export function evaluateSophiaHorizontalSurfaceClimb(
  options: SophiaHorizontalClimbEvaluationOptions
): SophiaHorizontalClimbEvaluation {
  const {
    orientation, x, y, centerX, velocityX, scaleX, checkZeroVelocity, input,
    getVisibleGround, platform, disallowWallTransition = false, tileSize = 32,
  } = options;
  const empty: SophiaHorizontalClimbEvaluation = {
    transition: null, snapX: null, stopHorizontalVelocity: false,
    falseSupportRect: null, path: 'none',
  };
  const plan = getSophiaHorizontalSurfaceProbePlan(
    orientation, x, y, velocityX, scaleX, checkZeroVelocity, input, tileSize
  );
  if (!plan) return empty;

  const visible = (point: SophiaGridPoint) => getVisibleGround(point);
  const centerOf = (rect: SophiaSurfaceRect) => (rect.left + rect.right) / 2;
  const direction = plan.direction;
  const allowTransition = !disallowWallTransition && plan.allowWallTransition;

  if (platform) {
    const edge = planSophiaPlatformEdgeAction(
      orientation, x, platform.left, platform.width, direction, input
    );
    if (edge?.target === 'left-wall' || edge?.target === 'right-wall') {
      return {
        transition: edge.target, snapX: null, stopHorizontalVelocity: true,
        falseSupportRect: null,
        transitionGround: platform.top !== undefined && platform.bottom !== undefined
          ? { left: platform.left, top: platform.top, right: platform.left + platform.width, bottom: platform.bottom }
          : undefined,
        path: 'platform',
      };
    }
    if (edge?.snapX !== null && edge?.snapX !== undefined) {
      return {
        transition: null, snapX: edge.snapX, stopHorizontalVelocity: true,
        falseSupportRect: null, path: 'platform',
      };
    }
  }

  const onFloor = orientation === 'floor';
  let falseSupportRect: SophiaSurfaceRect | null = null;
  let support = visible(plan.directSupport);

  if (!support && input.up) {
    const adjacent = visible(plan.falseSupportProbe);
    if (adjacent) {
      const offset = onFloor ? tileSize : -tileSize;
      falseSupportRect = {
        left: adjacent.left, top: adjacent.top + offset,
        right: adjacent.right, bottom: adjacent.bottom + offset,
      };
    }
  }

  if (!onFloor && !visible(plan.currentContact!) && !visible(plan.diagonalContact!)) {
    const side = visible(plan.falseSupportProbe);
    if (side) {
      const back = visible({
        x: plan.falseSupportProbe.x - tileSize * direction,
        y: plan.falseSupportProbe.y,
      });
      if (!back) {
        falseSupportRect = {
          left: plan.falseSupportRect.x, top: plan.falseSupportRect.y,
          right: plan.falseSupportRect.x + tileSize,
          bottom: plan.falseSupportRect.y + tileSize,
        };
        if (allowTransition) {
          return {
            transition: direction > 0 ? 'right-wall' : 'left-wall',
            snapX: null, stopHorizontalVelocity: true,
            falseSupportRect, transitionGround: falseSupportRect, path: 'normal',
          };
        }
        return {
          transition: null, snapX: null, stopHorizontalVelocity: false,
          falseSupportRect, path: 'blocked',
        };
      }
    }
  }

  let normalSnapX: number | null = null;
  let normalStop = false;
  if (support || falseSupportRect) {
    if (!onFloor && support) {
      normalStop = true;
      normalSnapX = plan.directSupport.x + (direction > 0 ? tileSize : 0) - 24 * direction;
    }

    const corner = visible(plan.normalCornerSpace);
    const referenceX = support ? centerOf(support) :
      (falseSupportRect!.left + falseSupportRect!.right) / 2;
    const turnInput = onFloor
      ? input.up && !input.down
      : direction > 0 ? input.right && !input.left : input.left && !input.right;
    if (!corner && allowTransition && turnInput && Math.abs(centerX - referenceX) > 20) {
      return {
        transition: direction > 0 ? 'right-wall' : 'left-wall',
        snapX: null, stopHorizontalVelocity: true,
        falseSupportRect, transitionGround: support ?? falseSupportRect, path: 'normal',
      };
    }

    if (onFloor && velocityX !== 0 && !falseSupportRect) {
      return {
        transition: null, snapX: null, stopHorizontalVelocity: false,
        falseSupportRect, path: 'normal',
      };
    }
  }

  const hasNormalSupport = Boolean(support || falseSupportRect);
  const normalFallback = (): SophiaHorizontalClimbEvaluation => ({
    ...empty,
    snapX: normalSnapX,
    stopHorizontalVelocity: normalStop,
    falseSupportRect,
    path: hasNormalSupport ? 'normal' : 'none',
  });

  // A ceiling snap sets vx to zero in the original, which then enters the
  // inverted probe branch before the frame is finalized.
  if (visible(plan.invertedDiagonal)) return normalFallback();
  support = visible(plan.invertedSupport);
  if (!support) return normalFallback();

  let gap = visible(plan.invertedGap);
  if (!gap) gap = visible(plan.invertedSecondGap);
  if (input.up && !gap) {
    const twoTile = visible(plan.invertedTwoTileGap);
    if (twoTile && !visible(plan.invertedTwoTileBackCheck)) {
      return { ...normalFallback(), path: 'blocked' };
    }
    gap = null;
  }

  if (gap && !input.down) return normalFallback();
  if (Math.abs(centerX - centerOf(support)) >= 30) return normalFallback();

  const invertedTurnInput = onFloor
    ? input.down && !input.up
    : direction > 0 ? input.right && !input.left : input.left && !input.right;
  if (allowTransition && invertedTurnInput) {
    return {
      transition: direction > 0 ? 'left-wall' : 'right-wall',
      snapX: null, stopHorizontalVelocity: true,
      falseSupportRect, transitionGround: support, path: 'inverted',
    };
  }

  if (!onFloor) {
    return {
      transition: null,
      snapX: plan.invertedDiagonal.x + (direction < 0 ? tileSize : 0) - 8 * direction,
      stopHorizontalVelocity: true, falseSupportRect, path: 'inverted',
    };
  }

  return {
    transition: null, snapX: null, stopHorizontalVelocity: false,
    falseSupportRect, path: 'inverted',
  };
}

/** Match wallTransStart()'s viewport guard for transitions onto the ceiling. */
export function canSophiaTransitionToCeilingWithinViewport(
  ground: SophiaSurfaceRect,
  cameraX: number,
  screenWidth: number,
  screenHeight: number
): boolean {
  return ground.bottom !== screenHeight && ground.right - cameraX <= screenWidth;
}

export interface SophiaWallTransitionPlan {
  orientation: SophiaOrientation;
  reverseScaleX: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  frameCount: 8 | 9;
}

/**
 * Translate Sophia.wallTransStart() destination calculations into a pure plan.
 * The rectangle is the target Ground/HRect bounds; the caller remains
 * responsible for upgrade checks, surface probes, and starting the timer.
 */
export function planSophiaWallTransition(
  from: SophiaOrientation,
  to: SophiaOrientation,
  ground: SophiaSurfaceRect,
  inverted = false
): SophiaWallTransitionPlan | null {
  const offset = inverted ? 8 : 24;
  const speed = 185;
  const frameCount = inverted ? 9 : 8;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;

  if (to === 'left-wall' || to === 'right-wall') {
    if (from !== 'floor' && from !== 'ceiling') return null;
    x = to === 'left-wall' ? ground.right : ground.left;
    if (from === 'floor') {
      y = inverted ? ground.top + offset : ground.bottom - offset;
      vy = inverted ? speed : -speed;
    } else {
      y = inverted ? ground.bottom - offset : ground.top + offset;
      vy = inverted ? -speed : speed;
    }
  } else if (to === 'floor' || to === 'ceiling') {
    if (from !== 'left-wall' && from !== 'right-wall') return null;
    y = to === 'floor' ? ground.top : ground.bottom;
    if (from === 'left-wall') {
      x = inverted ? ground.right - offset : ground.left + offset;
      vx = inverted ? -speed : speed;
    } else {
      x = inverted ? ground.left + offset : ground.right - offset;
      vx = inverted ? speed : -speed;
    }
  } else {
    return null;
  }

  return {
    orientation: to,
    reverseScaleX: to === 'right-wall' || to === 'ceiling',
    x,
    y,
    vx,
    vy,
    frameCount,
  };
}


/**
 * Start the original 8/9-frame wall transfer. Frame numbers are 1-based SWF
 * labels; the entity stores a zero-based frame index for the renderer.
 */
export function startSophiaWallTransition(
  player: HeroEntity,
  target: SophiaOrientation,
  ground: SophiaSurfaceRect,
  inverted: boolean,
  startFrameNumber: number,
  endFrameNumber: number,
  platform?: { id: string; x: number; y: number }
): SophiaWallTransitionPlan | null {
  if (!canSophiaTransitionToSurface(player, target)) return null;
  const from = getSophiaGeometry(player).orientation;
  const basePlan = planSophiaWallTransition(from, target, ground, inverted);
  if (!basePlan) return null;
  const plan = platform && target === 'left-wall'
    ? { ...basePlan, x: ground.right - 8 }
    : platform && target === 'right-wall'
      ? { ...basePlan, x: ground.left + 8 }
      : basePlan;
  if (
    !Number.isInteger(startFrameNumber) || !Number.isInteger(endFrameNumber) ||
    endFrameNumber - startFrameNumber !== plan.frameCount - 1
  ) return null;

  const offset = inverted ? 8 : 24;
  let startX = player.x;
  let startY = player.y;
  if (target === 'left-wall') startX = ground.right + (inverted ? -offset : offset);
  else if (target === 'right-wall') startX = ground.left + (inverted ? offset : -offset);
  else if (target === 'floor') startY = ground.top + (inverted ? offset : -offset);
  else if (target === 'ceiling') startY = ground.bottom + (inverted ? -offset : offset);

  const nxStart = player.x;
  beginSophiaWallTransitionOffset(player, nxStart, startX, plan.x, inverted);
  // wallTransStart() stops WHEEL_TMR and calls setUpWheelsForLand();
  // BASE_VERT_TMR is repurposed for the 25ms transition sequence.
  player.walkFrame = 0;
  player.sophiaWheelTimer = 0;
  player.sophiaBaseBounceTimer = 0;
  player.sophiaBaseBounceActive = false;
  player.sophiaLandingBounceTimer = 0;
  player.sophiaLandingBouncePose = false;
  player.x = startX;
  player.y = startY;
  player.vx = 0;
  player.vy = 0;
  player.onGround = true;
  player.onPlatform = Boolean(platform);
  player.standingPlatformId = platform?.id;
  player.standingPlatformX = platform?.x;
  player.standingPlatformY = platform?.y;
  player.sophiaWallTransitionFrameIndex = startFrameNumber - 1;
  player.sophiaWallTransition = {
    orientation: plan.orientation,
    x: plan.x,
    y: plan.y,
    vx: plan.vx,
    vy: plan.vy,
    reverseScaleX: plan.reverseScaleX,
    frameIndex: startFrameNumber - 1,
    platformId: platform?.id,
    platformX: platform?.x,
    platformY: platform?.y,
  };
  return plan;
}



/** Detach from the ceiling when groundBelow() reports a blocking tile. */
export function detachSophiaFromCeiling(player: HeroEntity): boolean {
  const geometry = getSophiaGeometry(player);
  if (geometry.orientation !== 'ceiling') return false;

  const nxStart = player.x;
  player.y += SOPHIA_MAIN_HITBOX_LOCAL.bottom - SOPHIA_MAIN_HITBOX_LOCAL.top;
  const scaleX = geometry.reverseScaleX
    ? (geometry.scaleX === 1 ? -1 : 1)
    : geometry.scaleX;
  if (geometry.reverseScaleX) player.facing = scaleX;
  setSophiaGeometry(player, 'floor', 'none', scaleX, false);
  player.vy = 0;
  player.onGround = false;
  player.onPlatform = false;
  player.standingPlatformId = undefined;
  player.standingPlatformX = undefined;
  player.standingPlatformY = undefined;
  player.jumpRise = false;
  player.jumpTargetY = undefined;
  player.jumpMinY = undefined;
  recordSophiaSurfaceReposition(player, nxStart, player.x, false);
  return true;
}

/** Immediate activateAttachToWall() path used by groundOnSide()/groundAbove(). */
export function attachSophiaToSurfaceImmediately(
  player: HeroEntity,
  target: 'left-wall' | 'right-wall' | 'ceiling',
  ground: SophiaSurfaceRect,
  platform?: { id: string; x: number; y: number }
): boolean {
  if (!canSophiaTransitionToSurface(player, target)) return false;
  const current = getSophiaGeometry(player);
  const oldX = player.x;
  // activateAttachToWall() calls attachToWall(), which first derives
  // sophiaScaleX from the *current display scale* and the destination's
  // reverseScaleX. It then negates both scaleX and sophiaScaleX. Reconstruct
  // that exact order from the stored logical scale and current reverse flag.
  const reverseScaleX = target === 'right-wall' || target === 'ceiling';
  const currentDisplayScaleX = current.scaleX * (current.reverseScaleX ? -1 : 1);
  const nextScaleX = (
    -currentDisplayScaleX * (reverseScaleX ? -1 : 1)
  ) as 1 | -1;

  if (target === 'ceiling') {
    if (current.orientation !== 'floor') return false;
    player.y = ground.bottom;
    player.vy = 0;
  } else {
    if (
      (target === 'left-wall' && current.orientation !== 'right-wall') ||
      (target === 'right-wall' && current.orientation !== 'left-wall')
    ) return false;
    player.x = target === 'left-wall'
      ? ground.right
      : ground.left;
    if (current.vertical) {
      if (platform) player.vy = 0;
      else player.y = ground.bottom;
    }
    player.vx = 0;
  }

  player.facing = nextScaleX;
  setSophiaGeometry(
    player,
    target,
    target,
    nextScaleX,
    reverseScaleX
  );
  player.onGround = true;
  player.onPlatform = Boolean(platform);
  player.standingPlatformId = platform?.id;
  player.standingPlatformX = platform?.x;
  player.standingPlatformY = platform?.y;
  player.jumpRise = false;
  player.jumpTargetY = undefined;
  player.jumpMinY = undefined;
  recordSophiaSurfaceReposition(player, oldX, player.x);
  return true;
}

export interface SophiaLocalHitbox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Extracted from Sophia frame 1 (label: main) in the original SWF manifest. */
export const SOPHIA_MAIN_HITBOX_LOCAL: Readonly<SophiaLocalHitbox> = Object.freeze({
  left: -19,
  top: -31,
  right: 19,
  bottom: 0,
});

/** Extracted from Sophia frame 28 (label: climbVine); only used for vine climbing. */
export const SOPHIA_VINE_HITBOX_LOCAL: Readonly<SophiaLocalHitbox> = Object.freeze({
  left: -15.5,
  top: -38,
  right: 15.5,
  bottom: 0,
});

export interface SophiaWorldHitbox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Resolve Sophia's active SWF HRect at a world registration point. */
export function getSophiaWorldHitbox(
  player: HeroEntity,
  x = player.x,
  y = player.y
): SophiaWorldHitbox {
  return getSophiaOrientedHitbox(
    x,
    y,
    player.climbingVine ? SOPHIA_VINE_HITBOX_LOCAL : SOPHIA_MAIN_HITBOX_LOCAL,
    getSophiaGeometry(player).orientation
  );
}

/** Port Sophia.detachFromWall() back to the floor-oriented registration point. */
export function detachSophiaFromSurface(
  player: HeroEntity,
  options: { onGround?: boolean; preserveJump?: boolean } = {}
): void {
  const geometry = getSophiaGeometry(player);
  if (geometry.orientation === 'floor') return;

  const nxStart = player.x;
  let scaleX = geometry.scaleX;
  if (geometry.vertical) {
    player.x += geometry.orientation === 'left-wall'
      ? SOPHIA_MAIN_HITBOX_LOCAL.right
      : SOPHIA_MAIN_HITBOX_LOCAL.left;
    player.y += (SOPHIA_MAIN_HITBOX_LOCAL.bottom - SOPHIA_MAIN_HITBOX_LOCAL.top) / 2;
  } else {
    player.y -= SOPHIA_MAIN_HITBOX_LOCAL.top;
    if (geometry.reverseScaleX) {
      scaleX = scaleX === 1 ? -1 : 1;
      player.facing = scaleX;
    }
  }

  const onGround = options.onGround ?? true;
  setSophiaGeometry(player, 'floor', onGround ? 'floor' : 'none', scaleX, false);
  player.onGround = onGround;
  player.onPlatform = false;
  player.standingPlatformId = undefined;
  player.standingPlatformX = undefined;
  player.standingPlatformY = undefined;
  if (!options.preserveJump) {
    player.jumpRise = false;
    player.jumpTargetY = undefined;
    player.jumpMinY = undefined;
    player.sophiaJumpTargetX = undefined;
  }
  recordSophiaSurfaceReposition(player, nxStart, player.x, false);}

/** Cancel an in-flight wall transfer before damage, matching takeDamageStart(). */
export function cancelSophiaWallTransition(player: HeroEntity): boolean {
  if (!player.sophiaWallTransitionActive) return false;

  const orientation = getSophiaGeometry(player).orientation;
  const scaleX = getSophiaGeometry(player).scaleX;
  player.sophiaWallTransitionActive = false;
  player.sophiaWallTransition = undefined;
  player.sophiaWallTransitionFrameIndex = undefined;
  player.sophiaWallTransitionScrollIncrement = undefined;
  player.sophiaWallTransitionFramesRemaining = undefined;
  player.sophiaWallTransitionElapsed = undefined;
  player.sophiaLandingBouncePose = false;

  if (orientation === 'floor') {
    // wallTransStart() changes cState to ST_WALL_TRANS before the transfer
    // completes. Sophia.detachFromWall() therefore sets onGround=false when
    // damage cancels that transition (it only stays grounded in ST_CLIMB).
    setSophiaGeometry(player, 'floor', 'none', scaleX, false);
    player.onGround = false;
    player.onPlatform = false;
    player.standingPlatformId = undefined;
    player.standingPlatformX = undefined;
    player.standingPlatformY = undefined;
    player.jumpRise = false;
    recordSophiaSurfaceReposition(player, player.x, player.x, false);
  } else {
    detachSophiaFromSurface(player, { onGround: false });
  }
  return true;
}

/**
 * Transform the original HRect-local bounds around the object's registration
 * point. The caller supplies the extracted local bounds; this deliberately
 * does not guess the SWF symbol's HRect offset.
 */
export function getSophiaOrientedHitbox(
  x: number,
  y: number,
  local: SophiaLocalHitbox,
  orientation: SophiaOrientation
): SophiaWorldHitbox {
  const angle = orientation === 'left-wall' ? Math.PI / 2
    : orientation === 'ceiling' ? Math.PI
      : orientation === 'right-wall' ? -Math.PI / 2
        : 0;
  const cos = Math.round(Math.cos(angle));
  const sin = Math.round(Math.sin(angle));
  const corners = [
    [local.left, local.top],
    [local.right, local.top],
    [local.left, local.bottom],
    [local.right, local.bottom],
  ] as const;
  const transformed = corners.map(([localX, localY]) => ({
    x: x + localX * cos - localY * sin,
    y: y + localX * sin + localY * cos,
  }));

  return {
    left: Math.min(...transformed.map(point => point.x)),
    top: Math.min(...transformed.map(point => point.y)),
    right: Math.max(...transformed.map(point => point.x)),
    bottom: Math.max(...transformed.map(point => point.y)),
  };
}
