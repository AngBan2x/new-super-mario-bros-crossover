/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolveSourceSkinNum } from '../data/catalog';
import type { AttackId, AttackStrength, HeroEntity } from '../types';
export type { AttackStrength } from '../types';

/**
 * The original AS3 combat system stores enemy health and attack damage in
 * integer source units. The web port uses fractional HP/damage, where 100
 * original units equal one port unit.
 */
export const SOURCE_COMBAT_UNITS_PER_PORT_UNIT = 100;

/** Original AttackStrength.as multipliers, keyed by the UI setting names. */
export const ATTACK_STRENGTH_MULTIPLIERS = {
  veryWeak: 0.66,
  weak: 0.75,
  normal: 1,
  strong: 1.75,
  veryStrong: 3,
} as const;

/**
 * Mirrors Enemy.takeDamage() and Brick.takeDamage() source integer truncation.

 *

 */
/** Apply the original integer multiplier/truncation for both enemies and bricks. */
export function applyAttackStrengthToSourceDamage(
  sourceDamage: number,
  strength: AttackStrength = 'normal',
): number {
  if (!Number.isFinite(sourceDamage) || sourceDamage < 0) {
    throw new RangeError('Source damage must be a finite non-negative number');
  }
  return Math.trunc(sourceDamage * ATTACK_STRENGTH_MULTIPLIERS[strength]);
}

/** Converts truncated source damage to the port's fractional HP scale. */
export function normalizeSourceDamage(
  sourceDamage: number,
  strength: AttackStrength = 'normal',
): number {
  if (!Number.isFinite(sourceDamage) || sourceDamage < 0) {
    throw new RangeError('Source damage must be a finite non-negative number');
  }

  const scaledSourceDamage = Math.trunc(
    sourceDamage * ATTACK_STRENGTH_MULTIPLIERS[strength],
  );

  return scaledSourceDamage / SOURCE_COMBAT_UNITS_PER_PORT_UNIT;
}


/** Original AS3 int.MAX_VALUE / 4 used by HammerWeapon and Samus Screw Attack. */
export const SOURCE_INSTANT_DEFEAT_DAMAGE = Math.trunc(0x7fffffff / 4);

export type AttackDamageDescriptor =
  | { attackId: AttackId; policy: 'finite'; sourceDamage: number; variant?: string }
  | { attackId: AttackId; policy: 'instantDefeat'; sourceDamage: number }
  | { attackId: AttackId; policy: 'controlOnly'; sourceDamage: 0 };

export type AttackDamageContext = Pick<HeroEntity, 'skinNum' | 'powerTier' | 'upgrades'>;

function finiteDamage(
  attackId: AttackId,
  sourceDamage: number,
  variant?: string,
): AttackDamageDescriptor {
  return variant === undefined
    ? { attackId, policy: 'finite', sourceDamage }
    : { attackId, policy: 'finite', sourceDamage, variant };
}

/**
 * Resolves source AS3 damage from an attack identity and the character's
 * current upgrade/skin context. damageEnemy() consumes this descriptor and
 * normalizes it against the same source-unit scale used by enemy health.
 */
