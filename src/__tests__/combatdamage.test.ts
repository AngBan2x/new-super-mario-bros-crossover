import { describe, expect, it } from 'vitest';
import {
  ATTACK_STRENGTH_MULTIPLIERS,
  applyAttackStrengthToSourceDamage,
  normalizeSourceDamage,
  resolveSourceAttackDamage,
  SOURCE_COMBAT_UNITS_PER_PORT_UNIT,
} from '../engine/combatdamage';

describe('source combat damage normalization', () => {
  it('uses 100 original source units per port damage unit', () => {
    expect(SOURCE_COMBAT_UNITS_PER_PORT_UNIT).toBe(100);
    expect(normalizeSourceDamage(200)).toBe(2);
    expect(normalizeSourceDamage(275)).toBe(2.75);
    expect(normalizeSourceDamage(400)).toBe(4);
  });

  it('resolves the original Magma Bazooka normal and charged damage values', () => {
    const player = { skinNum: 0, powerTier: 0 as const, upgrades: [] };
    expect(resolveSourceAttackDamage('megaman_magma_bazooka', player)).toMatchObject({
      policy: 'finite', sourceDamage: 100,
    });
    expect(resolveSourceAttackDamage('megaman_magma_bazooka_charge', player)).toMatchObject({
      policy: 'finite', sourceDamage: 300,
    });
  });

  it('preserves the original AttackStrength multipliers', () => {
    expect(ATTACK_STRENGTH_MULTIPLIERS).toEqual({
      veryWeak: 0.66,
      weak: 0.75,
      normal: 1,
      strong: 1.75,
      veryStrong: 3,
    });
    expect(normalizeSourceDamage(200, 'veryWeak')).toBe(1.32);
    expect(normalizeSourceDamage(200, 'weak')).toBe(1.5);
    expect(normalizeSourceDamage(200, 'strong')).toBe(3.5);
    expect(normalizeSourceDamage(200, 'veryStrong')).toBe(6);
  });

  it('truncates in original integer units before converting to port units', () => {
    expect(normalizeSourceDamage(275, 'veryWeak')).toBe(1.81);
    expect(normalizeSourceDamage(125, 'veryWeak')).toBe(0.82);
  });

  it('exposes source-truncated damage for Brick.takeDamage without converting units', () => {
    expect(applyAttackStrengthToSourceDamage(125)).toBe(125);
    expect(applyAttackStrengthToSourceDamage(125, 'veryWeak')).toBe(82);
    expect(applyAttackStrengthToSourceDamage(125, 'strong')).toBe(218);
    expect(applyAttackStrengthToSourceDamage(125, 'veryStrong')).toBe(375);
  });

  it('does not round fractional port damage to whole points', () => {
    expect(normalizeSourceDamage(275)).toBe(2.75);
    expect(normalizeSourceDamage(125)).toBe(1.25);
  });

  it('rejects invalid source damage', () => {
    expect(() => normalizeSourceDamage(-1)).toThrow(RangeError);
    expect(() => normalizeSourceDamage(Number.NaN)).toThrow(RangeError);
    expect(() => normalizeSourceDamage(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
