import { describe, expect, it } from 'vitest';
import { createHeroEntity, makeEnemy } from '../engine/levels';
import { spawnSophiaAmmoDrop } from '../engine/sophiaDrops';
import { getHeroCollisionBounds, resolveBlockPickupKind, spawnDebugPickup, spawnPickupFromBlock } from '../engine/physics';
import { getSophiaSelectedAmmo, setSophiaGeometry } from '../engine/sophia';
import { collectPickups } from '../engine/combat';
import { updateEffects } from '../engine/effects';
import type { GameState } from '../types';
import { resolveDebugSophiaPickupKind } from '../utils/debugPickups';

function makeState(powerupMode: 'modern' | 'classic' = 'modern'): GameState {
  return {
    player: createHeroEntity('sophia', 0, 100, 100),
    pickups: [],
    effects: [],
    settingsSnapshot: { powerupMode },
  } as unknown as GameState;
}

describe('Sophia debug pickup test fixture', () => {
  it('resolves debug ammo shortcuts by physical code and produced character', () => {
    expect(resolveDebugSophiaPickupKind('BracketLeft', '[')).toBe('REG_missileAmmo');
    expect(resolveDebugSophiaPickupKind('BracketRight', ']')).toBe('REG_homingMissileAmmo');
    // Spanish keyboard layout: the shortcuts produce apostrophe and inverted exclamation.
    expect(resolveDebugSophiaPickupKind('Quote', "'")).toBe('REG_missileAmmo');
    expect(resolveDebugSophiaPickupKind('Digit1', '¡')).toBe('REG_homingMissileAmmo');
    // On alternate layouts the same characters can come from different physical keys.
    expect(resolveDebugSophiaPickupKind('Digit8', '[')).toBe('REG_missileAmmo');
    expect(resolveDebugSophiaPickupKind('Quote', ']')).toBe('REG_homingMissileAmmo');
    expect(resolveDebugSophiaPickupKind('Digit8', '8')).toBe('UPG_ceilingClimb');
    expect(resolveDebugSophiaPickupKind('KeyA', 'a')).toBeUndefined();
  });

  it('collects real block-generated regular ammo after the brick emergence sequence', () => {
    const state = makeState();
    const player = state.player;
    player.x = 3 * 32 + 16;
    player.y = 3 * 32;
    player.powerTier = 1;
    player.sophiaMissileAmmo = 0;
    player.sophiaHomingMissileAmmo = 0;
    player.sophiaViewedUpgrades = ['UPG_hover', 'UPG_crusher', 'UPG_wallClimb', 'UPG_ceilingClimb'];

    spawnPickupFromBlock(state, 'Mushroom', 3, 3);
    expect(['REG_missileAmmo', 'REG_homingMissileAmmo']).toContain(state.pickups[0]?.kind);
    const kind = state.pickups[0].kind;

    for (let frame = 0; frame < 8 && state.pickups.length > 0; frame++) {
      collectPickups(state, 0.05);
    }

    expect(state.pickups).toHaveLength(0);
    if (kind === 'REG_missileAmmo') {
      expect(player.sophiaMissileAmmo).toBe(6);
      expect(player.subWeapon).toBe('sophia_missile');
    } else {
      expect(player.sophiaHomingMissileAmmo).toBe(2);
      expect(player.subWeapon).toBe('homing_missile');
    }
  });

  it('spawns all Sophia upgrades and ammo pickups without changing campaign level data', () => {
    const state = makeState();
    const kinds = [
      'mushroom', 'fireFlower', 'star', 'oneUp', 'poisonMushroom', 'coin',
      'hammer', 'wing', 'clock', 'atom', 'hudsonBee', 'explodingRabbit',
      'UPG_hover', 'UPG_wallClimb', 'UPG_ceilingClimb', 'UPG_crusher',
      'UPG_hyper', 'UPG_missile', 'UPG_homingMissile',
      'REG_missileAmmo', 'REG_homingMissileAmmo',
    ];
    for (const kind of kinds) spawnDebugPickup(state, kind);
    expect(state.pickups.map(pickup => pickup.kind)).toEqual(kinds);
  });

  it('collects debug ammo while Sophia is attached to a wall using the rotated hitbox', () => {
    const state = makeState();
    const player = state.player;
    player.x = 100;
    player.y = 100;
    player.facing = 1;
    player.sophiaMissileAmmo = 0;
    player.sophiaHomingMissileAmmo = 0;
    setSophiaGeometry(player, 'left-wall', 'left-wall');

    spawnDebugPickup(state, 'REG_missileAmmo');
    spawnDebugPickup(state, 'REG_homingMissileAmmo');

    const hitbox = getHeroCollisionBounds(player);
    for (const pickup of state.pickups) {
      expect(pickup.x).toBeGreaterThan(hitbox.left);
      expect(pickup.x - pickup.width / 2).toBeLessThan(hitbox.right);
      expect(pickup.y).toBeGreaterThan(hitbox.top);
      expect(pickup.y - pickup.height).toBeLessThan(hitbox.bottom);
    }

    collectPickups(state, 1 / 60);
    expect(player.sophiaMissileAmmo).toBe(6);
    expect(player.sophiaHomingMissileAmmo).toBe(2);
    expect(state.pickups).toHaveLength(0);
  });

  it('collects debug ammo on a right wall when the wall attachment keeps a forward-facing scale', () => {
    const state = makeState();
    const player = state.player;
    player.x = 100;
    player.y = 100;
    player.facing = 1;
    player.sophiaMissileAmmo = 0;
    player.sophiaHomingMissileAmmo = 0;
    player.onGround = false;
    player.onPlatform = true;
    player.standingPlatformId = 'falling-platform-side';
    // Platform-side attachment from a left wall to a right wall preserves
    // scaleX=1 while reverseScaleX flips the rendered chassis.
    setSophiaGeometry(player, 'right-wall', 'right-wall', 1, true);

    spawnDebugPickup(state, 'REG_missileAmmo');
    spawnDebugPickup(state, 'REG_homingMissileAmmo');

    const hitbox = getHeroCollisionBounds(player);
    for (const pickup of state.pickups) {
      expect(pickup.x - pickup.width / 2).toBeLessThan(hitbox.right);
      expect(pickup.x + pickup.width / 2).toBeGreaterThan(hitbox.left);
      expect(pickup.y).toBeGreaterThan(hitbox.top);
      expect(pickup.y - pickup.height).toBeLessThan(hitbox.bottom);
    }

    collectPickups(state, 1 / 60);
    expect(player.sophiaMissileAmmo).toBe(6);
    expect(player.sophiaHomingMissileAmmo).toBe(2);
    expect(state.pickups).toHaveLength(0);
  });

  it('collects both ammo debug pickups centered in all four Sophia orientations', () => {
    const cases = [
      ['floor', 'floor', 1, false],
      ['left-wall', 'left-wall', -1, false],
      ['right-wall', 'right-wall', 1, true],
      ['ceiling', 'ceiling', -1, true],
    ] as const;

    for (const [orientation, support, facing, reverseScaleX] of cases) {
      const state = makeState();
      const player = state.player;
      player.x = 100;
      player.y = 100;
      player.facing = facing;
      player.sophiaMissileAmmo = 0;
      player.sophiaHomingMissileAmmo = 0;
      setSophiaGeometry(player, orientation, support, facing, reverseScaleX);
      spawnDebugPickup(state, 'REG_missileAmmo');
      spawnDebugPickup(state, 'REG_homingMissileAmmo');

      collectPickups(state, 1 / 60);
      expect(player.sophiaMissileAmmo, orientation).toBe(6);
      expect(player.sophiaHomingMissileAmmo, orientation).toBe(2);
      expect(state.pickups, orientation).toHaveLength(0);
    }
  });

  it('does not inject Sophia pickups for another character', () => {
    const state = {
      ...makeState(),
      player: createHeroEntity('mario', 0, 100, 100),
    } as GameState;
    spawnDebugPickup(state, 'UPG_hover');
    expect(state.pickups).toHaveLength(0);
  });
});

