/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Keyboard shortcuts exposed only by the opt-in #debug-pickups QA mode. */
const DEBUG_SOPHIA_PICKUPS: Record<string, string> = {
  Digit1: 'mushroom',
  Digit2: 'fireFlower',
  Digit3: 'star',
  Digit4: 'oneUp',
  Digit5: 'poisonMushroom',
  Digit6: 'UPG_hover',
  Digit7: 'UPG_wallClimb',
  Digit8: 'UPG_ceilingClimb',
  Digit9: 'UPG_crusher',
  Digit0: 'UPG_hyper',
  Minus: 'UPG_missile',
  Equal: 'UPG_homingMissile',
  BracketLeft: 'REG_missileAmmo',
  BracketRight: 'REG_homingMissileAmmo',
  F1: 'coin',
  F2: 'hammer',
  F3: 'wing',
  F4: 'clock',
  F5: 'atom',
  F6: 'hudsonBee',
  F7: 'explodingRabbit',
};

/**
 * Resolve debug pickups by produced character as well as physical key.
 * Spanish layouts produce apostrophe / inverted exclamation for the two ammo
 * shortcuts; other layouts may produce square brackets instead.
 */
export function resolveDebugSophiaPickupKind(code: string, key: string): string | undefined {
  if (key === '[' || key === "'") return 'REG_missileAmmo';
  if (key === ']' || key === '¡') return 'REG_homingMissileAmmo';
  return DEBUG_SOPHIA_PICKUPS[code];
}
