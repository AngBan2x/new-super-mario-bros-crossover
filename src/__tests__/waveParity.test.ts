/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import {
  As3MenuAppContext,
  createInitialAs3MenuRuntime,
  enqueueGameplayMessages,
  handleAs3MenuKeyDown,
} from '../engine/as3Menus';
import {
  getBackgroundLayerSpec,
  getRisingWaterOffsetY,
  getWaterHazeOffsetY,
  resolveAreaVisualLayers,
  WaterShiftingBgSimulation,
} from '../engine/backgrounds';
import { captureInput } from '../engine/input';
import { DEFAULT_GAMEPAD_MAPPINGS, DEFAULT_KEY_MAPPINGS, KONAMI_ACTION_SEQUENCE } from '../engine/menuState';
import {
  consumeTutorialMessages,
  formatCheatUnlockMessages,
  formatTutorialMessage,
  TUTORIAL_DEFINITIONS,
} from '../engine/tutorials';
import {
  ONE_SHOT_MUSIC_TYPES,
  resolveBgmSongSpec,
  resolveEffectiveConsoleIndex,
} from '../utils/audio';

function createStubMenuCtx(overrides: Partial<As3MenuAppContext> = {}): As3MenuAppContext {
  return {
    campaignId: 'smb',
    levelIds: ['1-1'],
    selectedLevelId: '1-1',
    selectedChar: 'mario',
    settings: {
      ...DEFAULT_SETTINGS,
      perCharSkin: { ...DEFAULT_SETTINGS.perCharSkin },
      cheats: { ...DEFAULT_SETTINGS.cheats },
    },
    keyMappings: { ...DEFAULT_KEY_MAPPINGS },
    statProgress: {
      enemiesDefeated: 0,
      enemiesStomped: 0,
      cheepCheepsDefeated: 0,
      hammerBrosDefeated: 0,
      continuesUsed: 0,
      ammoPickupsCollected: 0,
      armoredEnemiesDefeated: 0,
      bricksBroken: 0,
      unlockedCheatKeys: [],
      beatGameStatus: { smb: 'none', lostLevels: 'none', special: 'none' },
    },
    savedRun: null,
    optionsReturnTo: 'start_menu',
    isPlaytestingEditor: false,
    isFullscreen: false,
    inActiveGameplayLevel: false,
    playerLives: 3,
    playerScore: 0,
    playerCoins: 0,
    playerPowerTier: 0,
    rescueCharId: 'mario',
    rescueCharSkin: 0,
    isFinalCastleRescue: false,
    onNavigate: vi.fn(),
    onUpdateSettings: vi.fn(),
    onUpdateKeys: vi.fn(),
    onSelectCampaign: vi.fn(),
    onSelectLevel: vi.fn(),
    onSelectCharacter: vi.fn(),
    onLaunchGame: vi.fn(),
    onGoToLevelSelectTarget: vi.fn(),
    onResumeGame: vi.fn(),
    onSaveRunFile: vi.fn(),
    onRequestLoadRunFile: vi.fn(),
    onLoadQuickSave: vi.fn(),
    onContinueAfterGameOver: vi.fn(),
    onTimeUpExpired: vi.fn(),
    onQuitToTitle: vi.fn(),
    onReturnToEditor: vi.fn(),
    onToggleFullscreen: vi.fn(),
    onCreditsFinished: vi.fn(),
    ...overrides,
  };
}

describe('Wave 1: AS3 Backgrounds, WaterHaze & RisingWater parity', () => {
  it('resolves water shifting, water haze screen blend, and rising water foreground specs', () => {
    const wsSpec = getBackgroundLayerSpec('bg_001_04_01_01');
    expect(wsSpec).not.toBeNull();
    expect(wsSpec?.specialType).toBe('ws');

    const whSpec = getBackgroundLayerSpec('fg_001_11_01_00');
    expect(whSpec).not.toBeNull();
    expect(whSpec?.specialType).toBe('wh');
    expect(whSpec?.blendMode).toBe('screen');

    const resolved = resolveAreaVisualLayers({
      skinNum: 1,
      themeNum: 4,
      setNum: 1,
      backgrounds: {
        bg_001_04_01_01: '/assets/extracted/backgrounds/bg_001_04_01_01.png',
        fg_001_04_01_00: '/assets/extracted/backgrounds/fg_001_04_01_00.png',
      },
      hasClip: () => false,
    });
    expect(resolved.backgroundLayers.length).toBeGreaterThan(0);
    expect(resolved.foregroundLayers.length).toBeGreaterThan(0);
  });

  it('advances WaterShiftingBgSimulation and water overlay offsets cleanly', () => {
    const sim = new WaterShiftingBgSimulation();
    expect(sim.advanceToElapsed(0.5)).toBe(true);
    let hasPositiveShift = false;
    for (let y = 112; y <= 247; y++) {
      if (sim.getRowOffset(y) > 0) {
        hasPositiveShift = true;
        break;
      }
    }
    expect(hasPositiveShift).toBe(true);

    const haze0 = getWaterHazeOffsetY(0);
    const haze1 = getWaterHazeOffsetY(0.54);
    expect(haze1).not.toBe(haze0);
    expect(getRisingWaterOffsetY(0)).toBe(40);
    expect(getRisingWaterOffsetY(0.45)).not.toBe(40);
  });
});

