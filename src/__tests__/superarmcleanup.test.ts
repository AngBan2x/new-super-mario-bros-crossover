import { describe, expect, it } from 'vitest';
import { createHeroEntity } from '../engine/levels';

describe('Super Arm carry lifecycle', () => {
  it('does not transfer a carried Brick into a newly created hero while preserving weapon unlocks', () => {
    const previous = createHeroEntity('megaman', 0, 100, 200);
    previous.superArmCarry = { variant: 'brown' };
    previous.unlockedWeapons.push('super_arm');
    previous.megaManWeaponEnergy.superArm = 64;

    const next = createHeroEntity('megaman', 0, 120, 200, previous);
    expect(next.superArmCarry).toBeUndefined();
    expect(next.unlockedWeapons).toContain('super_arm');
    expect(next.megaManWeaponEnergy.superArm).toBe(64);
  });
});
