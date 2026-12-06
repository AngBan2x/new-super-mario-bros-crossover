/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EnemyEntity, GameState } from '../types';
import { soundManager } from '../utils/audio';
import { nextUid } from './levels';

/** Build the same Sophia-specific ammo pickup selected by RandomDropGenerator. */
export function createSophiaAmmoPickup(
  state: GameState,
  enemy: EnemyEntity,
  roll = Math.random(),
  typeRoll = Math.random()
): GameState['pickups'][number] | null {
  const player = state.player;
  if (player.type !== 'sophia' || roll >= 0.25) return null;

  let kind: string;
  if (state.settingsSnapshot?.powerupMode === 'classic') {
    // Sophia.as.updDrops() prefers standard missiles when both are unlocked.
    if (player.unlockedWeapons.includes('sophia_missile')) kind = 'REG_missileAmmo';
    else if (player.unlockedWeapons.includes('homing_missile')) kind = 'REG_homingMissileAmmo';
    else return null;
  } else {
    kind = typeRoll < 0.5 ? 'REG_missileAmmo' : 'REG_homingMissileAmmo';
  }

  const y = enemy.y - enemy.height / 2;
  return {
    id: nextUid('pk'),
    kind,
    x: enemy.x,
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

/** Public immediate-spawn helper used by deterministic drop-rule tests. */
export function spawnSophiaAmmoDrop(
  state: GameState,
  enemy: EnemyEntity,
  roll = Math.random(),
  typeRoll = Math.random()
): boolean {
  const pickup = createSophiaAmmoPickup(state, enemy, roll, typeRoll);
  if (!pickup) return false;
  state.pickups.push(pickup);
  soundManager.playSound('powerupAppear');
  return true;
}

