import { describe, expect, it } from 'vitest';
import {
  canContinueSurvival,
  consumeSurvivalSelection,
  createSurvivalState,
  getSurvivalSelectableCharacters,
  markSurvivalCharacterDead,
  openSurvivalRevivalGate,
  isSurvivalRevivalGateLevel,
  getSurvivalContinueLevelId,
  restoreLegacySurvivalState,
  restoreSurvivalState,
  getSurvivalFullyUpgradedCharacters,
  clearPendingSurvivalUpgradePickups,
  strengthenSurvivalCharacter,
} from '../engine/survival';

describe('Survival roster lifecycle', () => {
  it('starts every enabled character fallen and opens the initial revival gate', () => {
    const state = createSurvivalState(['mario', 'luigi']);
    expect(state.roster.mario).toBe('fallen');
    expect(state.roster.luigi).toBe('fallen');
    expect(state.revivalAvailable).toBe(true);
    expect(getSurvivalSelectableCharacters(state, true)).toEqual(['mario', 'luigi']);
  });

  it('spends one life to revive a fallen character', () => {
    const state = createSurvivalState(['mario', 'luigi']);
    const result = consumeSurvivalSelection(state, 'mario', 5, true);
    expect(result?.lives).toBe(4);
    expect(result?.revived).toBe(true);
    expect(result?.strengthen).toBe(false);
    expect(result?.state.roster.mario).toBe('alive');
    expect(result?.state.revivalAvailable).toBe(false);
  });

  it('does not spend a life to revive when Infinite Lives is enabled', () => {
    const state = createSurvivalState(['mario', 'luigi']);
    const result = consumeSurvivalSelection(state, 'mario', 5, true, [], false, true);
    expect(result?.lives).toBe(5);
    expect(result?.revived).toBe(true);
    expect(result?.state.roster.mario).toBe('alive');
    expect(result?.state.revivalAvailable).toBe(false);
  });

  it('does not spend a life when normal selection picks a living character', () => {
    const base = createSurvivalState(['mario', 'luigi']);
    const state = { ...base, roster: { ...base.roster, mario: 'alive' as const }, revivalAvailable: false };
    const result = consumeSurvivalSelection(state, 'mario', 3, false);
    expect(result?.lives).toBe(3);
    expect(result?.revived).toBe(false);
    expect(result?.strengthen).toBe(false);
  });

  it('filters fallen characters from ordinary selection', () => {
    const base = createSurvivalState(['mario', 'luigi', 'link']);
    const state = { ...base, roster: { ...base.roster, mario: 'alive' as const, link: 'alive' as const } };
    expect(getSurvivalSelectableCharacters(state, false)).toEqual(['mario', 'link']);
    expect(getSurvivalSelectableCharacters(state, true)).toEqual(['mario', 'luigi', 'link']);
  });

  it('marks only the active character fallen on death without changing lives', () => {
    const base = createSurvivalState(['mario', 'luigi']);
    const selected = consumeSurvivalSelection(base, 'mario', 5, true)!.state;
    const afterDeath = markSurvivalCharacterDead(selected, 'mario');
    expect(afterDeath.roster.mario).toBe('fallen');
    expect(afterDeath.roster.luigi).toBe('fallen');
    expect(canContinueSurvival(afterDeath)).toBe(false);
  });

  it('switches to another living character after death and ends only when the last survivor falls', () => {
    const base = createSurvivalState(['mario', 'luigi', 'link']);
    const state = {
      ...base,
      roster: { ...base.roster, mario: 'alive' as const, luigi: 'alive' as const },
      revivalAvailable: false,
    };

    const afterMarioDies = markSurvivalCharacterDead(state, 'mario');
    expect(afterMarioDies.roster.mario).toBe('fallen');
    expect(afterMarioDies.roster.luigi).toBe('alive');
    expect(canContinueSurvival(afterMarioDies)).toBe(true);
    expect(getSurvivalSelectableCharacters(afterMarioDies, false)).toEqual(['luigi']);

    const selection = consumeSurvivalSelection(afterMarioDies, 'luigi', 4, false);
    expect(selection?.lives).toBe(4);
    expect(selection?.state.roster.luigi).toBe('alive');

    const afterLuigiDies = markSurvivalCharacterDead(selection!.state, 'luigi');
    expect(canContinueSurvival(afterLuigiDies)).toBe(false);
    expect(getSurvivalSelectableCharacters(afterLuigiDies, false)).toEqual([]);
  });

  it('keeps the active character alive with Infinite Lives', () => {
    const base = createSurvivalState(['mario']);
    const alive = consumeSurvivalSelection(base, 'mario', 5, true)!.state;
    expect(markSurvivalCharacterDead(alive, 'mario', true)).toBe(alive);
  });

  it('allows revival only after a gate and charges one life to strengthen a living hero', () => {
    const base = createSurvivalState(['mario', 'luigi']);
    const first = consumeSurvivalSelection(base, 'mario', 5, true)!;
    const livingState = { ...first.state, roster: { ...first.state.roster, luigi: 'alive' as const } };
    const afterDeath = markSurvivalCharacterDead(livingState, 'mario');
    expect(consumeSurvivalSelection(afterDeath, 'luigi', 4, true)).toBeNull();
    const gate = openSurvivalRevivalGate(afterDeath);
    const strengthened = consumeSurvivalSelection(gate, 'luigi', 4, true);
    expect(strengthened?.lives).toBe(3);
    expect(strengthened?.revived).toBe(false);
    expect(strengthened?.strengthen).toBe(true);
  });

  it('rejects revival without a remaining life and rejects fallen heroes in normal mode', () => {
    const state = createSurvivalState(['mario']);
    expect(consumeSurvivalSelection(state, 'mario', 0, true)).toBeNull();
    expect(consumeSurvivalSelection({ ...state, revivalAvailable: false }, 'mario', 5, false)).toBeNull();
  });
});

