/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TILE_SIZE, hasMegaManDashJump } from '../data/catalog';
import { GameState, HeroEntity } from '../types';
import { getMegaManClassicSecondaryWeapon } from './megaManWeapons';

/** Source Brick.grabbable: only ordinary empty Brick instances can be carried. */
export function tryPickUpSuperArmBrick(
  state: GameState,
  player: HeroEntity,
  attackHeld: boolean,
  specialHeld = false,
): boolean {
  const secondaryWeapon = state.settingsSnapshot
    ? getMegaManClassicSecondaryWeapon(player, state.settingsSnapshot)
    : null;
  const swapped = secondaryWeapon !== null && secondaryWeapon !== 'charge_kick' && player.attackButtonsSwapped === true;
  const primaryHeld = swapped ? specialHeld : attackHeld;
  const secondaryHeld = swapped ? attackHeld : specialHeld;
  const superArmSelected =
    (player.megaManPrimaryEnergyWeapon === 'superArm' && primaryHeld) ||
    (secondaryWeapon === 'super_arm' && secondaryHeld);

  if (
    (player.type !== 'megaman' && player.type !== 'bass') ||
    !superArmSelected ||
    player.megaManWeaponEnergy.superArm === undefined ||
    player.megaManWeaponEnergy.superArm < 8 ||
    player.slideTimer > 0 ||
    player.shootAnimTimer > 0 ||
    player.superArmCarry
  ) return false;

  const left = player.x - player.width / 2;
  const right = player.x + player.width / 2;
  const top = player.y - player.height;
  const bottom = player.y;
  const firstCol = Math.max(0, Math.floor(left / TILE_SIZE));
  const lastCol = Math.min(state.cols - 1, Math.floor(right / TILE_SIZE));
  const firstRow = Math.max(0, Math.floor(top / TILE_SIZE));
  const lastRow = Math.min(state.rows - 1, Math.floor(bottom / TILE_SIZE));

  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const tile = state.tiles[row]?.[col];
      if (!tile || tile.kind !== 'brick' || tile.item != null || tile.used || tile.broken || tile.hidden) continue;
      const tileLeft = col * TILE_SIZE;
      const tileTop = row * TILE_SIZE;
      if (right < tileLeft || left > tileLeft + TILE_SIZE ||
          bottom < tileTop || top > tileTop + TILE_SIZE) continue;

      player.superArmCarry = { variant: tile.variant };
      state.tiles[row][col] = { kind: 'empty', token: '0', mods: {} };
      return true;
    }
  }
  return false;
}

type SuperArmPose = Pick<
  HeroEntity,
  'type' | 'skinNum' | 'x' | 'y' | 'facing' | 'slideEndX' |
  'climbingVine' | 'vineAnimElapsed' | 'onGround' | 'shootAnimTimer' | 'superArmThrowTimer' | 'superArmAirThrowPose' | 'superArmRetainedArmFrame' | 'superArmGroundArmFrame' | 'vx' | 'walkFrame' | 'superArmCarry'
>;

/**
 * MegaManBase.setCurrentBmdSkin(): only Mega Man's Proto Man-style skins
 * and Ice Man set throwUsesNonShootFrames. Bass keeps the default (false).
 */
export function usesNonShootSuperArmCarryFrames(
  player: Pick<HeroEntity, 'type' | 'skinNum'>,
): boolean {
  if (player.type !== 'megaman') return false;
  return [3, 4, 5, 8, 9, 14, 19].includes(player.skinNum);
}

type ArmSubClipTransform = { x: number; y: number };

/** Resolves the same parent timeline frame used by the Mega Man/Bass renderer. */
export function getSuperArmParentFrameLabel(
  player: SuperArmPose,
  walking = player.onGround && Math.abs(player.vx) > 12,
  shooting = player.shootAnimTimer > 0,
): string {
  if (player.type !== 'megaman' && player.type !== 'bass') return 'stand';
  if (player.slideEndX !== undefined) {
    return hasMegaManDashJump(player.type, player.skinNum) ? 'dash' : 'slide';
  }
  if (player.climbingVine) {
    // MegaManBase.checkState() uses DEL_SLOWEST (130ms) and checkFrame()
    // loops the two inclusive source labels, climbStart -> climbEnd.
    return (player.vineAnimElapsed ?? 0) % 0.26 < 0.13 ? 'climbStart' : 'climbEnd';
  }
  const usesNonShootCarryFrames = player.superArmCarry && usesNonShootSuperArmCarryFrames(player);
  const usesCustomThrowFrames = usesNonShootSuperArmCarryFrames(player);
  const throwingSuperArm = (player.superArmThrowTimer ?? 0) > 0;
  const retainedCustomThrowPose = usesCustomThrowFrames && (
    player.superArmRetainedArmFrame === 'throw' ||
    player.superArmRetainedArmFrame === 'fist' ||
    player.superArmRetainedArmFrame === 'standThrow'
  );
  const airborneThrowPose = player.superArmAirThrowPose === true && !player.onGround;
  if (!player.onGround) {
    if (throwingSuperArm) return usesCustomThrowFrames ? 'jumpThrow' : 'jumpShoot';
    if (shooting && retainedCustomThrowPose) return 'jumpThrow';
    if (airborneThrowPose) return usesCustomThrowFrames ? 'jumpThrow' : 'jump';
    if (player.superArmCarry) return usesNonShootCarryFrames ? 'jumpThrow' : 'jumpShoot';
    return shooting ? 'jumpShoot' : 'jump';
  }
  if (walking) {
    const frame = (player.walkFrame % 4) + 1;
    return shooting || (player.superArmCarry && !usesNonShootCarryFrames)
      ? `walkShoot-${frame}`
      : `walk-${frame}`;
  }
  if (!shooting) return 'stand';
  if ((throwingSuperArm || retainedCustomThrowPose) && usesCustomThrowFrames) return 'throw';
  return 'shoot';
}

