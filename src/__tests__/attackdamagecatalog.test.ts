import { describe, expect, it } from 'vitest';
import {
  resolveSourceAttackDamage,
  SOURCE_INSTANT_DEFEAT_DAMAGE,
  type AttackDamageContext,
} from '../engine/combatdamage';
import type { AttackId } from '../types';

const context = (overrides: Partial<AttackDamageContext> = {}): AttackDamageContext => ({
  skinNum: 0,
  powerTier: 0,
  upgrades: [],
  ...overrides,
});

function finiteSourceDamage(attackId: AttackId, player = context()): number {
  const descriptor = resolveSourceAttackDamage(attackId, player);
  if (descriptor.policy !== 'finite') throw new Error(`${attackId} did not resolve finite damage`);
  return descriptor.sourceDamage;
}

describe('source attack damage catalog', () => {
  it.each([
    ['mario_fireball', 1000],
    ['bill_normal_shot', 100],
    ['bill_machine_gun', 125],
    ['bill_spread', 125],
    ['bill_laser', 100],
    ['bill_flare', 200],
    ['link_bomb', 800],
    ['link_arrow', 350],
    ['link_sword_beam', 200],
    ['megaman_buster', 100],
    ['bass_buster', 50],
    ['megaman_metal_blade', 150],
    ['megaman_flame_blast', 350],
    ['megaman_hard_knuckle', 800],
    ['megaman_screw_crusher', 175],
    ['megaman_water_shield', 275],
    ['samus_missile', 400],
    ['samus_morph_bomb', 400],
    ['samus_beam', 150],
    ['samus_ice_beam', 125],
    ['samus_wave_beam', 225],
    ['simon_dagger', 300],
    ['simon_axe', 350],
    ['simon_cross', 300],
    ['simon_holy_water', 50],
    ['simon_holy_water_flame', 200],
    ['ryu_slash', 400],
    ['ryu_jump_slash', 800],
    ['ryu_shuriken', 300],
    ['ryu_windmill_shuriken', 300],
    ['ryu_fire_wheel', 400],
    ['ryu_fire_dragon_ball', 400],
    ['sophia_normal_shot', 100],
    ['sophia_hyper_shot', 200],
    ['sophia_crusher_shot', 300],
    ['sophia_triple_missile', 400],
    ['sophia_homing_missile', 400],
  ] as const satisfies ReadonlyArray<readonly [AttackId, number]>)(
    '%s resolves to %i original source damage units',
    (attackId, sourceDamage) => {
      const descriptor = resolveSourceAttackDamage(attackId, context());
      expect(descriptor).toMatchObject({ attackId, policy: 'finite', sourceDamage });
    },
  );

  it('resolves Link sword levels and Zelda source-skin variants', () => {
    expect(finiteSourceDamage('link_sword')).toBe(200);
    expect(finiteSourceDamage('link_sword', context({ skinNum: 1 }))).toBe(150);
    expect(finiteSourceDamage('link_sword', context({ skinNum: 4, powerTier: 1 }))).toBe(225);
    expect(finiteSourceDamage('link_sword', context({
      skinNum: 5,
      powerTier: 2,
      upgrades: ['magicSword'],
    }))).toBe(350);
  });

  it('resolves Simon whip tiers from the original power tier', () => {
    expect(finiteSourceDamage('simon_whip')).toBe(200);
    expect(finiteSourceDamage('simon_whip', context({ powerTier: 1 }))).toBe(275);
    expect(finiteSourceDamage('simon_whip', context({ powerTier: 2 }))).toBe(400);
  });

  it('resolves Mega Man full charge and the default low Pharaoh Shot variant', () => {
    expect(resolveSourceAttackDamage('megaman_charge_shot', context())).toMatchObject({
      sourceDamage: 300,
      variant: 'full-normal-charge',
    });
    expect(resolveSourceAttackDamage('megaman_pharaoh_shot', context())).toMatchObject({
      policy: 'finite',
      sourceDamage: 150,
      variant: 'low-charge-default',
    });
  });

  it('keeps source instant-defeat and control-only policies explicit', () => {
    expect(resolveSourceAttackDamage('mario_hammer', context())).toEqual({
      attackId: 'mario_hammer',
      policy: 'instantDefeat',
      sourceDamage: SOURCE_INSTANT_DEFEAT_DAMAGE,
    });
    expect(resolveSourceAttackDamage('samus_screw_attack', context()).policy).toBe('instantDefeat');
    expect(resolveSourceAttackDamage('link_boomerang', context())).toEqual({
      attackId: 'link_boomerang',
      policy: 'controlOnly',
      sourceDamage: 0,
    });
  });
});
