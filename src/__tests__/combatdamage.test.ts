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

  it('resolves source weak-charge damage and Cut Man skin bonus', () => {
    const standard = { skinNum: 0, powerTier: 0 as const, upgrades: [] };
    const cutManNes = { skinNum: 13, powerTier: 0 as const, upgrades: [] };
    const cutManSnes = { skinNum: 21, powerTier: 0 as const, upgrades: [] };
    expect(resolveSourceAttackDamage('megaman_weak_charge_shot', standard).sourceDamage).toBe(200);
    expect(resolveSourceAttackDamage('megaman_weak_charge_shot', cutManNes).sourceDamage).toBe(250);
    expect(resolveSourceAttackDamage('megaman_weak_charge_shot', cutManSnes).sourceDamage).toBe(250);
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



  it('resolves Link sword levels and Zelda-skin overrides from source identities', () => {
    const cases = [
      { skinNum: 0, powerTier: 0 as const, upgrades: [], expected: 200 },
      { skinNum: 0, powerTier: 1 as const, upgrades: [], expected: 275 },
      { skinNum: 0, powerTier: 2 as const, upgrades: ['magicSword'], expected: 400 },
      { skinNum: 4, powerTier: 0 as const, upgrades: [], expected: 150 },
      { skinNum: 1, powerTier: 1 as const, upgrades: [], expected: 225 },
      { skinNum: 5, powerTier: 2 as const, upgrades: ['magicSword'], expected: 350 },
    ];
    for (const { skinNum, powerTier, upgrades, expected } of cases) {
      expect(resolveSourceAttackDamage('link_sword', { skinNum, powerTier, upgrades }).sourceDamage).toBe(expected);
    }
  });

  it('resolves Simon whip tiers and Ryu jump slash from typed attack identities', () => {
    const simon = (powerTier: 0 | 1 | 2) => ({ skinNum: 0, powerTier, upgrades: [] });
    expect(resolveSourceAttackDamage('simon_whip', simon(0)).sourceDamage).toBe(200);
    expect(resolveSourceAttackDamage('simon_whip', simon(1)).sourceDamage).toBe(275);
    expect(resolveSourceAttackDamage('simon_whip', simon(2)).sourceDamage).toBe(400);

    const ryu = { skinNum: 0, powerTier: 0 as const, upgrades: [] };
    expect(resolveSourceAttackDamage('ryu_slash', ryu).sourceDamage).toBe(400);
    expect(resolveSourceAttackDamage('ryu_jump_slash', ryu).sourceDamage).toBe(800);
  });

  it('keeps Samus Screw Attack on the source instant-defeat policy', () => {
    const samus = { skinNum: 0, powerTier: 0 as const, upgrades: [] };
    expect(resolveSourceAttackDamage('samus_screw_attack', samus)).toMatchObject({
      policy: 'instantDefeat',
      sourceDamage: Math.trunc(0x7fffffff / 4),
    });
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
