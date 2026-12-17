/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameSettingsState, HeroEntity, MegaManClassicWeaponId, SubWeaponId } from '../types';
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

  'magma_bazooka',

  'water_shield',
  'screw_crusher',
  'rush_coil',
];

const CLASSIC_WEAPON_UPGRADES: Record<MegaManClassicWeaponId, string> = {
  super_arm: 'UPG_superArm',
  metal_blade: 'UPG_metalBlade',
  hard_knuckle: 'UPG_hardKnuckle',
  pharaoh_shot: 'UPG_pharaohShot',
  charge_kick: 'UPG_chargeKick',
  flame_blast: 'UPG_flameBlast',
  magma_bazooka: 'UPG_magmaBazooka',
  water_shield: 'UPG_waterShield',
  screw_crusher: 'UPG_screwCrusher',
};

export const CLASSIC_WEAPON_PREFERENCE_ORDER: readonly MegaManClassicWeaponId[] = [
  'super_arm', 'metal_blade', 'hard_knuckle', 'pharaoh_shot', 'charge_kick', 'flame_blast',
  'magma_bazooka', 'water_shield', 'screw_crusher',
];

export function cycleMegaManClassicWeaponPreference(
  current: MegaManClassicWeaponId,
  direction: -1 | 1,
): MegaManClassicWeaponId {
  const currentIndex = CLASSIC_WEAPON_PREFERENCE_ORDER.indexOf(current);
  const baseIndex = currentIndex < 0 ? 0 : currentIndex;
  return CLASSIC_WEAPON_PREFERENCE_ORDER[
    (baseIndex + direction + CLASSIC_WEAPON_PREFERENCE_ORDER.length) % CLASSIC_WEAPON_PREFERENCE_ORDER.length
  ];
}

const MEGAMAN_ENERGY_BAR_LOWER_SKINS = new Set([1, 4, 7, 9, 11, 17, 21, 22]);
const BASS_ENERGY_BAR_LOWER_SKINS = new Set([1, 4, 6, 8, 11, 14]);

const WEAPON_ICON_FRAMES: Partial<Record<SubWeaponId, string>> = {
  super_arm: 'superArm',
  metal_blade: 'metalBlade',
  hard_knuckle: 'hardKnuckle',
  pharaoh_shot: 'pharaohShot',
  charge_kick: 'chargeKick',

  flame_blast: 'flameBlast',
  magma_bazooka: 'magmaBazooka',

  water_shield: 'waterShield',
  screw_crusher: 'screwCrusher',
  rush_coil: 'rushCoil',
};

/**
 * MegaManBase.secondaryWeapon: Classic Mode exposes only the configured,
 * already-obtained classic weapon. Unsupported port behaviors stay unavailable.
 */
export function getMegaManClassicSecondaryWeapon(
  player: HeroEntity,
  settings: Pick<GameSettingsState, 'powerupMode' | 'megaManWeapon' | 'bassWeapon'>
): SubWeaponId | null {
  if (settings.powerupMode !== 'classic' || (player.type !== 'megaman' && player.type !== 'bass')) return null;

  const preference = player.type === 'megaman' ? settings.megaManWeapon : settings.bassWeapon;
  const upgrade = CLASSIC_WEAPON_UPGRADES[preference];
  if (!player.upgrades.includes(upgrade)) return null;
  const weapon = preference as SubWeaponId;
  if (!WEAPON_SELECTION_ORDER.includes(weapon)) return null;
  if (!player.unlockedWeapons.includes(weapon)) return null;
  return weapon;
}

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