describe('Survival revival eligibility', () => {
  it('excludes fully upgraded living characters from revival selection', () => {
    const base = createSurvivalState(['mario', 'luigi']);
    const state = {
      ...base,
      roster: { ...base.roster, mario: 'alive' as const },
      revivalAvailable: true,
    };
    expect(getSurvivalSelectableCharacters(state, true, ['mario'])).toEqual(['luigi']);
    expect(consumeSurvivalSelection(state, 'mario', 5, true, ['mario'])).toBeNull();
  });
});

  it('does not allow reviving a fallen character who is already fully upgraded', () => {
    const state = createSurvivalState(['mario']);
    expect(getSurvivalSelectableCharacters(state, true, ['mario'])).not.toContain('mario');
    expect(consumeSurvivalSelection(state, 'mario', 5, true, ['mario'])).toBeNull();
  });

describe('Survival upgrade progress persistence', () => {
  it('initializes source start-with upgrades and only supported replacement effects', () => {
    const state = createSurvivalState();
    expect(state.upgradeProgress.ryu?.obtained).toContain('UPG_shuriken');
    expect(state.upgradeProgress.simon?.obtained).toContain('UPG_dagger');
    expect(state.upgradeProgress.samus?.obtained).toContain('UPG_morphBall');
    expect(state.upgradeProgress.megaman?.replaceableUpgrades.UPG_superArm).toBe('UPG_energyBalancer');
    expect(state.upgradeProgress.bill?.replaceableUpgrades).toEqual({});
    expect(getSurvivalFullyUpgradedCharacters(state)).toEqual([]);
  });

  it('restores missing progress from saved character upgrades and keeps active character alive', () => {
    const state = restoreSurvivalState(
      { enabledCharacters: ['mario', 'luigi'], revivalAvailable: true },
      'mario',
      { mario: { upgrades: ['UPG_fireFlower'] } },
    );
    expect(state.roster.mario).toBe('alive');
    expect(state.upgradeProgress.mario?.obtained).toContain('UPG_fireFlower');
    expect(state.upgradeProgress.luigi?.obtained).not.toContain('UPG_fireFlower');
  });

  it('preserves saved progress and filters unsupported replacement targets during restore', () => {
    const initial = createSurvivalState();
    const billProgress = initial.upgradeProgress.bill!;
    const restored = restoreSurvivalState({
      ...initial,
      upgradeProgress: {
        ...initial.upgradeProgress,
        bill: { ...billProgress, replaceableUpgrades: { UPG_laser: 'UPG_rapid1' } },
      },
    }, 'mario');
    expect(restored.upgradeProgress.bill?.replaceableUpgrades).toEqual({});
    expect(restored.upgradeProgress.mario).toEqual(initial.upgradeProgress.mario);
  });

  it('clears only the applied character pending pickups', () => {
    const state = createSurvivalState();
    state.pendingUpgradePickups = {
      mario: ['UPG_fireFlower'],
      luigi: ['UPG_fireFlower'],
    };
    const cleared = clearPendingSurvivalUpgradePickups(state, 'mario');
    expect(cleared.pendingUpgradePickups.mario).toBeUndefined();
    expect(cleared.pendingUpgradePickups.luigi).toEqual(['UPG_fireFlower']);
  });

  it('uses classic Mushroom and Fire Flower completion rather than modern tier exhaustion', () => {
    const state = createSurvivalState(['mario', 'luigi']);
    const marioProgress = state.upgradeProgress.mario!;
    state.upgradeProgress.mario = { ...marioProgress, obtained: ['mushroom', 'fireFlower'] };
    expect(getSurvivalFullyUpgradedCharacters(state, true)).toContain('mario');
    expect(getSurvivalFullyUpgradedCharacters(state, false)).not.toContain('mario');
  });
});

