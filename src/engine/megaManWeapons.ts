/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HeroEntity, SubWeaponId } from '../types';
import { getMegaManEnergyKey } from './megaManEnergy';

/**
 * MegaManBase.WEAPON_VEC_DEF order, restricted to weapons whose firing
 * behavior is already implemented in this port. Unsupported original weapons
 * are intentionally omitted until their complete behavior is ported.
 */
const WEAPON_SELECTION_ORDER: readonly SubWeaponId[] = [
  'none',
  'super_arm',
  'metal_blade',
  'hard_knuckle',
  'pharaoh_shot',
  'charge_kick',
  'flame_blast',
  'water_shield',
  'screw_crusher',
  'rush_coil',
];

const MEGAMAN_ENERGY_BAR_LOWER_SKINS = new Set([1, 4, 7, 9, 11, 17, 21, 22]);
const BASS_ENERGY_BAR_LOWER_SKINS = new Set([1, 4, 6, 8, 11, 14]);

const WEAPON_ICON_FRAMES: Partial<Record<SubWeaponId, string>> = {
  super_arm: 'superArm',
  metal_blade: 'metalBlade',
  hard_knuckle: 'hardKnuckle',
  pharaoh_shot: 'pharaohShot',
  charge_kick: 'chargeKick',
  flame_blast: 'flameBlast',
  water_shield: 'waterShield',
  screw_crusher: 'screwCrusher',
  rush_coil: 'rushCoil',
};

export function getMegaManSelectableWeapons(player: HeroEntity): SubWeaponId[] {
  if (player.type !== 'megaman' && player.type !== 'bass') return [];
  return WEAPON_SELECTION_ORDER.filter((weapon) =>
    weapon === 'none' ||
    (weapon !== 'rush_coil' || player.type === 'megaman') &&
      player.unlockedWeapons.includes(weapon)
  );
}

/** MegaManBase.pressSelBtn() calls updateWeaponsVec(-1): selection wraps backward. */
export function cycleMegaManPrimaryWeapon(player: HeroEntity, direction: -1 | 1 = -1): SubWeaponId {
  const weapons = getMegaManSelectableWeapons(player);
  if (weapons.length === 0) return 'none';

  const currentIndex = weapons.indexOf(player.subWeapon);
  const baseIndex = currentIndex < 0 ? 0 : currentIndex;
  const nextWeapon = weapons[(baseIndex + direction + weapons.length) % weapons.length];

  player.subWeapon = nextWeapon;
  player.megaManPrimaryEnergyWeapon = getMegaManEnergyKey(nextWeapon);
  return nextWeapon;
}

export function getMegaManWeaponIconFrame(weapon: SubWeaponId): string | undefined {
  return WEAPON_ICON_FRAMES[weapon];
}

/** MegaManEnergyBar.checkYPos(): skin-specific vertical adjustment from AS3. */
export function getMegaManEnergyBarY(player: HeroEntity): number {
  const lowerSkins = player.type === 'megaman'
    ? MEGAMAN_ENERGY_BAR_LOWER_SKINS
    : BASS_ENERGY_BAR_LOWER_SKINS;
  return lowerSkins.has(player.skinNum) ? 78 : 70;
}
