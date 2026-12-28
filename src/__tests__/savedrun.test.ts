import { describe, expect, it } from 'vitest';
import { loadSavedRunFromStorage, saveRunToStorage, STORAGE_SAVED_RUN } from '../engine/menuState';

describe('saved campaign progression', () => {
  it('round-trips per-character progression snapshots with a saved run', () => {
    localStorage.removeItem(STORAGE_SAVED_RUN);
    const run = {
      campaignId: 'smb' as const,
      levelId: '2-1',
      character: 'mario' as const,
      score: 1200,
      coins: 8,
      lives: 4,
      difficulty: 'normal' as const,
      gameMode: 'standard' as const,
      powerupMode: 'modern' as const,
      mapSkin: 0,
      characterStates: {
        megaman: {
          type: 'megaman' as const,
          ammo: 24,
          megaManWeaponEnergy: { metalBlade: 40 },
        },
        link: {
          type: 'link' as const,
          linkBombAmmo: 6,
          linkArrowAmmo: 11,
        },
      },
      savedAt: '2026-12-20T12:00:00.000Z',
    };

    saveRunToStorage(run);

    expect(loadSavedRunFromStorage()).toEqual(run);
    localStorage.removeItem(STORAGE_SAVED_RUN);
  });

  it('loads legacy saved runs without a per-character snapshot map', () => {
    const legacyRun = {
      campaignId: 'smb',
      levelId: '1-1',
      character: 'mario',
      score: 0,
      coins: 0,
      lives: 5,
      difficulty: 'normal',
      gameMode: 'single_char',
      powerupMode: 'modern',
      mapSkin: 0,
      savedAt: '2026-12-20T12:00:00.000Z',
    };
    localStorage.setItem(STORAGE_SAVED_RUN, JSON.stringify(legacyRun));

    expect(loadSavedRunFromStorage()).toEqual(legacyRun);
    localStorage.removeItem(STORAGE_SAVED_RUN);
  });
});

describe('saved Survival state', () => {
  it('round-trips the fallen roster and revival gate', () => {
    const run = {
      campaignId: 'smb' as const,
      levelId: '3-1',
      character: 'luigi' as const,
      score: 500,
      coins: 2,
      lives: 4,
      difficulty: 'normal' as const,
      gameMode: 'survival' as const,
      powerupMode: 'modern' as const,
      mapSkin: 0,
      survivalState: {
        roster: {
          mario: 'fallen' as const,
          luigi: 'alive' as const,
          link: 'fallen' as const,
          megaman: 'fallen' as const,
          bass: 'fallen' as const,
          samus: 'fallen' as const,
          simon: 'fallen' as const,
          bill: 'fallen' as const,
          ryu: 'fallen' as const,
          sophia: 'fallen' as const,
        },
        enabledCharacters: ['mario', 'luigi', 'link', 'megaman', 'bass', 'samus', 'simon', 'bill', 'ryu', 'sophia'] as const,
        revivalAvailable: true,
        upgradeProgress: {},
        pendingUpgradePickups: {},
      },
      savedAt: '2026-12-20T12:00:00.000Z',
    };
    saveRunToStorage(run);
    expect(loadSavedRunFromStorage()).toEqual(run);
    localStorage.removeItem(STORAGE_SAVED_RUN);
  });
});
