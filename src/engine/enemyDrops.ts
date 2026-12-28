/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { EnemyEntity, GameState, PickupEntity } from '../types';
import { nextUid } from './levels';
import { createSophiaAmmoPickup } from './sophiaDrops';

export interface EnemyDropSource {
  kind?: EnemyEntity['kind'];
  x: number;
  y: number;
  height: number;
}

function createRegularAmmoPickup(
  source: EnemyDropSource,
  kind: string
): PickupEntity {
  // Pickup.appearFromObject() places the pickup at the source object's center.
  const y = source.y - source.height / 2 + 11;
  return {
    id: nextUid('pk'),
    kind,
    boomerangGrabbable: true,
    x: source.x,
    y,
    vx: 0,
    vy: 0,
    width: 22,
    height: 22,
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

/**
 * Mirrors the source RandomDropGenerator's character-specific drop arrays.
 * Only characters with source-backed non-empty arrays are handled here.
 */
export function createEnemyAmmoPickup(
  state: GameState,
  source: EnemyDropSource,
  roll?: number,
  typeRoll?: number,
  dropRate = 0.25
): PickupEntity | null {
  if (
    source.kind === 'bowser' ||
    source.kind === 'bowser_fake' ||
    state.mode === 'title' ||
    state.mode === 'editor'
  ) {
    return null;
  }

  const player = state.player;
  const resolvedRoll = roll ?? Math.random();

  // RandomDropGenerator rejects only values strictly greater than dropRate.
  if (resolvedRoll > dropRate) return null;

  if (player.type === 'sophia') {
    return createSophiaAmmoPickup(state, source, resolvedRoll, typeRoll, dropRate);
  }

  const classic = state.settingsSnapshot?.powerupMode === 'classic';

  if (player.type === 'link') {
    const hasBombs = player.upgrades.includes('bomb');
    const hasBow = player.upgrades.includes('bow');
    let kind: string | null = null;

    if (classic) {
      // Link.updDrops(): classic mode prefers bombs when both are unlocked.
      if (hasBombs) kind = 'REG_bombAmmo';
      else if (hasBow) kind = 'REG_arrowAmmo';
    } else if (hasBow) {
      // DROP_ARR_BOTH = [[0, arrows], [0.5, bombs]], scanned in reverse.
      kind = (typeRoll ?? Math.random()) >= 0.5 ? 'REG_bombAmmo' : 'REG_arrowAmmo';
    } else {
      // Link.updDrops() defaults to bombs in modern mode, even before unlocking them.
      kind = 'REG_bombAmmo';
    }

    return kind ? createRegularAmmoPickup(source, kind) : null;
  }

  if (player.type === 'samus') {
    const hasMissiles = player.upgrades.includes('missile');
    // Samus.updDrops(): modern mode enables missile drops; classic requires unlock.
    if (classic && !hasMissiles) return null;
    return createRegularAmmoPickup(source, 'REG_missileAmmo');
  }

  // The remaining character classes inherit Character.dropArr = [].
  return null;
}