export type MegaManArmFrame = 'shoot' | 'throw' | 'fist' | 'standThrow';
export type SuperArmGroundArmFrame = 'normal' | 'walk-1' | 'walk-2' | 'walk-3';

function getCurrentSuperArmGroundArmFrame(player: Pick<HeroEntity, 'vx' | 'walkFrame'>): SuperArmGroundArmFrame {
  if (Math.abs(player.vx) <= 12) return 'normal';
  const parentWalkFrame = (player.walkFrame % 4) + 1;
  return parentWalkFrame === 1 ? 'walk-1' : parentWalkFrame === 3 ? 'walk-3' : 'walk-2';
}

/**
 * Mirrors the assignments made by MegaManBase.finalCheck() on grounded
 * stand/walk labels. Call before movement (to retain the departing pose) and
 * after collision resolution (to capture a landing pose in the same tick).
 */
export function updateSuperArmGroundArmFrame(
  player: Pick<HeroEntity,
    'type' | 'onGround' | 'slideEndX' | 'climbingVine' | 'shootAnimTimer' |
    'superArmCarry' | 'superArmRetainedArmFrame' | 'superArmGroundArmFrame' | 'vx' | 'walkFrame'
  >,
): void {
  if (player.type !== 'megaman' && player.type !== 'bass') return;
  if (
    !player.onGround || player.slideEndX !== undefined || player.climbingVine ||
    player.superArmCarry || player.shootAnimTimer > 0
  ) return;
  // In this eligible state the source parent label is stand or walk-N, so
  // finalCheck() replaces any prior custom arm frame with its grounded pose.
  player.superArmRetainedArmFrame = undefined;
  player.superArmGroundArmFrame = getCurrentSuperArmGroundArmFrame(player);
}

/** A new source shootStart() replaces any previous transient Super Arm throw pose. */
export function setMegaManArmFrame(
  player: Pick<HeroEntity, 'superArmRetainedArmFrame' | 'superArmThrowTimer' | 'superArmAirThrowPose'>,
  frame: MegaManArmFrame,
): void {
  player.superArmRetainedArmFrame = frame;
  player.superArmThrowTimer = 0;
  player.superArmAirThrowPose = undefined;
}

/**
 * MegaManBase.finalCheck() only restores the arm on stand/step/walk parent
 * labels. On jump, climb, and other labels it leaves the previous arm frame
 * untouched, so the web state must retain the explicit Super Arm throw pose.
 */
export function shouldReleaseSuperArmRetainedArmFrame(player: SuperArmPose): boolean {
  if (player.type !== 'megaman' && player.type !== 'bass') return true;
  if (player.superArmCarry || player.shootAnimTimer > 0 || !player.onGround) return false;
  const parent = getSuperArmParentFrameLabel(player);
  return parent === 'stand' || /^walk-[1-4]$/.test(parent);
}

/** Resolves MegaManArm's source frame for carry, throw, shooting and movement. */
export function getSuperArmArmFrameLabel(
  player: SuperArmPose,
  walking = player.onGround && Math.abs(player.vx) > 12,
  shooting = player.shootAnimTimer > 0,
): string {
  if (player.type !== 'megaman' && player.type !== 'bass') return 'normal';
  if (player.superArmCarry) return 'superArm';
  if ((player.superArmThrowTimer ?? 0) > 0) return player.onGround ? 'standThrow' : 'throw';
  if (player.superArmRetainedArmFrame) return player.superArmRetainedArmFrame;
  if (player.superArmAirThrowPose === true && !player.onGround) return 'throw';
  if (shooting) return 'shoot';
  if (
    player.onGround && player.slideEndX === undefined && !player.climbingVine &&
    !player.superArmRetainedArmFrame
  ) return getCurrentSuperArmGroundArmFrame(player);
  if (player.superArmGroundArmFrame) return player.superArmGroundArmFrame;
  if (walking) return getCurrentSuperArmGroundArmFrame(player);
  return 'normal';
}

/**
 * Source MegaManBase.finalCheck() carried-item transform, expressed as the
 * Brick MovieClip's draw origin. Keep this shared by render and throw spawn.
 */
export function getSuperArmCarriedBrickPosition(
  player: Pick<HeroEntity, 'x' | 'y' | 'facing'>,
  arm: ArmSubClipTransform,
  armHeight: number,
): { x: number; y: number } {
  return {
    x: player.x - TILE_SIZE / 2 + (Math.abs(arm.x) + 4) * player.facing,
    y: player.y - Math.abs(arm.y) - armHeight - TILE_SIZE + 10,
  };
}

/** Projectile entities store the Brick center; carried Brick rendering uses its draw origin. */
export function getSuperArmProjectileCenter(
  brickDrawOrigin: { x: number; y: number },
): { x: number; y: number } {
  return { x: brickDrawOrigin.x + 16, y: brickDrawOrigin.y + 16 };
}

