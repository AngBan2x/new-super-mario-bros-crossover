import { describe, expect, it } from 'vitest';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import { spawnSophiaAmmoDrop } from '../engine/enemies';
import type { GameState } from '../types';

function makeState(classicUpgrades = false): GameState {
  return {
    player: createHeroEntity('sophia', 0, 100, 100),
    pickups: [],
    settingsSnapshot: { classicUpgrades },
  } as unknown as GameState;
}

describe('Sophia enemy ammo drops', () => {
  it('uses the original 25% drop chance', () => {
    const state = makeState();
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0.249)).toBe(true);
    expect(state.pickups).toHaveLength(1);
    expect(spawnSophiaAmmoDrop(state, enemy, 0.25)).toBe(false);
    expect(state.pickups).toHaveLength(1);
  });

  it('splits modern-mode drops evenly between standard and homing missile ammo', () => {
    const state = makeState();
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0.1, 0.1)).toBe(true);
    expect(spawnSophiaAmmoDrop(state, enemy, 0.1, 0.9)).toBe(true);
    expect(state.pickups.map((pickup) => pickup.kind)).toEqual([
      'REG_missileAmmo',
      'REG_homingMissileAmmo',
    ]);
  });

  it('only drops the enabled missile family in classic-upgrade mode', () => {
    const state = makeState(true);
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(false);
    state.player.unlockedWeapons.push('homing_missile');
    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(true);
    expect(state.pickups[0].kind).toBe('REG_homingMissileAmmo');
    state.player.unlockedWeapons.push('sophia_missile');
    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(true);
    expect(state.pickups[1].kind).toBe('REG_missileAmmo');
  });

  it('does not create Sophia ammo drops for other characters', () => {
    const state = makeState();
    state.player = createHeroEntity('mario', 0, 100, 100);
    expect(spawnSophiaAmmoDrop(state, makeEnemy('goomba', 160, 100), 0)).toBe(false);
    expect(state.pickups).toHaveLength(0);
  });
});
