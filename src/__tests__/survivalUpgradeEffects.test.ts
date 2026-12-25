import { describe, expect, it } from 'vitest';
import { CHAR_ORDER } from '../data/catalog';
import { getSurvivalCharacterUpgradeCatalog } from '../engine/survivalUpgradeCatalog';
import {
  getDirectSurvivalUpgradeEffects,
  hasDirectSurvivalUpgradeEffect,
  recordDirectSurvivalUpgradePickup,
} from '../engine/survivalUpgradeEffects';

describe('direct Survival upgrade effect allowlist', () => {
  it('covers every active Survival tier with a direct character pickup effect', () => {
    for (const character of CHAR_ORDER) {
      const catalog = getSurvivalCharacterUpgradeCatalog(character);
      if (!catalog) continue;
      const missing = catalog.tiers.flat().filter(upgrade =>
        !hasDirectSurvivalUpgradeEffect(character, upgrade)
      );
      expect(missing, `missing direct effects for ${character}`).toEqual([]);
    }
  });

  it('contains only explicit character-specific pickup effects', () => {
    expect(getDirectSurvivalUpgradeEffects('mario')).toEqual(['UPG_fireFlower']);
    expect(getDirectSurvivalUpgradeEffects('luigi')).toEqual(['UPG_fireFlower']);
    expect(getDirectSurvivalUpgradeEffects('bill')).toEqual([
      'UPG_laser', 'UPG_flare', 'UPG_machine', 'UPG_spread',
    ]);
    expect(getDirectSurvivalUpgradeEffects('link')).toEqual([
      'UPG_magicBoomerang', 'UPG_bow', 'UPG_redRing', 'UPG_magicSword', 'UPG_bombBag', 'UPG_quiver',
    ]);
    const megaManWeapons = [
      'UPG_superArm', 'UPG_metalBlade', 'UPG_hardKnuckle', 'UPG_pharaohShot',
      'UPG_chargeKick', 'UPG_flameBlast', 'UPG_magmaBazooka', 'UPG_waterShield', 'UPG_screwCrusher',
      'UPG_energyBalancer',
    ];
    expect(getDirectSurvivalUpgradeEffects('megaman')).toEqual(megaManWeapons);
    expect(getDirectSurvivalUpgradeEffects('bass')).toEqual(megaManWeapons);
    expect(getDirectSurvivalUpgradeEffects('samus')).toEqual([
      'UPG_iceBeam', 'UPG_waveBeam', 'UPG_variaSuit', 'UPG_screwAttack', 'UPG_missileExpansion',
    ]);
    expect(getDirectSurvivalUpgradeEffects('simon')).toEqual([
      'UPG_whipLevel3', 'UPG_dagger', 'UPG_holyWater', 'UPG_stopWatch', 'UPG_cross', 'UPG_axe', 'UPG_double', 'UPG_triple',
    ]);
    expect(getDirectSurvivalUpgradeEffects('ryu')).toEqual([
      'UPG_swordExtension', 'UPG_shuriken', 'UPG_artOfFireWheel',
      'UPG_windmillShuriken', 'UPG_fireDragonBall', 'UPG_jumpSlash', 'UPG_scroll',
    ]);
    expect(getDirectSurvivalUpgradeEffects('sophia')).toEqual([
      'UPG_hover', 'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb',
    ]);
  });

  it('does not promote bundle-only or missing effects into direct candidates', () => {
    expect(hasDirectSurvivalUpgradeEffect('bill', 'UPG_rapid1')).toBe(false);
    expect(hasDirectSurvivalUpgradeEffect('bill', 'UPG_rapid2')).toBe(false);
    expect(hasDirectSurvivalUpgradeEffect('link', 'UPG_redRing')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('megaman', 'UPG_energyBalancer')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('bass', 'UPG_energyBalancer')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('samus', 'UPG_variaSuit')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('samus', 'UPG_screwAttack')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('simon', 'UPG_dagger')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('simon', 'UPG_whipLevel3')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('simon', 'UPG_triple')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('bill', 'UPG_flare')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('ryu', 'UPG_swordExtension')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('ryu', 'UPG_artOfFireWheel')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('ryu', 'UPG_windmillShuriken')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('ryu', 'UPG_fireDragonBall')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('ryu', 'UPG_jumpSlash')).toBe(true);
  });

  it('requires both a matching character and a matching pickup identifier', () => {
    expect(hasDirectSurvivalUpgradeEffect('mario', 'UPG_fireFlower')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('luigi', 'UPG_fireFlower')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('link', 'UPG_fireFlower')).toBe(false);
    expect(hasDirectSurvivalUpgradeEffect('link', 'UPG_bow')).toBe(true);
    expect(hasDirectSurvivalUpgradeEffect('sophia', 'UPG_bow')).toBe(false);
    expect(hasDirectSurvivalUpgradeEffect('unknown' as never, 'UPG_bow')).toBe(false);
  });

  it('returns copies rather than exposing the internal allowlist', () => {
    const effects = getDirectSurvivalUpgradeEffects('link');
    effects.push('UPG_allowlistMutationProbe');
    expect(getDirectSurvivalUpgradeEffects('link')).not.toContain('UPG_allowlistMutationProbe');
  });

  it('records canonical source IDs only for implemented character-matched pickups', () => {
    expect(recordDirectSurvivalUpgradePickup('mario', 'UPG_fireFlower', [])).toEqual(['UPG_fireFlower']);
    expect(recordDirectSurvivalUpgradePickup('luigi', 'UPG_fireFlower', [])).toEqual(['UPG_fireFlower']);
    expect(recordDirectSurvivalUpgradePickup('megaman', 'UPG_energyBalancer', [])).toEqual(['UPG_energyBalancer']);
    expect(recordDirectSurvivalUpgradePickup('bass', 'UPG_energyBalancer', [])).toEqual(['UPG_energyBalancer']);
    expect(recordDirectSurvivalUpgradePickup('bill', 'UPG_flare', [])).toEqual(['UPG_flare']);
    expect(recordDirectSurvivalUpgradePickup('bill', 'UPG_rapid1', [])).toEqual([]);
    expect(recordDirectSurvivalUpgradePickup('link', 'UPG_redRing', [])).toEqual(['UPG_redRing']);
    expect(recordDirectSurvivalUpgradePickup('link', 'UPG_bow', [])).toEqual(['UPG_bow']);
    expect(recordDirectSurvivalUpgradePickup('link', 'UPG_bow', ['UPG_bow'])).toEqual(['UPG_bow']);
    expect(recordDirectSurvivalUpgradePickup('link', 'UPG_magicBoomerang', [])).toEqual(['UPG_magicBoomerang']);
    expect(recordDirectSurvivalUpgradePickup('link', 'UPG_magicSword', [])).toEqual(['UPG_magicSword']);
    expect(recordDirectSurvivalUpgradePickup('ryu', 'UPG_swordExtension', [])).toEqual(['UPG_swordExtension']);
    expect(recordDirectSurvivalUpgradePickup('ryu', 'UPG_artOfFireWheel', [])).toEqual(['UPG_artOfFireWheel']);
    expect(recordDirectSurvivalUpgradePickup('ryu', 'UPG_windmillShuriken', [])).toEqual(['UPG_windmillShuriken']);
    expect(recordDirectSurvivalUpgradePickup('ryu', 'UPG_fireDragonBall', [])).toEqual(['UPG_fireDragonBall']);
    expect(recordDirectSurvivalUpgradePickup('ryu', 'UPG_jumpSlash', [])).toEqual(['UPG_jumpSlash']);
    expect(recordDirectSurvivalUpgradePickup('samus', 'UPG_iceBeam', [])).toEqual(['UPG_iceBeam']);
    expect(recordDirectSurvivalUpgradePickup('samus', 'UPG_waveBeam', [])).toEqual(['UPG_waveBeam']);
    expect(recordDirectSurvivalUpgradePickup('samus', 'UPG_variaSuit', [])).toEqual(['UPG_variaSuit']);
    expect(recordDirectSurvivalUpgradePickup('samus', 'UPG_screwAttack', [])).toEqual(['UPG_screwAttack']);
    expect(recordDirectSurvivalUpgradePickup('simon', 'UPG_axe', [])).toEqual(['UPG_axe']);
    expect(recordDirectSurvivalUpgradePickup('simon', 'UPG_double', [])).toEqual(['UPG_double']);
    expect(recordDirectSurvivalUpgradePickup('samus', 'UPG_bow', [])).toEqual([]);
  });

  it('does not claim full coverage of any character catalog', () => {
    for (const character of CHAR_ORDER) {
      const catalog = getSurvivalCharacterUpgradeCatalog(character);
      expect(catalog, `missing catalog for ${character}`).not.toBeNull();
      if (!catalog) continue;
      const direct = getDirectSurvivalUpgradeEffects(character);
      expect(direct.every((upgrade) =>
        catalog.tiers.some((tier) => tier.includes(upgrade)) ||
        Object.values(catalog.replaceableUpgrades).includes(upgrade)
      )).toBe(true);
    }
  });
});
