import { describe, expect, it } from 'vitest';
import { createHeroEntity } from '../engine/levels';
import { queueMegaManEnergyPickup, spendMegaManWeaponEnergy, updateMegaManEnergyRefill } from '../engine/megaManEnergy';

describe('Mega Man / Bass weapon energy', () => {
  it('initializes only each character s original weapon pools at 112', () => {
    const megaMan = createHeroEntity('megaman', 0, 0, 0);
    const bass = createHeroEntity('bass', 0, 0, 0);
    expect(Object.values(megaMan.megaManWeaponEnergy)).toEqual(Array(11).fill(112));
    expect(Object.values(bass.megaManWeaponEnergy)).toEqual(Array(9).fill(112));
    expect(megaMan.unlockedWeapons).toContain('rush_coil');
    expect([megaMan.ammo, megaMan.maxAmmo, bass.ammo, bass.maxAmmo]).toEqual([0, 0, 0, 0]);
    expect(bass.megaManWeaponEnergy.rushCoil).toBeUndefined();
    expect(bass.megaManWeaponEnergy.rushJet).toBeUndefined();
  });
  it('preserves independent pools and an in-progress refill across level reconstruction', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.megaManWeaponEnergy.metalBlade = 64;
    player.megaManEnergyRefillWeapon = 'metalBlade';
    player.megaManEnergyRefillTicksRemaining = 3;
    player.megaManEnergyRefillTimer = 0.025;
    player.megaManEnergyPickupQueue = [40];
    const rebuilt = createHeroEntity('megaman', 0, 0, 0, player);
    expect(rebuilt.megaManWeaponEnergy.metalBlade).toBe(64);
    expect(rebuilt.megaManEnergyRefillWeapon).toBe('metalBlade');
    expect(rebuilt.megaManEnergyRefillTicksRemaining).toBe(3);
    expect(rebuilt.megaManEnergyRefillTimer).toBe(0.025);
    expect(rebuilt.megaManEnergyPickupQueue).toEqual([40]);
  });

  it('spends supported weapons from independent pools at source costs', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    expect(spendMegaManWeaponEnergy(player, 'metal_blade', 2)).toBe(true);
    expect(spendMegaManWeaponEnergy(player, 'hard_knuckle', 8)).toBe(true);
    expect(spendMegaManWeaponEnergy(player, 'water_shield', 16)).toBe(true);
    expect(player.megaManWeaponEnergy.metalBlade).toBe(110);
    expect(player.megaManWeaponEnergy.hardKnuckle).toBe(104);
    expect(player.megaManWeaponEnergy.waterShield).toBe(96);
    expect(player.megaManWeaponEnergy.pharaohShot).toBe(112);
  });
  it('spends the source Magma Bazooka costs for normal and charged volleys', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.megaManWeaponEnergy.magmaBazooka = 20;
    expect(spendMegaManWeaponEnergy(player, 'magma_bazooka', 2)).toBe(true);
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(18);
    expect(spendMegaManWeaponEnergy(player, 'magma_bazooka', 12)).toBe(true);
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(6);
    expect(spendMegaManWeaponEnergy(player, 'magma_bazooka', 12)).toBe(false);
  });
  it('rejects unavailable Bass weapons and insufficient energy', () => {
    const bass = createHeroEntity('bass', 0, 0, 0);
    expect(spendMegaManWeaponEnergy(bass, 'rush_coil', 4)).toBe(false);
    bass.megaManWeaponEnergy.metalBlade = 1;
    expect(spendMegaManWeaponEnergy(bass, 'metal_blade', 2)).toBe(false);
    expect(bass.megaManWeaponEnergy.pharaohShot).toBe(112);
  });
  it('refills in 4-unit steps and clamps at 112', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.subWeapon = 'metal_blade';
    player.megaManWeaponEnergy.metalBlade = 108;
    queueMegaManEnergyPickup(player, 8);
    updateMegaManEnergyRefill(player, 0.05);
    expect(player.megaManWeaponEnergy.metalBlade).toBe(112);
    expect(player.megaManEnergyRefillWeapon).toBeUndefined();
  });
  it('prioritizes primary before secondary and queues pickups', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.subWeapon = 'metal_blade';
    player.megaManPrimaryEnergyWeapon = 'pharaohShot';
    player.megaManWeaponEnergy.pharaohShot = 108;
    player.megaManWeaponEnergy.metalBlade = 100;
    queueMegaManEnergyPickup(player, 8);
    queueMegaManEnergyPickup(player, 8);
    expect(player.megaManEnergyPickupQueue).toEqual([8]);
    updateMegaManEnergyRefill(player, 0.05);
    expect(player.megaManWeaponEnergy.pharaohShot).toBe(112);
    expect(player.megaManEnergyRefillWeapon).toBe('metalBlade');
    updateMegaManEnergyRefill(player, 0.05);
    expect(player.megaManEnergyRefillWeapon).toBe('metalBlade');
    updateMegaManEnergyRefill(player, 0.05);
    updateMegaManEnergyRefill(player, 0.05);
    expect(player.megaManWeaponEnergy.metalBlade).toBe(108);
    expect(player.megaManEnergyPickupQueue).toEqual([]);
  });
  it('processes pickups collected during a refill in source LIFO order', () => {
    const player = createHeroEntity('megaman', 0, 0, 0);
    player.subWeapon = 'metal_blade';
    player.unlockedWeapons.push('metal_blade', 'pharaoh_shot');
    player.upgrades.push('energyBalancer');
    player.megaManWeaponEnergy.metalBlade = 100;
    player.megaManWeaponEnergy.pharaohShot = 40;

    queueMegaManEnergyPickup(player, 8);
    queueMegaManEnergyPickup(player, 40);
    queueMegaManEnergyPickup(player, 8);
    expect(player.megaManEnergyPickupQueue).toEqual([40, 8]);

    updateMegaManEnergyRefill(player, 0.1);
    expect(player.megaManWeaponEnergy.metalBlade).toBe(108);
    expect(player.megaManEnergyRefillWeapon).toBe('metalBlade');
    expect(player.megaManEnergyRefillTicksRemaining).toBe(1);
    expect(player.megaManEnergyPickupQueue).toEqual([40]);

    updateMegaManEnergyRefill(player, 0.05);
    expect(player.megaManWeaponEnergy.metalBlade).toBe(112);
    expect(player.megaManEnergyRefillWeapon).toBe('pharaohShot');
    expect(player.megaManEnergyRefillTicksRemaining).toBe(10);
    expect(player.megaManEnergyPickupQueue).toEqual([]);
  });

  it('breaks Energy Balancer ties in the source ammo-array order', () => {
    const player = createHeroEntity('bass', 0, 0, 0);
    player.subWeapon = 'none';
    player.upgrades.push('energyBalancer');
    player.unlockedWeapons.push('pharaoh_shot', 'hard_knuckle');
    player.megaManWeaponEnergy.pharaohShot = 40;
    player.megaManWeaponEnergy.hardKnuckle = 40;

    queueMegaManEnergyPickup(player, 8);
    expect(player.megaManEnergyRefillWeapon).toBe('hardKnuckle');
  });

  it('uses Energy Balancer only among unlocked weapons', () => {
    const player = createHeroEntity('bass', 0, 0, 0);
    player.subWeapon = 'none';
    player.upgrades.push('energyBalancer');
    player.unlockedWeapons.push('metal_blade', 'pharaoh_shot');
    player.megaManWeaponEnergy.metalBlade = 40;
    player.megaManWeaponEnergy.pharaohShot = 80;
    queueMegaManEnergyPickup(player, 8);
    expect(player.megaManEnergyRefillWeapon).toBe('metalBlade');
    expect(player.megaManWeaponEnergy.rushCoil).toBeUndefined();
  });
});