describe('Survival two-upgrade strengthening', () => {
  it('selects and persists two source-priority upgrades for a living Mario', () => {
    const state = createSurvivalState(['mario']);
    const result = strengthenSurvivalCharacter(state, 'mario', {
      characterId: 'mario',
      canGetMushroom: true,
      isMarioBase: true,
      classicPowerupMode: false,
    }, () => 0);
    expect(result.upgrades).toEqual(['mushroom', 'fireFlower']);
    expect(result.state.pendingUpgradePickups.mario).toEqual(result.upgrades);
    expect(result.state.upgradeProgress.mario?.obtained).toEqual(expect.arrayContaining(['mushroom', 'fireFlower']));
  });

  it('selects a regular tier upgrade after Mushroom priority for modern Link', () => {
    const state = createSurvivalState(['link']);
    const result = strengthenSurvivalCharacter(state, 'link', {
      characterId: 'link',
      canGetMushroom: true,
      isMarioBase: false,
      classicPowerupMode: false,
    }, () => 0);
    expect(result.upgrades[0]).toBe('mushroom');
    expect(result.upgrades[1]).toMatch(/^UPG_/);
    expect(result.state.upgradeProgress.link?.obtained).toContain('UPG_blueRing');
  });

  it('skips Mushroom and Fire Flower priority for Bill in Classic mode', () => {
    const state = createSurvivalState(['bill']);
    const result = strengthenSurvivalCharacter(state, 'bill', {
      characterId: 'bill',
      canGetMushroom: false,
      isMarioBase: false,
      classicPowerupMode: true,
    }, () => 0);
    expect(result.upgrades[0]).toBe('UPG_laser');
    expect(result.upgrades[1]).toMatch(/^UPG_/);
  });
});

describe('Survival source revival gates', () => {
  it('opens after ordinary world-ending stages and the final-world 8-3 exception', () => {
    expect(isSurvivalRevivalGateLevel('1-4')).toBe(true);
    expect(isSurvivalRevivalGateLevel('7-4')).toBe(true);
    expect(isSurvivalRevivalGateLevel('8-3')).toBe(true);
    expect(isSurvivalRevivalGateLevel('8-4')).toBe(true);
    expect(isSurvivalRevivalGateLevel('1-3')).toBe(false);
    expect(isSurvivalRevivalGateLevel('8-2')).toBe(false);
    expect(isSurvivalRevivalGateLevel('custom-level')).toBe(false);
  });

  it('keeps living characters unavailable while the two-upgrade strengthening port is gated off', () => {
    const base = createSurvivalState(['mario', 'luigi']);
    const state = {
      ...base,
      roster: { ...base.roster, mario: 'alive' as const },
      revivalAvailable: true,
    };
    expect(getSurvivalSelectableCharacters(state, true, [], false)).toEqual(['luigi']);
    expect(consumeSurvivalSelection(state, 'mario', 5, true, [], false)).toBeNull();
    expect(consumeSurvivalSelection(state, 'luigi', 5, true, [], false)?.strengthen).toBe(false);
  });
});

describe('Survival legacy save migration', () => {
  it('restores the saved active character as the only living roster member', () => {
    const state = restoreLegacySurvivalState('luigi');
    expect(state.roster.luigi).toBe('alive');
    expect(state.roster.mario).toBe('fallen');
    expect(state.revivalAvailable).toBe(false);
    expect(getSurvivalSelectableCharacters(state, false)).toEqual(['luigi']);
  });
});

describe('Survival continue level', () => {
  it('restarts at level 1 of the current world, matching changeToFirstWorldLevel', () => {
    expect(getSurvivalContinueLevelId('1-4')).toBe('1-1');
    expect(getSurvivalContinueLevelId('8-3')).toBe('8-1');
    expect(getSurvivalContinueLevelId('12-2')).toBe('12-1');
  });

  it('preserves non-standard level identifiers', () => {
    expect(getSurvivalContinueLevelId('custom-level')).toBe('custom-level');
    expect(getSurvivalContinueLevelId('1-2-area-b')).toBe('1-2-area-b');
  });
});
