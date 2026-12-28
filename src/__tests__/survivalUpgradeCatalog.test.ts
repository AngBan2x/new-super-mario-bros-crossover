import { describe, expect, it } from 'vitest';
import {
  chooseSurvivalMaxTierFallback,
  getSurvivalCharacterUpgradeCatalog,
  SURVIVAL_CHARACTER_UPGRADE_CATALOGS,
} from '../engine/survivalUpgradeCatalog';

describe('Survival character upgrade catalog', () => {
  it('contains all ten playable character source catalogs', () => {
    expect(Object.keys(SURVIVAL_CHARACTER_UPGRADE_CATALOGS).sort()).toEqual([
      'bass', 'bill', 'link', 'luigi', 'mario', 'megaman', 'ryu', 'samus', 'simon', 'sophia',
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
    const megaman = getSurvivalCharacterUpgradeCatalog('megaman');
    expect(megaman?.startWithUpgrades).toEqual(['UPG_rushCoil']);
    expect(megaman?.mushroomUpgrades).toEqual(['UPG_chargeShot']);
    expect(megaman?.classicMushroomUpgrades).toEqual(['UPG_chargeShot']);
    expect(getSurvivalCharacterUpgradeCatalog('link')?.classicFireFlowerUpgrades).toEqual([
      'UPG_redRing', 'UPG_magicBoomerang', 'UPG_magicSword', 'UPG_bombBag', 'UPG_quiver',
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('link')?.classicFireFlowerLossUpgrades).toEqual([
      'UPG_redRing', 'UPG_magicBoomerang', 'UPG_magicSword',
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('samus')?.classicFireFlowerLossUpgrades).toEqual([
      'UPG_screwAttack',
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('sophia')?.classicFireFlowerLossUpgrades).toEqual([
      'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('ryu')?.classicFireFlowerLossUpgrades).toEqual([]);
    expect(megaman?.tiers[0]).not.toContain('UPG_rushCoil');
    expect(megaman?.tiers[0]).not.toContain('UPG_chargeShot');
    expect(getSurvivalCharacterUpgradeCatalog('bass')?.startWithUpgrades).toEqual([]);
    expect(getSurvivalCharacterUpgradeCatalog('bass')?.mushroomUpgrades).toEqual([]);
    expect(getSurvivalCharacterUpgradeCatalog('bass')?.classicMushroomUpgrades).toEqual(['UPG_chargeShot']);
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
    expect(getSurvivalCharacterUpgradeCatalog('megaman')?.replaceableUpgrades).not.toHaveProperty('UPG_rushCoil');
    expect(getSurvivalCharacterUpgradeCatalog('megaman')?.replaceableUpgrades).toEqual(
      getSurvivalCharacterUpgradeCatalog('bass')?.replaceableUpgrades
    );
  });

  it('preserves the original max-tier reward for every supported character', () => {
    const expected: Record<string, string[]> = {
      link: ['REG_arrowAmmo', 'REG_bombAmmo'],
      megaman: ['REG_weaponEnergyBig'],
      bass: ['REG_weaponEnergyBig'],
      samus: ['REG_missileAmmo'],
      sophia: ['REG_homingMissileAmmo', 'REG_missileAmmo'],
    };
    for (const [character, rewards] of Object.entries(expected)) {
      expect(getSurvivalCharacterUpgradeCatalog(character)?.maxTierFallbacks).toEqual(rewards);
    }
    for (const character of ['mario', 'luigi', 'simon', 'bill', 'ryu']) {
      expect(getSurvivalCharacterUpgradeCatalog(character)?.maxTierFallbacks).toEqual([]);
      expect(chooseSurvivalMaxTierFallback(character, () => 0)).toBeNull();
    }
  });

  it('chooses the source-defined random reward and keeps single rewards deterministic', () => {
    expect(chooseSurvivalMaxTierFallback('link', () => 0)).toBe('REG_arrowAmmo');
    expect(chooseSurvivalMaxTierFallback('link', () => 0.5)).toBe('REG_bombAmmo');
    expect(chooseSurvivalMaxTierFallback('sophia', () => 0)).toBe('REG_homingMissileAmmo');
    expect(chooseSurvivalMaxTierFallback('sophia', () => 0.5)).toBe('REG_missileAmmo');
    expect(chooseSurvivalMaxTierFallback('megaman', () => 0.99)).toBe('REG_weaponEnergyBig');
    expect(chooseSurvivalMaxTierFallback('unknown', () => 0)).toBeNull();
  });

  it('returns null for unsupported character identifiers', () => {
    expect(getSurvivalCharacterUpgradeCatalog('unknown')).toBeNull();
  });

  it('returns defensive copies of catalog collections', () => {
    const catalog = getSurvivalCharacterUpgradeCatalog('sophia')!;
    expect(catalog.tiers).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.tiers);
    expect(catalog.replaceableUpgrades).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.replaceableUpgrades);
    expect(catalog.maxTierFallbacks).not.toBe(SURVIVAL_CHARACTER_UPGRADE_CATALOGS.sophia.maxTierFallbacks);
  });
});
