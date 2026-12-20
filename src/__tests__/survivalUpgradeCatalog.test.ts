import { describe, expect, it } from 'vitest';
import {
  getSurvivalCharacterUpgradeCatalog,
  SURVIVAL_CHARACTER_UPGRADE_CATALOGS,
} from '../engine/survivalUpgradeCatalog';

describe('Survival character upgrade catalog', () => {
  it('contains all ten playable character source catalogs', () => {
    expect(Object.keys(SURVIVAL_CHARACTER_UPGRADE_CATALOGS).sort()).toEqual([
      'bass', 'bill', 'link', 'luigi', 'mario', 'megaMan', 'ryu', 'samus', 'simon', 'sophia',
    ]);
  });

  it('preserves active tier boundaries without importing commented historical tiers', () => {
    expect(getSurvivalCharacterUpgradeCatalog('link')?.tiers).toEqual([
      ['UPG_magicBoomerang', 'UPG_bow', 'UPG_redRing', 'UPG_magicSword'],
      ['UPG_bombBag', 'UPG_quiver'],
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('simon')?.tiers).toEqual([
      ['UPG_whipLevel3'],
      ['UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross', 'UPG_axe', 'UPG_double'],
    ]);
  });

  it('keeps initial and mushroom upgrades separate from obtainable tiers', () => {
    const megaMan = getSurvivalCharacterUpgradeCatalog('megaMan');
    expect(megaMan?.startWithUpgrades).toEqual(['UPG_rushCoil']);
    expect(megaMan?.mushroomUpgrades).toEqual(['UPG_chargeShot']);
    expect(megaMan?.tiers[0]).not.toContain('UPG_rushCoil');
    expect(megaMan?.tiers[0]).not.toContain('UPG_chargeShot');
    expect(getSurvivalCharacterUpgradeCatalog('bass')?.startWithUpgrades).toEqual([]);
  });

  it('preserves source replacement relationships exactly', () => {
    expect(getSurvivalCharacterUpgradeCatalog('sophia')?.replaceableUpgrades).toEqual({
      UPG_wallClimb: 'UPG_ceilingClimb',
    });
    expect(getSurvivalCharacterUpgradeCatalog('simon')?.replaceableUpgrades).toEqual({
      UPG_double: 'UPG_triple',
    });
    expect(getSurvivalCharacterUpgradeCatalog('bill')?.replaceableUpgrades).toEqual({
      UPG_laser: 'UPG_rapid1',
      UPG_flare: 'UPG_rapid1',
      UPG_machine: 'UPG_rapid1',
      UPG_spread: 'UPG_rapid1',
      UPG_rapid1: 'UPG_rapid2',
    });
    expect(getSurvivalCharacterUpgradeCatalog('megaMan')?.replaceableUpgrades).not.toHaveProperty('UPG_rushCoil');
    expect(getSurvivalCharacterUpgradeCatalog('megaMan')?.replaceableUpgrades).toEqual(
      getSurvivalCharacterUpgradeCatalog('bass')?.replaceableUpgrades
    );
  });

  it('returns null for unsupported character identifiers', () => {
    expect(getSurvivalCharacterUpgradeCatalog('unknown')).toBeNull();
  });

  it('returns defensive copies of catalog collections', () => {
    const catalog = getSurvivalCharacterUpgradeCatalog('sophia')!;
    expect(catalog.tiers).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.tiers);
    expect(catalog.replaceableUpgrades).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.replaceableUpgrades);
  });
});
