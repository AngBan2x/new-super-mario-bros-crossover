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
      ['UPG_bomb_BAG', 'UPG_quiver'],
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
  });

  it('preserves source replacement relationships', () => {
    expect(getSurvivalCharacterUpgradeCatalog('sophia')?.replaceableUpgrades).toEqual({
      UPG_wallClimb: 'UPG_ceilingClimb',
    });
    expect(getSurvivalCharacterUpgradeCatalog('simon')?.replaceableUpgrades).toEqual({
      UPG_double: 'UPG_triple',
    });
    expect(getSurvivalCharacterUpgradeCatalog('bill')?.replaceableUpgrades.UPG_rapid1).toBe('UPG_rapid2');
    expect(getSurvivalCharacterUpgradeCatalog('megaMan')?.replaceableUpgrades.UPG_rushCoil).toBe('UPG_energyBalancer');
  });

  it('returns null for unsupported character identifiers', () => {
    expect(getSurvivalCharacterUpgradeCatalog('unknown')).toBeNull();
  });

  it('does not share mutable arrays or replacement maps between catalog consumers', () => {
    const catalog = getSurvivalCharacterUpgradeCatalog('sophia')!;
    expect(catalog.tiers).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.tiers);
    expect(catalog.replaceableUpgrades).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.replaceableUpgrades);
  });
});
