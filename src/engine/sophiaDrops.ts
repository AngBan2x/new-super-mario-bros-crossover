/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameState, ItemDropRateOption, PickupEntity } from '../types';
import { soundManager } from '../utils/audio';
import { nextUid } from './levels';

const DROP_OFFSET: Record<ItemDropRateOption, number> = {
  very_low: -0.08,
  low: -0.04,
  normal: 0,
  high: 0.075,
  very_high: 0.15,
};

/** Build the same Sophia-specific ammo pickup selected by RandomDropGenerator. */
export interface SophiaDropSource {
  x: number;
  y: number;
  height: number;
}

export function createSophiaAmmoPickup(
  state: GameState,
  source: SophiaDropSource,
  roll?: number,
  typeRoll?: number,
  dropRate?: number
): PickupEntity | null {
  const player = state.player;
  const resolvedRoll = roll ?? Math.random();
  const offset = DROP_OFFSET[state.settingsSnapshot?.itemDropRate ?? 'normal'] ?? 0;
  const resolvedRate = dropRate ?? Math.max(0.05, Math.min(0.6, 0.25 + offset));
  if (!player || player.type !== 'sophia' || resolvedRoll >= resolvedRate) return null;

  let kind: string;
  if (state.settingsSnapshot?.powerupMode === 'classic') {
    // Sophia.as.updDrops() prefers standard missiles when both are unlocked.
    if (player.unlockedWeapons.includes('sophia_missile')) kind = 'REG_missileAmmo';
    else if (player.unlockedWeapons.includes('homing_missile')) kind = 'REG_homingMissileAmmo';
    else return null;
  } else {
    kind = (typeRoll ?? Math.random()) < 0.5 ? 'REG_missileAmmo' : 'REG_homingMissileAmmo';
  }

  // Pickup.appearFromObject() anchors its bottom at source.hMidY + half pickup height.
  const y = source.y - source.height / 2 + 11;
  return {
    id: nextUid('pk'),
    kind,
    x: source.x,
    y,
    vx: 0,
    vy: 0,
    width: 22,
    height: 22,
    // Enemy drops appear at the death location; only block pickups use
    // Pickup.exitBrickStart()'s bottom-to-top emergence animation.
    emergeTimer: 0,
    emergeStartY: y,
    bounces: false,
    gravityScale: 0,
    age: 0,
    fadeAt: 4,
    expiresAt: 7,
    collected: false,
  };
}

/** Public immediate-spawn helper used by enemy drops and deterministic drop-rule tests. */
export function spawnSophiaAmmoDrop(
  state: GameState,
  source: SophiaDropSource,
  roll?: number,
  typeRoll?: number,
  dropRate?: number
): boolean {
  const pickup = createSophiaAmmoPickup(state, source, roll, typeRoll, dropRate);
  if (!pickup) return false;
  state.pickups.push(pickup);
  soundManager.playSound('powerupAppear');
  return true;
}
