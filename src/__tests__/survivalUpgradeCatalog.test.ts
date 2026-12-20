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
      ['LINK_MAGIC_BOOMERANG', 'LINK_BOW', 'LINK_RED_RING', 'LINK_MAGIC_SWORD'],
      ['LINK_BOMB_BAG', 'LINK_QUIVER'],
    ]);
    expect(getSurvivalCharacterUpgradeCatalog('simon')?.tiers).toEqual([
      ['SIMON_WHIP_LEVEL_3'],
      ['SIMON_DAGGER', 'SIMON_HOLY_WATER', 'SIMON_STOP_WATCH', 'SIMON_CROSS', 'SIMON_AXE', 'SIMON_DOUBLE'],
    ]);
  });

  it('keeps initial and mushroom upgrades separate from obtainable tiers', () => {
    const megaMan = getSurvivalCharacterUpgradeCatalog('megaMan');
    expect(megaMan?.startWithUpgrades).toEqual(['MM_RUSH_COIL']);
    expect(megaMan?.mushroomUpgrades).toEqual(['MM_CHARGE_SHOT']);
    expect(megaMan?.tiers[0]).not.toContain('MM_RUSH_COIL');
    expect(megaMan?.tiers[0]).not.toContain('MM_CHARGE_SHOT');
  });

  it('preserves source replacement relationships', () => {
    expect(getSurvivalCharacterUpgradeCatalog('sophia')?.replaceableUpgrades).toEqual({
      SOPHIA_WALL_CLIMB: 'SOPHIA_CEILING_CLIMB',
    });
    expect(getSurvivalCharacterUpgradeCatalog('simon')?.replaceableUpgrades).toEqual({
      SIMON_DOUBLE: 'SIMON_TRIPLE',
    });
    expect(getSurvivalCharacterUpgradeCatalog('bill')?.replaceableUpgrades.BILL_RAPID_1).toBe('BILL_RAPID_2');
    expect(getSurvivalCharacterUpgradeCatalog('megaMan')?.replaceableUpgrades.MM_RUSH_COIL).toBe('MM_ENERGY_BALANCER');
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
