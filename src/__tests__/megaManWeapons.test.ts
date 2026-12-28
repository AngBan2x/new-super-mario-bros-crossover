import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { createHeroEntity } from '../engine/levels';
import {
  cycleMegaManPrimaryWeapon,
  cycleMegaManClassicWeaponPreference,
  getMegaManClassicSecondaryWeapon,
  getMegaManEnergyBarY,
  getMegaManSelectableWeapons,
  getMegaManWeaponIconFrame,
} from '../engine/megaManWeapons';

describe('Mega Man / Bass primary weapon selection', () => {
  it('cycles Classic Mode weapon preferences in the complete source order', () => {
    expect(cycleMegaManClassicWeaponPreference('metal_blade', 1)).toBe('hard_knuckle');
    expect(cycleMegaManClassicWeaponPreference('flame_blast', 1)).toBe('magma_bazooka');
    expect(cycleMegaManClassicWeaponPreference('magma_bazooka', 1)).toBe('water_shield');
    expect(cycleMegaManClassicWeaponPreference('water_shield', 1)).toBe('screw_crusher');
    expect(cycleMegaManClassicWeaponPreference('super_arm', -1)).toBe('screw_crusher');
  });

  it('places Magma Bazooka after Flame Blast in the original primary selection order', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['water_shield', 'magma_bazooka', 'flame_blast'];
    expect(getMegaManSelectableWeapons(player)).toEqual([
      'none', 'flame_blast', 'magma_bazooka', 'water_shield',
    ]);
    expect(getMegaManWeaponIconFrame('magma_bazooka')).toBe('magmaBazooka');
  });

  it('resolves the configured classic secondary only after that character obtains the upgrade', () => {
    const megaMan = createHeroEntity('megaman', 0, 0, 0);
    megaMan.unlockedWeapons = ['metal_blade'];
    const classicSettings = { ...DEFAULT_SETTINGS, powerupMode: 'classic' as const };
    expect(getMegaManClassicSecondaryWeapon(megaMan, classicSettings)).toBeNull();
    megaMan.upgrades.push('UPG_metalBlade');
    expect(getMegaManClassicSecondaryWeapon(megaMan, classicSettings)).toBe('metal_blade');
    expect(getMegaManClassicSecondaryWeapon(megaMan, DEFAULT_SETTINGS)).toBeNull();

    const bass = createHeroEntity('bass', 0, 0, 0);
    bass.unlockedWeapons = ['water_shield'];
    bass.upgrades.push('UPG_waterShield');
    expect(getMegaManClassicSecondaryWeapon(bass, { ...DEFAULT_SETTINGS, powerupMode: 'classic' })).toBe('water_shield');
  });

  it('does not expose classic secondary weapons in Modern Mode or unsupported behaviors', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['metal_blade'];
    player.upgrades.push('UPG_metalBlade');
    expect(getMegaManClassicSecondaryWeapon(player, DEFAULT_SETTINGS)).toBeNull();
    player.unlockedWeapons.push('magma_bazooka');
    player.upgrades.push('UPG_magmaBazooka');
    expect(getMegaManClassicSecondaryWeapon(player, {
      ...DEFAULT_SETTINGS, powerupMode: 'classic', megaManWeapon: 'magma_bazooka',
    })).toBe('magma_bazooka');
  });

  it('follows the original weapon order and cycles backward from the default weapon', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['rush_coil', 'metal_blade', 'pharaoh_shot', 'water_shield', 'screw_crusher'];

    expect(getMegaManSelectableWeapons(player)).toEqual([
      'none', 'metal_blade', 'pharaoh_shot', 'water_shield', 'screw_crusher', 'rush_coil',
    ]);
    expect(cycleMegaManPrimaryWeapon(player)).toBe('rush_coil');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('screw_crusher');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('water_shield');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('pharaoh_shot');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('metal_blade');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('none');
  });

  it('cycles forward with the Special button direction while retaining backward selection by default', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['metal_blade', 'pharaoh_shot'];
    expect(cycleMegaManPrimaryWeapon(player, 1)).toBe('metal_blade');
    expect(cycleMegaManPrimaryWeapon(player)).toBe('none');
  });

  it('places Charge Kick after Pharaoh Shot and resolves its original HUD icon', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['pharaoh_shot', 'charge_kick'];
    expect(getMegaManSelectableWeapons(player)).toEqual(['none', 'pharaoh_shot', 'charge_kick']);
    expect(cycleMegaManPrimaryWeapon(player)).toBe('charge_kick');
    expect(getMegaManWeaponIconFrame('charge_kick')).toBe('chargeKick');
    player.unlockedWeapons.push('magma_bazooka');
    expect(getMegaManSelectableWeapons(player)).toEqual(['none', 'pharaoh_shot', 'charge_kick', 'magma_bazooka']);
    expect(getMegaManWeaponIconFrame('magma_bazooka')).toBe('magmaBazooka');
  });

  it('keeps Rush Coil unavailable to Bass and excludes weapons without ported behavior', () => {
    const bass = createHeroEntity('bass', 0, 0, 0);
    bass.unlockedWeapons = [
      'rush_coil', 'metal_blade', 'hard_knuckle', 'pharaoh_shot',
      'flame_blast', 'water_shield', 'screw_crusher',
    ];
    expect(getMegaManSelectableWeapons(bass)).toEqual([
      'none', 'metal_blade', 'hard_knuckle', 'pharaoh_shot',
      'flame_blast', 'water_shield', 'screw_crusher',
    ]);
  });

  it('updates the primary energy target and resolves the original HUD icon frames', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.unlockedWeapons = ['metal_blade', 'rush_coil'];
    expect(cycleMegaManPrimaryWeapon(player)).toBe('rush_coil');
    expect(player.megaManPrimaryEnergyWeapon).toBe('rushCoil');
    expect(getMegaManWeaponIconFrame('metal_blade')).toBe('metalBlade');
    expect(getMegaManWeaponIconFrame('rush_coil')).toBe('rushCoil');
    expect(getMegaManWeaponIconFrame('none')).toBeUndefined();
  });

  it('matches original Mega Man and Bass energy-bar skin offsets', () => {
    const megaMan = createHeroEntity('megaman', 1, 0, 0);
    const bass = createHeroEntity('bass', 6, 0, 0);
    expect(getMegaManEnergyBarY(megaMan)).toBe(78);
    expect(getMegaManEnergyBarY(bass)).toBe(78);
    megaMan.skinNum = 0;
    bass.skinNum = 0;
    expect(getMegaManEnergyBarY(megaMan)).toBe(70);
    expect(getMegaManEnergyBarY(bass)).toBe(70);
  });
});
