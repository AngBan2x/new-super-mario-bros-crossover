import { describe, expect, it } from 'vitest';
import { handlePlayerCombat } from '../engine/combat';
import { EMPTY_INPUT } from '../engine/input';
import { GameState, HeroEntity } from '../types';

function setup(type: 'megaman' | 'bass' = 'megaman', energy = 16) {
  const player = {
    type, x: 100, y: 100, width: 24, height: 32, facing: 1,
    dead: false, slideTimer: 0, chargeKickSlideStarted: false,
    chargeKickActive: false, chargeKickElapsed: 0, chargeKickHitIds: [],
    superArmCarry: { variant: 'brown' },
    megaManWeaponEnergy: { superArm: energy },
    shootAnimTimer: 0, attackCooldown: 0,
  } as unknown as HeroEntity;
  const state = { player, projectiles: [], effects: [], activeCheats: undefined } as unknown as GameState;
  return { player, state };
}

describe('Super Arm throw', () => {
  it.each(['megaman', 'bass'] as const)('throws the carried Brick for %s and spends eight energy', (type) => {
    const { player, state } = setup(type, 16);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      kind: 'super_arm_brick', vx: 280, vy: -320,
      damage: 8, gravityScale: 4 / 3, width: 32, height: 32,
    });
    expect(player.megaManWeaponEnergy.superArm).toBe(8);
    expect(player.superArmCarry).toBeUndefined();
  });

  it('keeps the carried Brick when a quick Classic Select invokes Rush Coil', () => {
    const { player, state } = setup('megaman', 16);
    player.upgrades = ['UPG_superArm'];
    player.unlockedWeapons = ['super_arm'];
    player.megaManWeaponEnergy.rushCoil = 112;
    state.settingsSnapshot = {
      powerupMode: 'classic',
      megaManWeapon: 'super_arm',
    } as GameState['settingsSnapshot'];

    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    handlePlayerCombat(
      state,
      EMPTY_INPUT,
      { ...EMPTY_INPUT, select: true },
      1 / 60,
    );

    expect(state.projectiles.some(projectile => projectile.kind === 'super_arm_brick')).toBe(false);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
    expect(player.megaManWeaponEnergy.superArm).toBe(16);
    expect(player.vy).toBe(-760);
  });

  it('keeps the Brick and energy when the throw cost is unavailable', () => {
    const { player, state } = setup('megaman', 7);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(player.megaManWeaponEnergy.superArm).toBe(7);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
  });
});
