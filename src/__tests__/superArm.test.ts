import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { GameState, HeroEntity, TileData } from '../types';
import { tryPickUpSuperArmBrick } from '../engine/superArm';

function setup(tile: TileData = { kind: 'brick', token: 'brick', mods: {}, variant: 'brown' }) {
  const player = {
    type: 'megaman',
    x: 48,
    y: 64,
    width: 24,
    height: 32,
    facing: 1,
    slideTimer: 0,
    shootAnimTimer: 0,
    megaManPrimaryEnergyWeapon: 'superArm',
    megaManWeaponEnergy: { superArm: 112 },
  } as unknown as HeroEntity;
  const state = {
    cols: 3,
    rows: 3,
    tiles: [
      [{ kind: 'empty', token: '0', mods: {} }, { kind: 'empty', token: '0', mods: {} }, { kind: 'empty', token: '0', mods: {} }],
      [{ kind: 'empty', token: '0', mods: {} }, tile, { kind: 'empty', token: '0', mods: {} }],
      [{ kind: 'empty', token: '0', mods: {} }, { kind: 'empty', token: '0', mods: {} }, { kind: 'empty', token: '0', mods: {} }],
    ],
  } as unknown as GameState;
  return { player, state };
}

describe('Super Arm brick pickup', () => {
  it('removes and carries only an empty ordinary brick while attack is held', () => {
    const { player, state } = setup();
    expect(tryPickUpSuperArmBrick(state, player, true)).toBe(true);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
    expect(state.tiles[1][1]).toEqual({ kind: 'empty', token: '0', mods: {} });
    expect(player.megaManWeaponEnergy.superArm).toBe(112);
  });

  it.each(['megaman', 'bass'] as const)('allows %s to pick up Super Arm as the configured Classic Mode secondary', (type) => {
    const { player, state } = setup();
    player.type = type;
    player.megaManPrimaryEnergyWeapon = undefined;
    player.upgrades = ['UPG_superArm'];
    player.unlockedWeapons = ['super_arm'];
    state.settingsSnapshot = {
      ...DEFAULT_SETTINGS,
      powerupMode: 'classic',
      megaManWeapon: 'super_arm',
      bassWeapon: 'super_arm',
    };
    expect(tryPickUpSuperArmBrick(state, player, false, true)).toBe(true);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
  });

  it('uses the swapped physical Attack button for a secondary Super Arm pickup', () => {
    const { player, state } = setup();
    player.megaManPrimaryEnergyWeapon = undefined;
    player.upgrades = ['UPG_superArm'];
    player.unlockedWeapons = ['super_arm'];
    player.attackButtonsSwapped = true;
    state.settingsSnapshot = {
      ...DEFAULT_SETTINGS,
      powerupMode: 'classic',
      megaManWeapon: 'super_arm',
    };
    expect(tryPickUpSuperArmBrick(state, player, true, false)).toBe(true);
  });

  it('does not pick up a brick containing an item', () => {
    const { player, state } = setup({ kind: 'brick', token: 'brick', mods: {}, item: 'Mushroom' });
    expect(tryPickUpSuperArmBrick(state, player, true)).toBe(false);
    expect(state.tiles[1][1].kind).toBe('brick');
  });

  it('does not pick up an ItemBlock', () => {
    const { player, state } = setup({ kind: 'qblock', token: 'qblock', mods: {} });
    expect(tryPickUpSuperArmBrick(state, player, true)).toBe(false);
  });

  it('requires the selected Super Arm, held attack, sufficient energy and a free arm', () => {
    const a = setup();
    a.player.megaManPrimaryEnergyWeapon = undefined;
    expect(tryPickUpSuperArmBrick(a.state, a.player, true)).toBe(false);
    const b = setup();
    expect(tryPickUpSuperArmBrick(b.state, b.player, false)).toBe(false);
    const c = setup();
    c.player.megaManWeaponEnergy.superArm = 7;
    expect(tryPickUpSuperArmBrick(c.state, c.player, true)).toBe(false);
    const e = setup();
    e.player.superArmCarry = {};
    expect(tryPickUpSuperArmBrick(e.state, e.player, true)).toBe(false);
  });

  it('rejects other characters and sliding or shooting states', () => {
    const a = setup();
    a.player.type = 'mario';
    expect(tryPickUpSuperArmBrick(a.state, a.player, true)).toBe(false);
    const b = setup();
    b.player.slideTimer = 0.1;
    expect(tryPickUpSuperArmBrick(b.state, b.player, true)).toBe(false);
    const c = setup();
    c.player.shootAnimTimer = 0.1;
    expect(tryPickUpSuperArmBrick(c.state, c.player, true)).toBe(false);
  });
});
