import { describe, expect, it } from 'vitest';
import { createHeroEntity, getHeroDeathCarry, getHeroReconstructionCarry } from '../engine/levels';

describe('Survival character progression carry', () => {
  it('preserves upgrade and weapon state when a fallen character is selected again', () => {
    const player = createHeroEntity('link', 0, 100, 100);
    player.upgrades = ['bow', 'bombBag', 'quiver'];
    player.unlockedWeapons = ['bow', 'bomb'];
    player.linkBombAmmo = 7;
    player.linkBombAmmoMax = 40;
    player.linkArrowAmmo = 11;
    player.linkArrowAmmoMax = 40;

    const deathCarry = getHeroDeathCarry(player);
    const resumed = createHeroEntity('link', 0, 100, 100, deathCarry);

    expect(resumed.upgrades).toEqual(['bow', 'bombBag', 'quiver']);
    expect(resumed.unlockedWeapons).toEqual(['bow', 'bomb']);
    expect(resumed.linkBombAmmo).toBe(7);
    expect(resumed.linkBombAmmoMax).toBe(40);
    expect(resumed.linkArrowAmmo).toBe(11);
    expect(resumed.linkArrowAmmoMax).toBe(40);
  });

  it('preserves current upgrades across same-character stage reconstruction', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.upgrades = ['UPG_hover', 'crusher', 'UPG_wallClimb'];
    player.sophiaViewedUpgrades = ['UPG_ceilingClimb'];
    player.sophiaAvailableUpgrades = ['UPG_crusher'];

    const carry = getHeroReconstructionCarry(player);
    const rebuilt = createHeroEntity('sophia', 0, 100, 100, carry);

    expect(rebuilt.upgrades).toEqual(['UPG_hover', 'crusher', 'UPG_wallClimb']);
    expect(rebuilt.sophiaViewedUpgrades).toEqual(['UPG_ceilingClimb']);
    expect(rebuilt.sophiaAvailableUpgrades).toEqual(['UPG_crusher']);
  });

  it('preserves canonical Survival pickup IDs across death and stage reconstruction', () => {
    const player = createHeroEntity('link', 0, 100, 100);
    player.survivalObtainedUpgrades = ['UPG_bow', 'UPG_quiver'];

    const deathCarry = getHeroDeathCarry(player);
    const reconstructionCarry = getHeroReconstructionCarry(player);
    player.survivalObtainedUpgrades.push('UPG_bombBag');

    expect(deathCarry.survivalObtainedUpgrades).toEqual(['UPG_bow', 'UPG_quiver']);
    expect(reconstructionCarry.survivalObtainedUpgrades).toEqual(['UPG_bow', 'UPG_quiver']);

    const resumed = createHeroEntity('link', 0, 100, 100, deathCarry);
    expect(resumed.survivalObtainedUpgrades).toEqual(['UPG_bow', 'UPG_quiver']);
  });

  it('does not carry Survival pickup IDs when switching characters', () => {
    const player = createHeroEntity('link', 0, 100, 100);
    player.survivalObtainedUpgrades = ['UPG_bow'];

    const switched = createHeroEntity('samus', 0, 100, 100, getHeroDeathCarry(player));
    expect(switched.survivalObtainedUpgrades).toEqual([]);
  });

  it("does not carry Sophia's viewed upgrades across a character switch", () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.sophiaViewedUpgrades = ['UPG_hover', 'UPG_crusher'];

    const switched = createHeroEntity('link', 0, 100, 100, getHeroDeathCarry(player));
    expect(switched.sophiaViewedUpgrades).toEqual([]);

    const returned = createHeroEntity('sophia', 0, 100, 100, getHeroDeathCarry(switched));
    expect(returned.sophiaViewedUpgrades).toEqual([]);
  });

  it('copies upgrade arrays into the death snapshot', () => {
    const player = createHeroEntity('megaman', 0, 100, 100);
    player.upgrades = ['UPG_superArm', 'UPG_chargeKick'];

    const carry = getHeroDeathCarry(player);
    player.upgrades.push('UPG_metalBlade');

    expect(carry.upgrades).toEqual(['UPG_superArm', 'UPG_chargeKick']);
  });
});