export function resolveSourceAttackDamage(
  attackId: AttackId,
  player: AttackDamageContext,
): AttackDamageDescriptor {
  switch (attackId) {
    case 'mario_fireball':
      return finiteDamage(attackId, 1000);
    case 'mario_hammer':
    case 'samus_screw_attack':
      return { attackId, policy: 'instantDefeat', sourceDamage: SOURCE_INSTANT_DEFEAT_DAMAGE };

    case 'bill_normal_shot':
    case 'bill_laser':
      return finiteDamage(attackId, 100);
    case 'bill_machine_gun':
    case 'bill_spread':
      return finiteDamage(attackId, 125);
    case 'bill_flare':
      return finiteDamage(attackId, 200);

    case 'link_sword': {
      const sourceSkinNum = resolveSourceSkinNum('link', player.skinNum);
      const isZeldaSkin = sourceSkinNum === 7 || sourceSkinNum === 15 || sourceSkinNum === 17;
      const level = player.upgrades.includes('magicSword') ? 3 : player.powerTier > 0 ? 2 : 1;
      const damageByLevel = isZeldaSkin ? [150, 225, 350] : [200, 275, 400];
      return finiteDamage(attackId, damageByLevel[level - 1], `sword-level-${level}${isZeldaSkin ? '-zelda-skin' : ''}`);
    }
    case 'link_boomerang':
      return { attackId, policy: 'controlOnly', sourceDamage: 0 };
    case 'link_bomb':
      return finiteDamage(attackId, 800);
    case 'link_arrow':
      return finiteDamage(attackId, 350);
    case 'link_sword_beam':
      return finiteDamage(attackId, 200);

    case 'megaman_buster':
      return finiteDamage(attackId, 100);
    case 'bass_buster':
      return finiteDamage(attackId, 50);
    case 'megaman_weak_charge_shot': {
      const sourceSkinNum = resolveSourceSkinNum('megaman', player.skinNum);
      return finiteDamage(attackId, sourceSkinNum === 13 || sourceSkinNum === 21 ? 250 : 200, 'weak-normal-charge');
    }
    case 'megaman_charge_shot':
      return finiteDamage(attackId, 300, 'full-normal-charge');
    case 'megaman_metal_blade':
      return finiteDamage(attackId, 150);
    case 'megaman_pharaoh_shot':
      return finiteDamage(attackId, 150, 'low-charge-default');
    case 'megaman_charge_kick':
      return finiteDamage(attackId, 350);
    case 'megaman_magma_bazooka':
      return finiteDamage(attackId, 100);
    case 'megaman_magma_bazooka_charge':
      return finiteDamage(attackId, 300);
    case 'megaman_flame_blast':
      return finiteDamage(attackId, 350);
    case 'megaman_hard_knuckle':
      return finiteDamage(attackId, 800);
    case 'megaman_screw_crusher':
      return finiteDamage(attackId, 175);
    case 'megaman_water_shield':
      return finiteDamage(attackId, 275);
    case 'megaman_super_arm':
      return finiteDamage(attackId, 800);
    case 'megaman_super_arm_debris':
      return finiteDamage(attackId, 250);

    case 'samus_missile':
    case 'samus_morph_bomb':
      return finiteDamage(attackId, 400);
    case 'samus_beam':
      return finiteDamage(attackId, 150);
    case 'samus_ice_beam':
      return finiteDamage(attackId, 125);
    case 'samus_wave_beam':
      return finiteDamage(attackId, 225);

    case 'simon_whip': {
      const sourceDamage = player.powerTier >= 2 ? 400 : player.powerTier >= 1 ? 275 : 200;
      const variant = player.powerTier >= 2 ? 'flame-whip'
        : player.powerTier >= 1 ? 'morning-star' : 'short-whip';
      return finiteDamage(attackId, sourceDamage, variant);
    }
    case 'simon_dagger':
    case 'simon_cross':
      return finiteDamage(attackId, 300);
    case 'simon_axe':
      return finiteDamage(attackId, 350);
    case 'simon_holy_water':
      return finiteDamage(attackId, 50, 'bottle');
    case 'simon_holy_water_flame':
      return finiteDamage(attackId, 200, 'flame');

    case 'ryu_slash':
      return finiteDamage(attackId, 400);
    case 'ryu_jump_slash':
      return finiteDamage(attackId, 800);
    case 'ryu_shuriken':
    case 'ryu_windmill_shuriken':
      return finiteDamage(attackId, 300);
    case 'ryu_fire_wheel':
      return finiteDamage(attackId, 400);
    case 'ryu_fire_dragon_ball':
      return finiteDamage(attackId, 400);

    case 'sophia_normal_shot':
      return finiteDamage(attackId, 100);
    case 'sophia_hyper_shot':
      return finiteDamage(attackId, 200);
    case 'sophia_crusher_shot':
      return finiteDamage(attackId, 300);
    case 'sophia_triple_missile':
    case 'sophia_homing_missile':
      return finiteDamage(attackId, 400);

    default: {
      const exhaustive: never = attackId;
      return exhaustive;
    }
  }
}
