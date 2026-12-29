import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { handlePlayerCombat } from '../engine/combat';
import { EMPTY_INPUT } from '../engine/input';
import { GameState, HeroEntity } from '../types';

function setup(type: 'megaman' | 'bass' = 'megaman', energy = 20, skinNum = 0) {
  const player = {
    type, skinNum, x: 100, y: 100, width: 24, height: 32, facing: 1, onGround: true,
    dead: false, slideTimer: 0, subWeapon: 'magma_bazooka',
    chargeTimer: 0, attackCooldown: 0, shootAnimTimer: 0,
    unlockedWeapons: ['magma_bazooka'], upgrades: [],
    megaManWeaponEnergy: { magmaBazooka: energy },
  } as unknown as HeroEntity;
  const state = { player, projectiles: [], activeCheats: undefined } as unknown as GameState;
  return { player, state };
}

describe('Magma Bazooka', () => {
  it.each(['megaman', 'bass'] as const)('fires the three source trajectories for %s', (type) => {
    const { player, state } = setup(type);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);

    expect(state.projectiles).toHaveLength(3);
    expect(state.projectiles.map(projectile => [projectile.vx, projectile.vy])).toEqual([
      [337.5, -337.5], [450, 0], [337.5, 337.5],
    ]);
    expect(state.projectiles[0]).toMatchObject({
      kind: 'magma_bazooka', attackId: 'megaman_magma_bazooka',
      x: 138, y: 74, width: 16, height: 12, damage: 1, properties: [],
    });
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(18);
  });

  it.each(['megaman', 'bass'] as const)('fires a charged three-projectile volley for %s after the full 1450ms charge', (type) => {
    const { player, state } = setup(type, 20);
    const held = { ...EMPTY_INPUT, attack: true };
    handlePlayerCombat(state, held, EMPTY_INPUT, 1 / 60);
    for (let frame = 0; frame < 87; frame++) {
      handlePlayerCombat(state, held, held, 1 / 60);
    }
    expect(player.magmaBazookaChargeTimer).toBeCloseTo(1.45);
    handlePlayerCombat(state, EMPTY_INPUT, held, 1 / 60);

    expect(state.projectiles).toHaveLength(6);
    expect(state.projectiles.slice(3).map(projectile => [projectile.vx, projectile.vy])).toEqual([
      [337.5, -337.5], [450, 0], [337.5, 337.5],
    ]);
    expect(state.projectiles[3]).toMatchObject({
      kind: 'magma_bazooka_charge', attackId: 'megaman_magma_bazooka_charge',
      width: 30, height: 25, damage: 3, properties: ['pierce_on_defeat'],
    });
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(6);
    expect(player.magmaBazookaChargeTimer).toBeUndefined();
  });

  it('charges and fires from the configured Classic Mode secondary, including swapped buttons', () => {
    const { player, state } = setup('megaman', 20);
    player.subWeapon = 'none';
    player.unlockedWeapons = ['magma_bazooka'];
    player.upgrades = ['UPG_magmaBazooka'];
    state.settingsSnapshot = {
      ...DEFAULT_SETTINGS, powerupMode: 'classic', megaManWeapon: 'magma_bazooka',
    };
    const held = { ...EMPTY_INPUT, special: true };
    handlePlayerCombat(state, held, EMPTY_INPUT, 1 / 60);
    for (let frame = 0; frame < 87; frame++) {
      handlePlayerCombat(state, held, held, 1 / 60);
    }
    handlePlayerCombat(state, EMPTY_INPUT, held, 1 / 60);
    expect(state.projectiles).toHaveLength(6);
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(6);

    const swapped = setup('megaman', 20);
    swapped.player.subWeapon = 'none';
    swapped.player.unlockedWeapons = ['magma_bazooka'];
    swapped.player.upgrades = ['UPG_magmaBazooka'];
    swapped.player.attackButtonsSwapped = true;
    swapped.state.settingsSnapshot = {
      ...DEFAULT_SETTINGS, powerupMode: 'classic', megaManWeapon: 'magma_bazooka',
    };
    handlePlayerCombat(swapped.state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(swapped.state.projectiles).toHaveLength(3);
  });

  it('does not fire a charged volley one frame before the full charge threshold', () => {
    const { player, state } = setup('megaman', 20);
    const held = { ...EMPTY_INPUT, attack: true };
    handlePlayerCombat(state, held, EMPTY_INPUT, 1 / 60);
    for (let frame = 0; frame < 86; frame++) {
      handlePlayerCombat(state, held, held, 1 / 60);
    }
    handlePlayerCombat(state, EMPTY_INPUT, held, 1 / 60);
    expect(state.projectiles).toHaveLength(3);
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(18);
  });

  it('does not enter charge mode without the charged-volley energy reserve', () => {
    const { player, state } = setup('megaman', 10);
    const held = { ...EMPTY_INPUT, attack: true };
    handlePlayerCombat(state, held, EMPTY_INPUT, 1 / 60);
    for (let frame = 0; frame < 87; frame++) {
      handlePlayerCombat(state, held, held, 1 / 60);
    }
    handlePlayerCombat(state, EMPTY_INPUT, held, 1 / 60);

    expect(state.projectiles).toHaveLength(3);
    expect(player.megaManWeaponEnergy.magmaBazooka).toBe(8);
  });

  it('applies the original Proto Man and Rokko-chan muzzle heights', () => {
    const proto = setup('megaman', 20, 3);
    handlePlayerCombat(proto.state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(proto.state.projectiles[0].y).toBe(81);

    const gameBoy = setup('megaman', 20, 2);
    handlePlayerCombat(gameBoy.state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(gameBoy.state.projectiles[0].y).toBe(81);

    const rokko = setup('megaman', 20, 11);
    handlePlayerCombat(rokko.state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(rokko.state.projectiles[0].y).toBe(78);

    const bass = setup('bass', 20, 2);
    handlePlayerCombat(bass.state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(bass.state.projectiles[0].y).toBe(74);
  });

  it('respects the original single non-default MegaManProjectile limit', () => {
    const { state } = setup();
    state.projectiles.push({
      id: 'existing', owner: 'player', kind: 'metal_blade',
      x: 100, y: 100, vx: 0, vy: 0, width: 22, height: 22,
      damage: 2, facing: 1, age: 0, maxAge: 1, bounces: 0,
      gravityScale: 0, properties: [],
    });
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
  });
});


describe('Magma Bazooka source passthrough', () => {
  it('lets the charged variant pass through only when an enemy is defeated', () => {
    const { state } = setup('megaman', 20);
    const held = { ...EMPTY_INPUT, attack: true };
    handlePlayerCombat(state, held, EMPTY_INPUT, 1 / 60);
    for (let frame = 0; frame < 87; frame++) {
      handlePlayerCombat(state, held, held, 1 / 60);
    }
    handlePlayerCombat(state, EMPTY_INPUT, held, 1 / 60);
    expect(state.projectiles.slice(3)).toHaveLength(3);
    expect(state.projectiles.slice(3).every(projectile =>
      projectile.properties.includes('pierce_on_defeat')
    )).toBe(true);
    expect(state.projectiles.slice(0, 3).every(projectile =>
      !projectile.properties.includes('pierce_on_defeat')
    )).toBe(true);
  });
});
