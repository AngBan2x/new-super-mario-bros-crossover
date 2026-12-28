/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TILE_SIZE } from '../data/catalog';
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
