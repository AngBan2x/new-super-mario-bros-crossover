import { afterEach, describe, expect, it, vi } from 'vitest';
import { assets } from '../engine/assets';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { handlePlayerCombat } from '../engine/combat';
import { createHeroEntity } from '../engine/levels';
import { EMPTY_INPUT } from '../engine/input';
import { GameState, HeroEntity, SubWeaponId } from '../types';

const UPGRADE_IDS: Record<SubWeaponId, string> = {
  none: '',
  fire_flower: '',
  hammer: '',
  boomerang: '',
  magic_boomerang: '',
  bomb: '',
  bow: '',
  metal_blade: 'UPG_metalBlade',
  super_arm: 'UPG_superArm',
  pharaoh_shot: 'UPG_pharaohShot',
  charge_kick: 'UPG_chargeKick',
  flame_blast: 'UPG_flameBlast',
  magma_bazooka: 'UPG_magmaBazooka',
  screw_crusher: 'UPG_screwCrusher',
  water_shield: 'UPG_waterShield',
  hard_knuckle: 'UPG_hardKnuckle',
  rush_coil: '',
  missile: '',
  ice_beam: '',
  wave_beam: '',
  bomb_morph: '',
  dagger: '',
  axe: '',
  cross: '',
  holy_water: '',
  stopwatch: '',
  machine_gun: '',
  spread_gun: '',
  laser_gun: '',
  flare_gun: '',
  shuriken: '',
  windmill_shuriken: '',
  fire_wheel: '',
  fire_dragon_ball: '',
  jump_slash: '',
  sophia_missile: '',
  homing_missile: '',
  crusher_beam: '',
};

afterEach(() => vi.restoreAllMocks());

function setup(type: 'megaman' | 'bass', secondary: SubWeaponId = 'metal_blade') {
  vi.spyOn(assets, 'getFrame').mockImplementation((clipName, label) => {
    if (clipName === 'MegaManArm') return { layers: [{ uv: [307, 187, 17, 17] }] } as never;
    if (clipName === 'MegaMan') return { subClips: [{ clip: 'MegaManArm', x: 9, y: -23 }] } as never;
    return null;
  });
  const player = createHeroEntity(type, 0, 100, 100);
  player.subWeapon = 'none';
  player.unlockedWeapons = [secondary];
  player.upgrades = UPGRADE_IDS[secondary] ? [UPGRADE_IDS[secondary]] : [];
  player.attackCooldown = 0;
  const settingsSnapshot = {
    ...DEFAULT_SETTINGS,
    powerupMode: 'classic' as const,
    megaManWeapon: secondary === 'metal_blade' && type === 'megaman' ? 'metal_blade' as const : secondary as typeof DEFAULT_SETTINGS.megaManWeapon,
    bassWeapon: secondary === 'metal_blade' && type === 'bass' ? 'metal_blade' as const : secondary as typeof DEFAULT_SETTINGS.bassWeapon,
  };
  const state = {
    player,
    projectiles: [],
    effects: [],
    settingsSnapshot,
    activeCheats: undefined,
  } as unknown as GameState;
  return { player, state };
}

describe('Mega Man / Bass Classic Mode attack controls', () => {
  it('preserves the swap and Charge Kick toggle through a hero rebuild but resets the Select timer', () => {
    const previous = createHeroEntity('megaman', 0, 100, 100);
    previous.attackButtonsSwapped = true;
    previous.chargeKickSecondaryEnabled = true;
    previous.classicSelectElapsed = 0.2;
    const rebuilt = createHeroEntity('megaman', 0, 100, 100, previous, 'classic');
    expect(rebuilt.attackButtonsSwapped).toBe(true);
    expect(rebuilt.chargeKickSecondaryEnabled).toBe(true);
    expect(rebuilt.classicSelectElapsed).toBeUndefined();
  });

  it('throws a carried Super Arm Brick from the configured secondary button', () => {
    const { player, state } = setup('megaman', 'super_arm');
    player.superArmCarry = { variant: 'brown' };
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('super_arm_brick');
  });

  it('throws a carried Super Arm Brick from Attack when the secondary mapping is swapped', () => {
    const { player, state } = setup('bass', 'super_arm');
    player.attackButtonsSwapped = true;
    player.superArmCarry = { variant: 'brown' };
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('super_arm_brick');
  });

  it('fires the configured secondary weapon from Special when buttons are not swapped', () => {
    const { player, state } = setup('megaman', 'metal_blade');
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('metal_blade');
    expect(player.megaManWeaponEnergy.metalBlade).toBe(110);
  });

  it('fires the configured secondary weapon from Attack when buttons are swapped', () => {
    const { player, state } = setup('megaman', 'metal_blade');
    player.attackButtonsSwapped = true;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('metal_blade');
    expect(player.megaManWeaponEnergy.metalBlade).toBe(110);
  });

  it('routes Special to the primary weapon when buttons are swapped', () => {
    const { player, state } = setup('megaman', 'water_shield');
    player.subWeapon = 'metal_blade';
    player.unlockedWeapons = ['metal_blade', 'water_shield'];
    player.attackButtonsSwapped = true;
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('metal_blade');
  });

  it('lets Bass toggle the attack-button mapping immediately with Select', () => {
    const { player, state } = setup('bass', 'metal_blade');
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(player.attackButtonsSwapped).toBe(true);
  });

  it('waits 350ms before Mega Man swaps, and does not trigger Rush Coil after a hold', () => {
    const { player, state } = setup('megaman', 'metal_blade');
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 0.1);
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, { ...EMPTY_INPUT, select: true }, 0.2);
    expect(player.attackButtonsSwapped).not.toBe(true);
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, { ...EMPTY_INPUT, select: true }, 0.06);
    expect(player.attackButtonsSwapped).toBe(true);
    handlePlayerCombat(state, EMPTY_INPUT, { ...EMPTY_INPUT, select: true }, 1 / 60);
    expect(player.vy).not.toBe(-760);
  });

  it('activates Rush Coil on a quick Mega Man Select release', () => {
    const { player, state } = setup('megaman', 'metal_blade');
    state.activeCheats = { ...DEFAULT_SETTINGS.cheats, infiniteAmmo: true };
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 0.1);
    handlePlayerCombat(state, EMPTY_INPUT, { ...EMPTY_INPUT, select: true }, 1 / 60);
    expect(player.vy).toBe(-760);
    expect(player.onGround).toBe(false);
  });

  it('does not allow Charge Kick to swap buttons; Special toggles its secondary activation', () => {
    const { player, state } = setup('bass', 'charge_kick');
    player.attackButtonsSwapped = true;
    player.subWeapon = 'metal_blade';
    player.unlockedWeapons.push('metal_blade');
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(player.attackButtonsSwapped).toBe(true);
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(player.chargeKickSecondaryEnabled).toBe(true);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles[0].kind).toBe('metal_blade');
    player.slideTimer = 0.5;
    player.chargeKickSlideStarted = false;
    player.megaManWeaponEnergy.chargeKick = 8;
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(player.chargeKickActive).toBe(true);
    expect(player.megaManWeaponEnergy.chargeKick).toBe(4);
  });
});
