/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AttackStrength } from '../types';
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
 * Mirrors Enemy.takeDamage(): multiply in original units, truncate to an
 * integer, then convert to the port's fractional damage scale.
 *
 * Do not round after conversion: 181 original damage is 1.81 port damage.
 */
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