describe('Sophia ItemBlock upgrade progression', () => {
  it('moves beyond the first mushroom into the modern upgrade catalog', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('mushroom');

    player.powerTier = 1;
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_hover');
    player.sophiaViewedUpgrades?.push('UPG_hover');
    expect(resolveBlockPickupKind('Mushroom', player, false, () => 0)).toBe('UPG_crusher');
  });

  it('moves from mushroom to Fire Flower in classic-upgrade mode', () => {
    const player = createHeroEntity('sophia', 0, 100, 100);
    expect(resolveBlockPickupKind('Mushroom', player, true, () => 0)).toBe('mushroom');
    player.powerTier = 1;
    expect(resolveBlockPickupKind('Mushroom', player, true, () => 0)).toBe('fireFlower');
  });
});

describe('Sophia enemy ammo drops', () => {
  it('uses the original 25% drop chance', () => {
    const state = makeState();
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0.249)).toBe(true);
    expect(state.pickups).toHaveLength(1);
    expect(state.pickups[0]).toMatchObject({
      emergeTimer: 0,
      emergeStartY: state.pickups[0].y,
      gravityScale: 0,
    });
    expect(spawnSophiaAmmoDrop(state, enemy, 0.25)).toBe(true);
    expect(spawnSophiaAmmoDrop(state, enemy, 0.250001)).toBe(false);
    expect(state.pickups).toHaveLength(2);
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

  it('only drops the enabled missile family in classic powerup mode', () => {
    const state = makeState('classic');
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(false);
    state.player.unlockedWeapons.push('homing_missile');
    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(true);
    expect(state.pickups[0].kind).toBe('REG_homingMissileAmmo');
    state.player.unlockedWeapons.push('sophia_missile');
    expect(spawnSophiaAmmoDrop(state, enemy, 0.1)).toBe(true);
    expect(state.pickups[1].kind).toBe('REG_missileAmmo');
  });



  it('waits for the Sophia enemy-death effect before revealing the ammo pickup', () => {
    const state = makeState();
    expect(spawnSophiaAmmoDrop(state, makeEnemy('goomba', 160, 100), 0, 0)).toBe(true);
    const pendingPickup = state.pickups.pop()!;
    state.effects = [{
      id: 'sophia-death',
      kind: 'sophia_explosion',
      x: 160,
      y: 80,
      vx: 0,
      vy: 0,
      age: 0,
      maxAge: 0.2,
      pendingPickup,
    }];

    updateEffects(state, 0.19);
    expect(state.pickups).toHaveLength(0);
    updateEffects(state, 0.01);
    expect(state.pickups).toContain(pendingPickup);
  });

  it('collects standard and homing ammo into their separate Sophia reserves', () => {
    const state = makeState();
    state.player.sophiaMissileAmmo = 0;
    state.player.sophiaHomingMissileAmmo = 0;

    spawnDebugPickup(state, 'REG_missileAmmo');
    spawnDebugPickup(state, 'REG_homingMissileAmmo');
    for (const pickup of state.pickups) {
      pickup.x = state.player.x;
      pickup.y = state.player.y - state.player.height / 2;
    }

    collectPickups(state, 1 / 60);

    expect(state.player.sophiaMissileAmmo).toBe(6);
    expect(state.player.sophiaHomingMissileAmmo).toBe(2);
    expect(state.player.unlockedWeapons).toContain('sophia_missile');
    expect(state.player.unlockedWeapons).toContain('homing_missile');
    expect(state.player.subWeapon).toBe('homing_missile');
    expect(getSophiaSelectedAmmo(state.player)).toBe(2);
    expect(state.pickups).toHaveLength(0);
  });

  it('stores ammo for the unselected weapon without changing the visible weapon selection', () => {
    const state = makeState();
    state.player.sophiaMissileAmmo = 9;
    state.player.sophiaHomingMissileAmmo = 0;
    state.player.unlockedWeapons = ['sophia_missile', 'homing_missile'];
    state.player.subWeapon = 'sophia_missile';

    spawnDebugPickup(state, 'REG_homingMissileAmmo');
    collectPickups(state, 1 / 60);

    expect(state.player.sophiaMissileAmmo).toBe(9);
    expect(state.player.sophiaHomingMissileAmmo).toBe(2);
    expect(state.player.subWeapon).toBe('sophia_missile');
    expect(getSophiaSelectedAmmo(state.player)).toBe(9);
    state.player.subWeapon = 'homing_missile';
    expect(getSophiaSelectedAmmo(state.player)).toBe(2);
    expect(state.pickups).toHaveLength(0);
  });

  it('fades and removes ammo drops on the original 4s + 3s lifetime', () => {
    const state = makeState();
    const enemy = makeEnemy('goomba', 160, 100);

    expect(spawnSophiaAmmoDrop(state, enemy, 0, 0)).toBe(true);
    expect(state.pickups[0]).toMatchObject({ fadeAt: 4, expiresAt: 7 });
    state.player.dead = true;
    collectPickups(state, 7);
    expect(state.pickups).toHaveLength(0);
  });

  it('does not create Sophia ammo drops for other characters', () => {
    const state = makeState();
    state.player = createHeroEntity('mario', 0, 100, 100);
    expect(spawnSophiaAmmoDrop(state, makeEnemy('goomba', 160, 100), 0)).toBe(false);
    expect(state.pickups).toHaveLength(0);
  });
});
