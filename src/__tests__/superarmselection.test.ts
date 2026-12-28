import { describe, expect, it } from 'vitest';
import { applyPickupToHero } from '../engine/combat';
import {
  cycleMegaManPrimaryWeapon,
  getMegaManSelectableWeapons,
  getMegaManWeaponIconFrame,
} from '../engine/megaManWeapons';
import { GameState, HeroEntity } from '../types';

function setup(type: 'megaman' | 'bass') {
  const player = {
    type, x: 100, y: 100, height: 32, subWeapon: 'none',
    upgrades: [], unlockedWeapons: [], megaManWeaponEnergy: { superArm: 112 },
    megaManWeaponEnergyMax: 112,
  } as unknown as HeroEntity;
  const state = { player, effects: [], score: 0 } as unknown as GameState;
  return { player, state };
}

describe('Super Arm weapon selection', () => {
  it.each(['megaman', 'bass'] as const)('unlocks and selects Super Arm for %s', (type) => {
    const { player, state } = setup(type);
    applyPickupToHero(state, 'UPG_superArm');

    expect(player.upgrades).toContain('UPG_superArm');
    expect(player.unlockedWeapons).toContain('super_arm');
    expect(getMegaManSelectableWeapons(player)).toEqual(['none', 'super_arm']);

    expect(cycleMegaManPrimaryWeapon(player, 1)).toBe('super_arm');
    expect(player.megaManPrimaryEnergyWeapon).toBe('superArm');
    expect(getMegaManWeaponIconFrame('super_arm')).toBe('superArm');
  });
});