describe('Wave 2: AS3 Music Playlists & One-Shot Cue Resolution', () => {
  it('marks non-looping fanfare and warning themes as one-shot music', () => {
    for (const key of [
      'DIE',
      'GAME_OVER',
      'WIN',
      'WIN_CASTLE',
      'CHOOSE_CHARACTER',
      'TIME_UP_WARNING',
      'INTRO_LEVEL',
      'CONTRA_TITLE',
    ] as const) {
      expect(ONE_SHOT_MUSIC_TYPES.has(key)).toBe(true);
    }
  });

  it('resolves console indices and special playlists including Proto Man whistle & Contra code BGM', () => {
    expect(resolveEffectiveConsoleIndex('normal', { mapSkin: 0, charId: 'mario', charSkin: 0 }, 'nes')).toBe(0);
    expect(resolveEffectiveConsoleIndex('normal', { mapSkin: 0, charId: 'mario', charSkin: 0 }, 'snes')).toBe(1);
    expect(resolveEffectiveConsoleIndex('normal', { mapSkin: 0, charId: 'mario', charSkin: 0 }, 'gb')).toBe(2);

    const contraSpec = resolveBgmSongSpec(
      'CONTRA_TITLE',
      false,
      { mapSkin: 0, themeNum: 1, setNum: 1, musicType: 'normal', charId: 'mario', charSkin: 0 },
      'nes',
      'map'
    );
    expect(contraSpec).not.toBeNull();
    expect(contraSpec?.loop).toBe(false);
    expect(contraSpec?.song.manifestKey.toLowerCase()).toContain('contra');

    const protoSpec = resolveBgmSongSpec(
      'CHOOSE_CHARACTER',
      false,
      { mapSkin: 0, themeNum: 1, setNum: 1, musicType: 'normal', charId: 'megaman', charSkin: 3 },
      'character',
      'character'
    );
    expect(protoSpec).not.toBeNull();
    expect(protoSpec?.loop).toBe(false);
    expect(protoSpec?.song.manifestKey.toLowerCase()).toContain('megaman');
  });
});

describe('Wave 3: Tutorials, Cheat Unlock Alerts & Strict Konami Cancel', () => {
  it('contains all 44 TUT_VEC tutorials and substitutes mapped button labels', () => {
    expect(TUTORIAL_DEFINITIONS.length).toBe(44);
    const formatted = formatTutorialMessage(
      'Press JMP_BTN to jump, ATK_BTN to attack, SPC_BTN special, SEL_BTN swap, PSE_BTN pause.',
      DEFAULT_KEY_MAPPINGS
    );
    expect(formatted).toBe('Press X to jump, Z to attack, L-Shift special, Tab swap, Enter pause.');
  });

  it('consumes tutorials once per cache, resolves bill rapid alias, and formats cheat unlock notices', () => {
    const cache = new Set<string>();
    const first = consumeTutorialMessages('UPG_rapid1', true, DEFAULT_KEY_MAPPINGS, cache);
    expect(first.length).toBe(1);
    expect(first[0]).toContain('Rapid:');
    const second = consumeTutorialMessages('UPG_rapid1', true, DEFAULT_KEY_MAPPINGS, cache);
    expect(second).toEqual([]);

    expect(formatCheatUnlockMessages(['evilHammerBros', 'infiniteTime'], true)).toEqual([
      'You unlocked Evil Hammer Bros. cheat!',
      'You unlocked Infinite Time cheat!',
    ]);
    expect(formatCheatUnlockMessages(['evilHammerBros'], false)).toEqual([]);
  });

  it('enforces strict Konami input in options_cheats (wrong key cancels, 10-step sequence unlocks all cheats)', () => {
    const rt = createInitialAs3MenuRuntime(0);
    const ctx = createStubMenuCtx();

    // Wrong key cancels cleanly
    rt.enteringCheatCode = true;
    rt.cheatCodeIndex = 2;
    handleAs3MenuKeyDown(rt, 'options_cheats', 'ArrowLeft', ctx, 10);
    expect(rt.enteringCheatCode).toBe(false);
    expect(rt.cheatCodeIndex).toBe(0);

    // Full 10-step Konami sequence
    rt.enteringCheatCode = true;
    rt.cheatCodeIndex = 0;
    const keyForToken: Record<(typeof KONAMI_ACTION_SEQUENCE)[number], string> = {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      attack: 'KeyZ',
      jump: 'KeyX',
    };
    for (const tok of KONAMI_ACTION_SEQUENCE) {
      handleAs3MenuKeyDown(rt, 'options_cheats', keyForToken[tok], ctx, 20);
    }
    expect(rt.enteringCheatCode).toBe(false);
    expect(ctx.onUpdateSettings).toHaveBeenCalledTimes(1);
  });

  it('queues and advances sequential gameplay tutorial/unlock modals cleanly', () => {
    const rt = createInitialAs3MenuRuntime(0);
    const ctx = createStubMenuCtx();
    enqueueGameplayMessages(rt, ['First hint', 'Second hint'], 100);
    expect(rt.modal?.message).toBe('First hint');
    expect(rt.gameplayMessageQueue.length).toBe(1);

    handleAs3MenuKeyDown(rt, 'playing', 'Enter', ctx, 200);
    expect(rt.modal?.message).toBe('Second hint');

    handleAs3MenuKeyDown(rt, 'playing', 'Enter', ctx, 300);
    expect(rt.modal).toBeNull();
  });
});

describe('Wave 4: Input Snapshot Virtual Touch Controls Merging', () => {
  it('merges virtualButtons into captureInput alongside keyboard input', () => {
    const snap = captureInput(
      { ArrowRight: true },
      DEFAULT_KEY_MAPPINGS,
      -1,
      DEFAULT_GAMEPAD_MAPPINGS,
      { jump: true, attack: true, start: true }
    );
    expect(snap.right).toBe(true);
    expect(snap.jump).toBe(true);
    expect(snap.attack).toBe(true);
    expect(snap.start).toBe(true);
    expect(snap.left).toBe(false);
  });
});
