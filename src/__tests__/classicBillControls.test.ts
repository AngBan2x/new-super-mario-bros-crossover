import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { applyPickupToHero, handlePlayerCombat } from '../engine/combat';
import { EMPTY_INPUT } from '../engine/input';
import { buildGameStateFromParsedLevel } from '../engine/levels';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';

function makeBillState(overrides: Partial<typeof DEFAULT_SETTINGS> = {}) {
  const rows = Array.from({ length: 15 }, () => Array(20).fill('0'));
  rows[14] = Array(20).fill('groundNormal');
  const xml = serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: rows }]);
  const level = parseLevelDataXml(xml).get('1-1')!;
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level,
    areaId: 'a',
    charId: 'bill',
    settings: { ...DEFAULT_SETTINGS, ...overrides },
  });
}

describe('Classic Bill attack preferences and swapping', () => {
  it('uses the configured Fire Flower weapon on Attack and the configured Mushroom weapon on Special', () => {
    const state = makeBillState({
      powerupMode: 'classic',
      billFirstWeapon: 'machine_gun',
      billSecondWeapon: 'spread_gun',
    });
    applyPickupToHero(state, 'fireFlower');
    expect(state.player.upgrades).toContain('UPG_spread');
    expect(state.player.upgrades).not.toContain('UPG_machine');

    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles.some(projectile => projectile.attackId === 'bill_spread')).toBe(true);

    const secondary = makeBillState({
      powerupMode: 'classic',
      billFirstWeapon: 'machine_gun',
      billSecondWeapon: 'spread_gun',
    });
    applyPickupToHero(secondary, 'fireFlower');
    handlePlayerCombat(secondary, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(secondary.projectiles[0]?.attackId).toBe('bill_machine_gun');
    expect(secondary.player.upgrades).not.toContain('UPG_machine');
  });

  it('toggles primary and secondary attack assignment with Select', () => {
    const state = makeBillState({
      powerupMode: 'classic',
      billFirstWeapon: 'laser_gun',
      billSecondWeapon: 'flare_gun',
    });
    applyPickupToHero(state, 'fireFlower');
    expect(state.settingsSnapshot?.powerupMode).toBe('classic');
    expect(state.player.type).toBe('bill');
    expect(state.player.powerTier).toBe(2);
    expect(state.player.attackButtonsSwapped).toBe(false);
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.player.attackButtonsSwapped).toBe(true);

    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles[0]?.attackId).toBe('bill_laser');

    state.projectiles = [];
    state.player.attackCooldown = 0;
    state.player.attackTimer = 0;
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles.some(projectile => projectile.attackId === 'bill_flare')).toBe(true);
  });

  it('resets the swapped state on the first Fire Flower pickup', () => {
    const state = makeBillState({ powerupMode: 'classic' });
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.player.attackButtonsSwapped).toBe(true);
    applyPickupToHero(state, 'fireFlower');
    expect(state.player.attackButtonsSwapped).toBe(false);
  });

  it('does not use either Bill attack button while climbing a vine', () => {
    const state = makeBillState({
      powerupMode: 'classic',
      billFirstWeapon: 'machine_gun',
      billSecondWeapon: 'spread_gun',
    });
    applyPickupToHero(state, 'fireFlower');
    state.player.climbingVine = true;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    handlePlayerCombat(state, { ...EMPTY_INPUT, special: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(0);
  });

describe('Classic Bill machine-gun burst cadence', () => {
  it('stops after six shots and starts the source 50ms inter-burst delay', () => {
    const state = makeBillState({
      powerupMode: 'classic',
      billFirstWeapon: 'machine_gun',
    });
    state.player.powerTier = 1;
    const held = { ...EMPTY_INPUT, attack: true };

    handlePlayerCombat(state, held, EMPTY_INPUT, 0);
    expect(state.projectiles).toHaveLength(1);
    state.projectiles = [];

    for (let shot = 1; shot < 6; shot += 1) {
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, held, held, 0);
      expect(state.projectiles, `shot ${shot + 1}`).toHaveLength(1);
      state.projectiles = [];
    }

    expect(state.player.billMachineBurstShots).toBe(6);
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, held, held, 0);

    expect(state.projectiles).toHaveLength(0);
    expect(state.player.billMachinePauseTimer).toBe(0.05);
    expect(state.player.billMachineBurstShots).toBe(6);
  });
});

});
