/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AS3_DISCLAIMER_TEXT,
  AS3_LINKS,
  CAMPAIGN_LIST,
  CHAR_META,
  CHAR_ORDER,
  CHAR_SELECT_GRID_ORDER,
  CLASSIC_WEAPON_CHOICES,
  ENEMY_SKIN_NUMS,
  EXACT_CREDITS_TEXT,
  MAIN_MAP_SKIN_ORDER,
  MAP_SKIN_SETS,
  SUBWEAPON_LABELS,
} from '../data/catalog';
import {
  ActionMappings,
  AttackStrengthOption,
  CampaignId,
  CharacterId,
  CheatSettings,
  ClassicDamageResponseOption,
  CoinSoundOption,
  DamageResponseOption,
  EnemySpeedOption,
  GameModeOption,
  GameSettingsState,
  GoombaReplacementOption,
  ItemDropRateOption,
  MusicConsoleOption,
  MusicSetOption,
  PiranhaSpawnOption,
  PowerupModeOption,
  StatProgressState,
  SubWeaponId,
} from '../types';
import { soundManager } from '../utils/audio';
import {
  CharSelectCellSpec,
  drawBootLogoScreen,
  drawCharacterSelectOverlay,
  drawDungeonRescueOverlay,
  drawGridMenuBox,
  drawInformativeBlackScreen,
  drawMenuBox,
  drawPlainMessageBox,
  drawTitleOverlay,
  getMapSkinShortName,
  getSkinPreviewDimensions,
  GridItemSpec,
  MenuBoxItemSpec,
  UiHitbox,
} from './bitmapUi';
import {
  applySkinPresetFilter,
  CheatItemKey,
  DEFAULT_KEY_MAPPINGS,
  getEnabledCharacterCount,
  getEnabledCharSkins,
  getEnabledMapSkins,
  getLockedCheatUnlockMessage,
  getNormalizedEnabledCharacters,
  isCheatUnlocked,
  KONAMI_ACTION_SEQUENCE,
  OptionsReturnTarget,
  SavedRunData,
  ScreenRoute,
  SkinPresetMode,
  stepCursor,
  unlockAllCheats,
} from './menuState';
import { consumeTutorialMessages, resetAllViewedTutorials } from './tutorials';

export interface ActiveModalPrompt {
  kind:
    | 'use_arrow_keys'
    | 'tutorials_are_on'
    | 'cannot_change_map_skin'
    | 'load_save'
    | 'load_game_choice'
    | 'quit_game_confirm'
    | 'locked_cheat'
    | 'link_copied'
    | 'info_alert'
    | 'set_buttons_start'
    | 'set_buttons_listen'
    | 'set_buttons_error'
    | 'set_buttons_end'
    | 'tutorial';
  message: string;
  buttons?: string[];
  selectedButton: number;
  centerText?: boolean;
  openMs: number;
  remapIndex?: number;
  pendingKeys?: ActionMappings;
}

export interface QueuedGameplayMessage {
  message: string;
  isCheatUnlock?: boolean;
}

export interface As3MenuRuntime {
  cursor: number;
  scrollIndex: number;
  prevRoute?: ScreenRoute;
  menuLastIndex: Partial<Record<ScreenRoute, number>>;
  routeEnteredMs: number;
  titleElapsedMs: number;
  disclaimerElapsedMs: number;
  bootElapsedMs: number;
  preLevelElapsedMs: number;
  timeUpElapsedMs: number;
  gameOverElapsedMs: number;
  showContinueMenu: boolean;
  continueSel: 0 | 1;

  // Grid menus (char select, char skins, map skins)
  charSelIndex: number;
  charSelChoosingChar: CharacterId | null;
  charSelChooseTimerMs: number;
  pendingCelebrateOnCharSelect?: boolean;
  charSelBoxTarget: 'normal' | 'disable_chars' | 'disable_chars_for_skins';
  skinEditChar: CharacterId;
  skinIsDisableMode: boolean;
  skinReturnRoute: ScreenRoute;
  skinGridCursor: number;
  skinGridScrollRow: number;
  skinInitialValue: number;
  skinDescStartMs: number;

  // Sub-menu return anchors
  moreSettingsReturnRoute: ScreenRoute;
  classicWeaponsReturnRoute: ScreenRoute;
  levelSelectCampaign: CampaignId;
  levelSelectWorldIdx: number;
  levelSelectStageNum: number;

  // Cheat code listener
  enteringCheatCode: boolean;
  cheatCodeIndex: number;
  cheatCodeMusicWasPlaying: boolean;
  konamiCodeBuf: string[];
  konamiActionBuf: string[];

  // Rescue / credits timeline
  rescueElapsedMs: number;
  creditsScrollY: number;
  creditsFastForward: boolean;
  creditsEndHoldMs: number;

  // Active AS3 PlainMessageBox / PlainMessageMenuBox modal & hitboxes
  modal: ActiveModalPrompt | null;
  gameplayMessageQueue: QueuedGameplayMessage[];
  lastHitboxes: UiHitbox[];
  fastForwardKeyDown: boolean;
}

export interface As3MenuAppContext {
  campaignId: CampaignId;
  levelIds: string[];
  selectedLevelId: string;
  selectedChar: CharacterId;
  settings: GameSettingsState;
  keyMappings: ActionMappings;
  statProgress: StatProgressState;
  savedRun: SavedRunData | null;
  optionsReturnTo: OptionsReturnTarget;
  isPlaytestingEditor: boolean;
  isFullscreen: boolean;
  inActiveGameplayLevel: boolean;
  playerLives: number;
  playerScore: number;
  playerCoins: number;
  playerPowerTier: 0 | 1 | 2;
  currentLevelTime?: number;
  rescueCharId: CharacterId;
  rescueCharSkin: number;
  isFinalCastleRescue: boolean;
  fallenChars?: CharacterId[];

  onNavigate: (next: ScreenRoute, optsReturn?: OptionsReturnTarget) => void;
  onUpdateSettings: (updater: (prev: GameSettingsState) => GameSettingsState) => void;
  onUpdateKeys: (keys: ActionMappings) => void;
  onSelectCampaign: (camp: CampaignId) => void;
  onSelectLevel: (lvId: string) => void;
  onSelectCharacter: (cid: CharacterId) => void;
  onLaunchGame: (cid: CharacterId, skipPreLevel?: boolean) => void;
  onReviveSurvivalHero?: (cid: CharacterId) => void;
  onGoToLevelSelectTarget: (camp: CampaignId, lvId: string) => void;
  onResumeGame: () => void;
  onSaveRunFile: () => void;
  onRequestLoadRunFile: () => void;
  onLoadQuickSave: () => void;
  onContinueAfterGameOver: () => void;
  onTimeUpExpired: () => void;
  onQuitToTitle: () => void;
  onReturnToEditor: () => void;
  onToggleFullscreen: () => void;
  onCreditsFinished: () => void;
}

export function isSurvivalReviveMode(rt: As3MenuRuntime, ctx: As3MenuAppContext): boolean {
  return (
    rt.charSelBoxTarget === 'normal' &&
    ctx.settings.gameMode === 'survival' &&
    (ctx.fallenChars?.length ?? 0) > 0 &&
    ctx.playerLives >= 2
  );
}

const SCALE_INC = 7;

const SET_BUTTON_ORDER: Array<{ key: keyof ActionMappings; label: string }> = [
  { key: 'left', label: 'left' },
  { key: 'right', label: 'right' },
  { key: 'up', label: 'up' },
  { key: 'down', label: 'down' },
  { key: 'jump', label: 'jump' },
  { key: 'attack', label: 'attack' },
  { key: 'run', label: 'special' },
  { key: 'start', label: 'pause' },
  { key: 'select', label: 'select' },
];

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    Space: 'Space',
    Enter: 'Enter',
    Tab: 'Tab',
    Backspace: 'Backsp',
    Escape: 'Esc',
  };
  return map[code] || code;
}

function buildSetButtonsSummaryText(prefix: string, keys: ActionMappings, suffix: string): string {
  return (
    `${prefix}\n` +
    `Left: ${formatKeyCodeLabel(keys.left)}\n` +
    `Right: ${formatKeyCodeLabel(keys.right)}\n` +
    `Up: ${formatKeyCodeLabel(keys.up)}\n` +
    `Down: ${formatKeyCodeLabel(keys.down)}\n` +
    `Jump: ${formatKeyCodeLabel(keys.jump)}\n` +
    `Attack: ${formatKeyCodeLabel(keys.attack)}\n` +
    `Special: ${formatKeyCodeLabel(keys.run)}\n` +
    `Pause: ${formatKeyCodeLabel(keys.start)}\n` +
    `Select: ${formatKeyCodeLabel(keys.select)}\n\n` +
    suffix
  );
}

export function createInitialAs3MenuRuntime(nowMs = performance.now()): As3MenuRuntime {
  return {
    cursor: 0,
    scrollIndex: 0,
    menuLastIndex: {},
    routeEnteredMs: nowMs,
    titleElapsedMs: 0,
    disclaimerElapsedMs: 0,
    bootElapsedMs: 0,
    preLevelElapsedMs: 0,
    timeUpElapsedMs: 0,
    gameOverElapsedMs: 0,
    showContinueMenu: false,
    continueSel: 0,
    charSelIndex: 0,
    charSelChoosingChar: null,
    charSelChooseTimerMs: 0,
    charSelBoxTarget: 'normal',
    skinEditChar: 'mario',
    skinIsDisableMode: false,
    skinReturnRoute: 'options_skins',
    skinGridCursor: 0,
    skinGridScrollRow: 0,
    skinInitialValue: 0,
    skinDescStartMs: nowMs,
    moreSettingsReturnRoute: 'new_game',
    classicWeaponsReturnRoute: 'new_game',
    levelSelectCampaign: 'smb',
    levelSelectWorldIdx: 0,
    levelSelectStageNum: 1,
    enteringCheatCode: false,
    cheatCodeIndex: 0,
    cheatCodeMusicWasPlaying: false,
    konamiCodeBuf: [],
    konamiActionBuf: [],
    rescueElapsedMs: 0,
    creditsScrollY: 480,
    creditsFastForward: false,
    creditsEndHoldMs: 0,
    modal: null,
    gameplayMessageQueue: [],
    lastHitboxes: [],
    fastForwardKeyDown: false,
  };
}

function shiftNextGameplayMessageModal(rt: As3MenuRuntime, nowMs: number): void {
  if (rt.modal || rt.gameplayMessageQueue.length === 0) return;
  const next = rt.gameplayMessageQueue.shift()!;
  if (next.isCheatUnlock) {
    soundManager.playSound('1up');
  }
  rt.modal = {
    kind: 'tutorial',
    message: next.message,
    selectedButton: 0,
    openMs: nowMs,
  };
}

function closeActiveModal(rt: As3MenuRuntime, nowMs: number): void {
  rt.modal = null;
  shiftNextGameplayMessageModal(rt, nowMs);
}

export function enqueueGameplayMessages(
  rt: As3MenuRuntime,
  messages: Array<string | QueuedGameplayMessage>,
  nowMs = performance.now()
): void {
  for (const item of messages) {
    const normalized: QueuedGameplayMessage =
      typeof item === 'string' ? { message: item } : item;
    if (!normalized.message) continue;
    const dupModal = rt.modal?.message === normalized.message;
    const lastQueued = rt.gameplayMessageQueue[rt.gameplayMessageQueue.length - 1];
    const dupQueue = lastQueued?.message === normalized.message;
    if (!dupModal && !dupQueue) {
      rt.gameplayMessageQueue.push(normalized);
    }
  }
  if (!rt.modal) {
    shiftNextGameplayMessageModal(rt, nowMs);
  }
}

export function cancelCheatCodeEntry(rt: As3MenuRuntime, playBumpSound: boolean): void {
  if (!rt.enteringCheatCode) return;
  rt.enteringCheatCode = false;
  rt.cheatCodeIndex = 0;
  rt.konamiCodeBuf = [];
  rt.konamiActionBuf = [];
  soundManager.stopBgm();
  if (playBumpSound) {
    soundManager.playSound('bump');
  }
  if (rt.cheatCodeMusicWasPlaying) {
    rt.cheatCodeMusicWasPlaying = false;
    soundManager.resumeBgm();
  }
}

const PERSISTENT_CURSOR_ROUTES = new Set<ScreenRoute>([
  'start_menu',
  'pause_menu',
  'options',
  'options_general',
  'options_more',
  'options_classic_weapons',
  'options_sound',
  'options_skins',
  'disable_skins',
]);

export function onAs3RouteChanged(
  rt: As3MenuRuntime,
  nextRoute: ScreenRoute,
  ctx: As3MenuAppContext,
  nowMs: number
): void {
  if (rt.enteringCheatCode && nextRoute !== 'options_cheats') {
    cancelCheatCodeEntry(rt, false);
  }
  if (rt.prevRoute && PERSISTENT_CURSOR_ROUTES.has(rt.prevRoute)) {
    rt.menuLastIndex[rt.prevRoute] = rt.cursor;
  }
  if (nextRoute === 'title' || nextRoute === 'playing') {
    delete rt.menuLastIndex.pause_menu;
  }
  if (nextRoute === 'disclaimer' || nextRoute === 'credits') {
    delete rt.menuLastIndex.start_menu;
  }
  rt.cursor = PERSISTENT_CURSOR_ROUTES.has(nextRoute) ? (rt.menuLastIndex[nextRoute] ?? 0) : 0;
  rt.prevRoute = nextRoute;
  rt.scrollIndex = 0;
  rt.routeEnteredMs = nowMs;
  rt.enteringCheatCode = false;
  rt.cheatCodeIndex = 0;
  rt.cheatCodeMusicWasPlaying = false;
  rt.konamiCodeBuf = [];
  rt.konamiActionBuf = [];
  rt.modal = null;
  rt.lastHitboxes = [];

  if (nextRoute === 'boot_logo') {
    rt.bootElapsedMs = 0;
  } else if (nextRoute === 'disclaimer') {
    rt.disclaimerElapsedMs = 0;
  } else if (nextRoute === 'title') {
    rt.titleElapsedMs = 0;
  } else if (nextRoute === 'pre_level') {
    rt.preLevelElapsedMs = 0;
  } else if (nextRoute === 'time_up') {
    rt.timeUpElapsedMs = 0;
  } else if (nextRoute === 'game_over') {
    rt.gameOverElapsedMs = 0;
    rt.showContinueMenu = false;
    rt.continueSel = 0;
  } else if (nextRoute === 'dungeon_rescue') {
    rt.rescueElapsedMs = 0;
  } else if (nextRoute === 'credits') {
    rt.creditsScrollY = 480;
    rt.creditsEndHoldMs = 0;
    rt.creditsFastForward = false;
    rt.fastForwardKeyDown = false;
  } else if (nextRoute === 'char_select') {
    rt.charSelBoxTarget = 'normal';
    if (rt.pendingCelebrateOnCharSelect) {
      rt.pendingCelebrateOnCharSelect = false;
    } else {
      rt.charSelChoosingChar = null;
      rt.charSelChooseTimerMs = 0;
    }
    const enabledMap = getNormalizedEnabledCharacters(ctx.settings);
    const idx = CHAR_SELECT_GRID_ORDER.indexOf(ctx.selectedChar);
    if (idx >= 0 && enabledMap[ctx.selectedChar]) {
      rt.charSelIndex = idx;
    } else {
      const firstAvail = CHAR_SELECT_GRID_ORDER.findIndex(
        (c) => c === 'random' || (c !== 'map_skin' && enabledMap[c])
      );
      rt.charSelIndex = Math.max(0, firstAvail);
    }
    if (ctx.optionsReturnTo !== 'pause_menu' && ctx.settings.tutorials) {
      const tutId = ctx.settings.gameMode === 'survival' ? 'survival' : 'characterSelect';
      const msgs = consumeTutorialMessages(tutId, ctx.settings.tutorials, ctx.keyMappings);
      if (msgs.length > 0) {
        enqueueGameplayMessages(rt, msgs, nowMs);
      }
    }
  } else if (nextRoute === 'disable_chars') {
    rt.charSelBoxTarget = 'disable_chars';
    rt.charSelChoosingChar = null;
    const idx = CHAR_SELECT_GRID_ORDER.indexOf(ctx.selectedChar);
    rt.charSelIndex = idx >= 0 ? idx : 0;
  } else if (nextRoute === 'disable_chars_for_skins') {
    rt.charSelBoxTarget = 'disable_chars_for_skins';
    rt.charSelChoosingChar = null;
    const idx = CHAR_SELECT_GRID_ORDER.indexOf(ctx.selectedChar);
    rt.charSelIndex = idx >= 0 ? idx : 0;
  } else if (nextRoute === 'options_buttons') {
    rt.modal = {
      kind: 'set_buttons_start',
      message: buildSetButtonsSummaryText(
        'Current buttons:',
        ctx.keyMappings,
        'Would you like to change these buttons?'
      ),
      buttons: ['no', 'yes'],
      selectedButton: 1,
      openMs: nowMs,
    };
  } else if (nextRoute === 'level_select') {
    rt.levelSelectCampaign = ctx.campaignId;
    const [wPart, sPart] = ctx.selectedLevelId.split('-');
    const worlds = getCampaignWorlds(ctx.campaignId, ctx.levelIds);
    rt.levelSelectWorldIdx = Math.max(0, worlds.indexOf(wPart || '1'));
    rt.levelSelectStageNum = Math.max(1, Math.min(4, parseInt(sPart || '1', 10) || 1));
  } else if (nextRoute === 'options_char_skin') {
    rt.skinDescStartMs = nowMs;
  }

  if (
    nextRoute !== 'boot_logo' &&
    nextRoute !== 'disclaimer' &&
    nextRoute !== 'options_buttons' &&
    nextRoute !== 'pre_level' &&
    !rt.modal &&
    rt.gameplayMessageQueue.length > 0
  ) {
    shiftNextGameplayMessageModal(rt, nowMs);
  }
}

export function stepAs3MenuTimers(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  ctx: As3MenuAppContext,
  dtMs: number,
  assetsReady = true
): void {
  if (route === 'boot_logo') {
    if (!assetsReady) return;
    rt.bootElapsedMs += dtMs;
    if (rt.bootElapsedMs >= 2800) {
      ctx.onNavigate('disclaimer');
    }
  } else if (route === 'disclaimer') {
    rt.disclaimerElapsedMs += dtMs;
    if (rt.disclaimerElapsedMs >= 4290) {
      ctx.onNavigate('title');
    }
  } else if (route === 'title') {
    rt.titleElapsedMs += dtMs;
  } else if (route === 'pre_level') {
    rt.preLevelElapsedMs += dtMs;
    const dur = ctx.settings.gameMode === 'single_char' ? 2500 : 2000;
    if (rt.preLevelElapsedMs >= dur) {
      ctx.onNavigate('playing');
    }
  } else if (route === 'time_up') {
    rt.timeUpElapsedMs += dtMs;
    if (rt.timeUpElapsedMs >= 2500) {
      ctx.onTimeUpExpired();
    }
  } else if (route === 'game_over') {
    rt.gameOverElapsedMs += dtMs;
    const durMap: Record<CharacterId, number> = {
      bill: 6000,
      mario: 4500,
      sophia: 4500,
      ryu: 4000,
      simon: 4000,
      link: 3000,
      megaman: 3000,
      bass: 3000,
      samus: 3000,
      luigi: 3000,
    };
    const endDur = durMap[ctx.selectedChar] ?? 4500;
    if (!rt.showContinueMenu && rt.gameOverElapsedMs >= endDur) {
      rt.showContinueMenu = true;
      rt.continueSel = 0;
    }
  } else if (route === 'char_select' && rt.charSelChoosingChar) {
    rt.charSelChooseTimerMs -= dtMs;
    if (rt.charSelChooseTimerMs <= 0) {
      const chosen = rt.charSelChoosingChar;
      rt.charSelChoosingChar = null;
      ctx.onSelectCharacter(chosen);
      if (ctx.optionsReturnTo === 'pause_menu') {
        ctx.onResumeGame();
      } else {
        ctx.onLaunchGame(chosen);
      }
    }
  } else if (route === 'dungeon_rescue') {
    rt.rescueElapsedMs += dtMs;
    if (ctx.isFinalCastleRescue && rt.rescueElapsedMs >= 4000) {
      ctx.onNavigate('credits');
    } else if (!ctx.isFinalCastleRescue && rt.rescueElapsedMs >= 4200) {
      ctx.onNavigate('level_clear');
    }
  } else if (route === 'credits') {
    const speed = rt.creditsFastForward || rt.fastForwardKeyDown ? 400 : 40;
    rt.creditsScrollY -= (speed * dtMs) / 1000;
    // Approximate credits height ~162 * 22px ≈ 3560px
    if (rt.creditsScrollY < -3580) {
      rt.creditsEndHoldMs += dtMs;
      const holdDur = rt.creditsFastForward || rt.fastForwardKeyDown ? 1600 : 6500;
      if (rt.creditsEndHoldMs >= holdDur) {
        ctx.onCreditsFinished();
      }
    }
  }
}

function getBoxGrowScale(openMs: number, nowMs: number): number {
  const sec = Math.max(0, (nowMs - openMs) / 1000);
  return Math.min(1, Math.max(0.01, sec * SCALE_INC));
}

function getCampaignWorlds(camp: CampaignId, levelIds: string[]): string[] {
  if (camp === 'smb' || camp === 'special') {
    return ['1', '2', '3', '4', '5', '6', '7', '8'];
  }
  if (camp === 'lostLevels') {
    return ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D'];
  }
  const set = new Set<string>();
  for (const id of levelIds) {
    set.add(id.split('-')[0] || '1');
  }
  return set.size > 0 ? Array.from(set) : ['1'];
}

function formatDifficultyNice(diff: GameSettingsState['mapDifficulty']): string {
  if (diff === 'easy') return 'easy';
  if (diff === 'hard') return 'hard';
  return 'normal';
}

function formatGameModeNice(mode: GameModeOption): string {
  switch (mode) {
    case 'standard':
      return 'all characters';
    case 'single_char':
      return 'single character';
    case 'random_char':
      return 'single random';
    case 'survival':
      return 'survival';
  }
}

function formatConsoleNice(c: MusicConsoleOption): string {
  switch (c) {
    case 'nes':
      return 'nes';
    case 'snes':
      return 'super nintendo';
    case 'gb':
      return 'gameBoy';
    case 'map':
      return 'Map';
    case 'character':
      return 'Character';
    case 'random':
      return 'Random';
  }
}

function formatMusicSetNice(s: MusicSetOption): string {
  return s;
}

function formatCoinSoundNice(c: CoinSoundOption): string {
  return c.charAt(0).toUpperCase() + c.slice(1);
}

function cycleArrayItem<T>(arr: readonly T[], current: T, delta: number): T {
  const idx = arr.indexOf(current);
  const start = idx >= 0 ? idx : 0;
  return arr[stepCursor(start, delta, arr.length)];
}

function buildMenuItemsForRoute(
  route: ScreenRoute,
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext
): { items: MenuBoxItemSpec[]; preText?: string | null; centerChoices?: boolean } {
  const s = ctx.settings;
  const c = s.cheats;

  if (route === 'start_menu') {
    const items: MenuBoxItemSpec[] = [
      { id: 'new_game', label: 'new game' },
      { id: 'load_game', label: 'load game' },
      { id: 'options', label: 'options' },
    ];
    if (isCheatUnlocked('levelSelect', c, ctx.statProgress)) {
      items.push({ id: 'level_select', label: 'level select' });
    }
    items.push({ id: 'links', label: 'links' });
    return { items };
  }

  if (route === 'new_game') {
    const campMeta = CAMPAIGN_LIST.find((x) => x.id === ctx.campaignId) || CAMPAIGN_LIST[0];
    const campLabel =
      campMeta.id === 'smb'
        ? 'SMB'
        : campMeta.id === 'lostLevels'
          ? 'Lost Levels'
          : campMeta.id === 'special'
            ? 'Special'
            : 'Custom';
    return {
      items: [
        { id: 'map_pack', label: 'Map Set', value: campLabel, adjustable: true },
        {
          id: 'map_difficulty',
          label: 'Map Difficulty',
          value: formatDifficultyNice(s.mapDifficulty),
          adjustable: true,
        },
        { id: 'game_mode', label: 'Game Mode', value: formatGameModeNice(s.gameMode), adjustable: true },
        {
          id: 'powerup_mode',
          label: 'Powerup Mode',
          value: s.powerupMode === 'classic' ? 'Classic' : 'Modern',
          adjustable: true,
        },
        {
          id: 'customize_weapons',
          label: 'customize weapons',
          disabled: s.powerupMode !== 'classic',
        },
        { id: 'more_settings', label: 'More Settings' },
        { id: 'fullscreen', label: 'full screen mode' },
        { id: 'start_game', label: 'Start Game' },
      ],
    };
  }

  if (route === 'options_more') {
    const isClassic = s.powerupMode === 'classic';
    const atkMap: Record<AttackStrengthOption, string> = {
      very_weak: 'very weak',
      weak: 'weak',
      normal: 'normal',
      strong: 'strong',
      very_strong: 'very strong',
    };
    const dmgMap: Record<DamageResponseOption, string> = {
      lose_everything: 'lose everything',
      lose_some: 'lose some',
      keep: 'keep',
    };
    const classicDmgMap: Record<ClassicDamageResponseOption, string> = {
      instant_death: 'instant death',
      lose_everything: 'lose everything',
      lose_current: 'lose current',
    };
    const dropMap: Record<ItemDropRateOption, string> = {
      very_low: 'very low',
      low: 'low',
      normal: 'normal',
      high: 'high',
      very_high: 'very high',
    };
    const pirMap: Record<PiranhaSpawnOption, string> = {
      some: 'some',
      all: 'all',
      green_some: 'green some',
      green_all: 'green all',
      red_some: 'red some',
      red_all: 'red all',
    };
    const goombaMap: Record<GoombaReplacementOption, string> = {
      goomba: 'Goomba',
      koopa_green: 'Koopa Green',
      koopa_red: 'Koopa Red',
      beetle: 'Buzzy Beetle',
      spiny: 'Spiny',
      spiketop: 'Spike Top',
      hammer_bro: 'Hammer Bro',
      hammer_bro_chase: 'Chase H. Bro',
    };

    const items: MenuBoxItemSpec[] = [
      { id: 'lives', label: 'Lives', value: String(s.initialLivesCount), adjustable: true },
    ];
    if (!isClassic) {
      items.push({
        id: 'start_with_mushroom',
        label: 'Start with Mushroom',
        value: s.startWithMushroom ? 'on' : 'off',
        adjustable: true,
      });
    }
    items.push(
      {
        id: 'attack_strength',
        label: 'Attack Strength',
        value: atkMap[s.attackStrength],
        adjustable: true,
      },
      {
        id: 'when_hit',
        label: 'When Hit',
        value: isClassic ? classicDmgMap[s.classicDamageResponse] : dmgMap[s.damageResponse],
        adjustable: true,
      },
      { id: 'item_drop_rate', label: 'Item Drop Rate', value: dropMap[s.itemDropRate], adjustable: true },
      { id: 'piranhas', label: 'Piranhas', value: pirMap[s.piranhaSpawnType], adjustable: true },
      {
        id: 'replace_goombas',
        label: 'Replace Goombas',
        value: goombaMap[s.goombaReplacementType],
        adjustable: true,
      },
      { id: 'enemy_speed', label: 'Enemy Speed', value: s.enemySpeed, adjustable: true },
      { id: 'back', label: 'back' }
    );
    return { items };
  }

  if (route === 'options_classic_weapons') {
    const cw = s.classicWeapons;
    const fmt = (w: SubWeaponId) => SUBWEAPON_LABELS[w] || w;
    return {
      items: [
        { id: 'cw_bass', label: 'Bass', value: fmt(cw.bass), adjustable: true },
        { id: 'cw_billFirst', label: 'Bill First', value: fmt(cw.billFirst), adjustable: true },
        { id: 'cw_billSecond', label: 'Bill Second', value: fmt(cw.billSecond), adjustable: true },
        { id: 'cw_link', label: 'Link', value: fmt(cw.link), adjustable: true },
        { id: 'cw_megaman', label: 'Mega Man', value: fmt(cw.megaman), adjustable: true },
        { id: 'cw_ryuStart', label: 'Ryu Start', value: fmt(cw.ryuStart), adjustable: true },
        { id: 'cw_ryuExtra', label: 'Ryu Extra', value: fmt(cw.ryuExtra), adjustable: true },
        { id: 'cw_samus', label: 'Samus', value: fmt(cw.samus), adjustable: true },
        { id: 'cw_simonStart', label: 'Simon Start', value: fmt(cw.simonStart), adjustable: true },
        { id: 'cw_simonExtra', label: 'Simon Extra', value: fmt(cw.simonExtra), adjustable: true },
        { id: 'cw_sophia', label: 'Sophia', value: fmt(cw.sophia), adjustable: true },
        { id: 'back', label: 'back' },
      ],
    };
  }

  if (route === 'options') {
    return {
      items: [
        { id: 'buttons', label: 'Buttons' },
        { id: 'general', label: 'General' },
        { id: 'sound', label: 'Sound' },
        { id: 'skins', label: 'Skins' },
        { id: 'cheats', label: 'Cheats' },
        { id: 'back', label: 'back' },
      ],
    };
  }

  if (route === 'options_general') {
    return {
      items: [
        { id: 'fullscreen', label: 'full screen mode' },
        { id: 'disable_characters', label: 'disable characters' },
        {
          id: 'classic_special',
          label: 'Classic Special',
          value: s.classicSpecialInput ? 'on' : 'off',
          adjustable: true,
        },
        { id: 'tutorials', label: 'tutorials', value: s.tutorials ? 'on' : 'off', adjustable: true },
        { id: 'cheat_notify', label: 'cheat notify', value: s.cheatNotify ? 'on' : 'off', adjustable: true },
        {
          id: 'lock_frame_rate',
          label: 'Lock Frame Rate',
          value: s.lockFrameRate ? 'on' : 'off',
          adjustable: true,
        },
        {
          id: 'gb_filter',
          label: 'Game Boy Filter',
          value: s.gameBoyFilter ? 'on' : 'off',
          adjustable: true,
        },
        { id: 'back', label: 'back' },
      ],
    };
  }

  if (route === 'options_sound') {
    return {
      items: [
        { id: 'sfx', label: 'sfx', value: s.sfxEnabled ? 'on' : 'off', adjustable: true },
        { id: 'music', label: 'music', value: s.bgmEnabled ? 'on' : 'off', adjustable: true },
        {
          id: 'music_console',
          label: 'music console',
          value: formatConsoleNice(s.musicConsole),
          adjustable: true,
        },
        { id: 'music_set', label: 'music set', value: formatMusicSetNice(s.musicSet), adjustable: true },
        {
          id: 'coin_sound',
          label: 'Coin Sound',
          value: formatCoinSoundNice(s.coinSoundType),
          adjustable: true,
        },
        { id: 'back', label: 'back' },
      ],
    };
  }

  if (route === 'options_skins') {
    const items: MenuBoxItemSpec[] = [];
    if (ctx.inActiveGameplayLevel && getEnabledCharSkins(s, ctx.selectedChar).length > 1) {
      items.push({ id: 'change_char_skin', label: 'Change Character Skin' });
    }
    if (getEnabledMapSkins(s).length > 1) {
      items.push({ id: 'change_map_skin', label: 'change map skin' });
    }
    items.push(
      { id: 'disable_skins', label: 'hide/show skins' },
      {
        id: 'random_map_skin',
        label: 'Random Map Skin',
        value: s.randomMapSkin ? 'on' : 'off',
        adjustable: true,
      },
      {
        id: 'enemy_skin',
        label: 'enemy skin',
        value: s.enemySkin < 0 ? 'Current' : getMapSkinShortName(s.enemySkin),
        adjustable: true,
      },
      {
        id: 'interface_skin',
        label: 'interface skin',
        value: s.interfaceSkin < 0 ? 'Current' : getMapSkinShortName(s.interfaceSkin),
        adjustable: true,
      },
      { id: 'back', label: 'back' }
    );
    return { items };
  }

  if (route === 'disable_skins') {
    return {
      items: [
        { id: 'ds_char_skins', label: 'character skins' },
        { id: 'ds_map_skins', label: 'map skins' },
        { id: 'ds_enable_all', label: 'enable all skins' },
        { id: 'ds_8bit', label: '8-bit only' },
        { id: 'ds_16bit', label: '16-bit only' },
        { id: 'ds_gb', label: 'gameboy only' },
        { id: 'ds_classic', label: 'classic' },
        { id: 'ds_classic16', label: 'classic 16-bit' },
        { id: 'ds_x1', label: 'sharp x1 only' },
        { id: 'ds_atari', label: 'atari only' },
        { id: 'back', label: 'back' },
      ],
    };
  }

  if (route === 'options_cheats') {
    const cheatRows: Array<{ id: CheatItemKey; label: string; isActionOnly?: boolean }> = [
      { id: 'levelSelect', label: 'level select', isActionOnly: true },
      { id: 'allGroundIsBricks', label: 'All ground is bricks' },
      { id: 'allHammerBros', label: 'all hammer bros' },
      { id: 'allWeaponsPierce', label: 'all weapons pierce' },
      { id: 'alwaysBreakBricks', label: 'always break bricks' },
      { id: 'bouncyPits', label: 'bouncy pits' },
      { id: 'classicSamus', label: 'classic samus' },
      { id: 'classicScreenScroll', label: 'classic screen scroll' },
      { id: 'classicSimon', label: 'classic simon' },
      { id: 'everyoneCanStomp', label: 'Everyone can stomp' },
      { id: 'evilHammerBros', label: 'evil hammer bros' },
      { id: 'extraCheckpoints', label: 'extra checkpoints' },
      { id: 'infiniteAmmo', label: 'infinite ammo' },
      { id: 'infiniteLives', label: 'infinite lives' },
      { id: 'infiniteTime', label: 'infinite time' },
      { id: 'invincible', label: 'invincible' },
      { id: 'waterMode', label: 'water mode' },
    ];
    const items: MenuBoxItemSpec[] = [];
    for (const row of cheatRows) {
      const unlocked = isCheatUnlocked(row.id, c, ctx.statProgress);
      if (row.id === 'levelSelect' && unlocked) {
        // AS3 CheatMenu.as shifts levelSelect off CheatMenu once unlocked (it lives on Start/Pause menus)
        continue;
      }
      if (!unlocked) {
        items.push({ id: `cheat:${row.id}`, label: row.label, overrideText: '? ? ? ? ? ?' });
      } else {
        const val = row.isActionOnly ? null : c[row.id as keyof CheatSettings] ? 'on' : 'off';
        items.push({ id: `cheat:${row.id}`, label: row.label, value: val, adjustable: true });
      }
    }
    if (!c.unlockedAll) {
      items.push({
        id: 'enter_code',
        label: rt.enteringCheatCode ? 'Enter Code...' : 'Enter Code',
      });
    }
    items.push({ id: 'back', label: 'back' });
    return { items };
  }

  if (route === 'level_select') {
    const campMeta = CAMPAIGN_LIST.find((x) => x.id === rt.levelSelectCampaign) || CAMPAIGN_LIST[0];
    const campLabel =
      campMeta.id === 'smb'
        ? 'SMB'
        : campMeta.id === 'lostLevels'
          ? 'Lost Levels'
          : campMeta.id === 'special'
            ? 'Special'
            : 'Custom';
    const worlds = getCampaignWorlds(rt.levelSelectCampaign, ctx.levelIds);
    const curW = worlds[Math.min(rt.levelSelectWorldIdx, worlds.length - 1)] || '1';
    const targetId = `${curW}-${rt.levelSelectStageNum}`;
    return {
      items: [
        { id: 'ls_pack', label: 'Map Set', value: campLabel, adjustable: true },
        {
          id: 'ls_diff',
          label: 'Map Difficulty',
          value: formatDifficultyNice(s.mapDifficulty),
          adjustable: true,
        },
        { id: 'ls_world', label: 'world number', value: curW, adjustable: true },
        { id: 'ls_level', label: 'level number', value: String(rt.levelSelectStageNum), adjustable: true },
        { id: 'ls_go', label: `go to world:  ${targetId}` },
        { id: 'back', label: 'back to main menu' },
      ],
    };
  }

  if (route === 'links') {
    return {
      preText: 'Each item will open in \n a new browser window.',
      items: [
        ...AS3_LINKS.map((l, i) => ({ id: `link:${i}`, label: l.label })),
        { id: 'back', label: 'back to main menu' },
      ],
    };
  }

  if (route === 'pause_menu') {
    const items: MenuBoxItemSpec[] = [
      { id: 'resume', label: 'resume game' },
      { id: 'load_save', label: 'load / save' },
      { id: 'options', label: 'options' },
      { id: 'links', label: 'links' },
    ];
    if (isCheatUnlocked('levelSelect', c, ctx.statProgress) || ctx.campaignId === 'custom') {
      items.push({ id: 'level_select', label: 'level select' });
    }
    if (ctx.isPlaytestingEditor) {
      items.push({ id: 'back_to_editor', label: 'back to editor' });
    }
    items.push({ id: 'quit_game', label: 'quit game' });
    return { items };
  }

  return { items: [] };
}

function getCharSelectCells(rt: As3MenuRuntime, ctx: As3MenuAppContext): CharSelectCellSpec[] {
  const s = ctx.settings;
  const enabledMap = getNormalizedEnabledCharacters(s);
  const showMapSkinTile =
    rt.charSelBoxTarget === 'normal' && getEnabledMapSkins(s).length > 1;
  const showRandomTile = rt.charSelBoxTarget === 'normal';

  const reviveMode = isSurvivalReviveMode(rt, ctx);
  const heroCells: CharSelectCellSpec[] = [];
  for (const cell of CHAR_SELECT_GRID_ORDER) {
    if (cell === 'map_skin' || cell === 'random') continue;
    if (rt.charSelBoxTarget === 'normal' && !enabledMap[cell]) continue;
    const enabledSkins = getEnabledCharSkins(s, cell);
    const chosenSkin = s.perCharSkin[cell] ?? 0;
    const displaySkin = enabledSkins.includes(chosenSkin) ? chosenSkin : enabledSkins[0] ?? 0;
    const fallen =
      (rt.charSelBoxTarget === 'disable_chars' && !enabledMap[cell]) ||
      (rt.charSelBoxTarget === 'normal' &&
        s.gameMode === 'survival' &&
        Boolean(ctx.fallenChars?.includes(cell)));
    heroCells.push({
      id: cell,
      kind: 'hero',
      charId: cell,
      skinNum: displaySkin,
      pState: fallen ? 0 : 1,
      fallen,
      selectable: rt.charSelBoxTarget !== 'normal' || (reviveMode ? fallen : !fallen),
    });
  }

  // Exact CharacterSelectBox.alignPortraits split
  const extraTiles = (showRandomTile ? 1 : 0) + (showMapSkinTile ? 1 : 0);
  const totalSlots = heroCells.length + extraTiles;
  const topRowTarget = Math.ceil(totalSlots / 2);

  if (rt.charSelBoxTarget !== 'normal') {
    return heroCells;
  }

  const ordered: CharSelectCellSpec[] = [];
  const heroesWithRandom = [
    ...heroCells,
    ...(showRandomTile
      ? [{ id: 'random', kind: 'random' as const, skinNum: 0, pState: 1, selectable: true }]
      : []),
  ];

  let placedTop = 0;
  for (const item of heroesWithRandom) {
    if (showMapSkinTile && placedTop === topRowTarget - 1) {
      ordered.push({
        id: 'map_skin',
        kind: 'map_skin',
        skinNum: s.mapSkin,
        pState: 1,
        selectable: true,
      });
      placedTop++;
    }
    ordered.push(item);
    placedTop++;
  }
  if (showMapSkinTile && !ordered.some((c) => c.id === 'map_skin')) {
    ordered.push({
      id: 'map_skin',
      kind: 'map_skin',
      skinNum: s.mapSkin,
      pState: 1,
      selectable: true,
    });
  }
  return ordered;
}

function getCharSkinGridItems(rt: As3MenuRuntime, ctx: As3MenuAppContext): GridItemSpec[] {
  const meta = CHAR_META[rt.skinEditChar];
  const disabledSet = new Set(ctx.settings.disabledCharSkins?.[rt.skinEditChar] ?? []);
  return meta.defaultSkins
    .filter((sk) => rt.skinIsDisableMode || !disabledSet.has(sk.skinNum))
    .map((sk) => {
      const hasConsoleSuffix = /\([^)]+\)\s*$/.test(sk.sourceGame);
      return {
        id: `char_skin:${sk.skinNum}`,
        skinNum: sk.skinNum,
        topLabel: sk.name,
        bottomLabel: hasConsoleSuffix ? sk.sourceGame : `${sk.sourceGame} (${sk.consoleTag})`,
        disabled: rt.skinIsDisableMode && disabledSet.has(sk.skinNum),
        kind: 'character_skin' as const,
        charId: rt.skinEditChar,
        charSkin: sk.skinNum,
      };
    });
}

function getMapSkinGridItems(rt: As3MenuRuntime, ctx: As3MenuAppContext): GridItemSpec[] {
  const disabledSet = new Set(ctx.settings.disabledMapSkins ?? [7]);
  return MAIN_MAP_SKIN_ORDER.map((skinNum) => MAP_SKIN_SETS[skinNum])
    .filter(Boolean)
    .filter((sk) => rt.skinIsDisableMode || !disabledSet.has(sk.skinNum))
    .map((sk) => ({
      id: `map_skin:${sk.skinNum}`,
      skinNum: sk.skinNum,
      topLabel: sk.name,
      bottomLabel: undefined,
      disabled: rt.skinIsDisableMode && disabledSet.has(sk.skinNum),
      kind: 'map_skin' as const,
    }));
}

function moveMenuCursorSkippingDisabled(
  items: MenuBoxItemSpec[],
  current: number,
  delta: number
): number {
  if (items.length === 0) return 0;
  let next = stepCursor(current, delta, items.length);
  for (let tries = 0; tries < items.length; tries++) {
    if (!items[next].disabled) return next;
    next = stepCursor(next, delta >= 0 ? 1 : -1, items.length);
  }
  return current;
}

function openCharSkinMenu(
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext,
  charId: CharacterId,
  isDisableMode: boolean,
  returnRoute: ScreenRoute,
  nowMs: number
): void {
  rt.skinEditChar = charId;
  rt.skinIsDisableMode = isDisableMode;
  rt.skinReturnRoute = returnRoute;
  const currentSkin = ctx.settings.perCharSkin[charId] ?? 0;
  rt.skinInitialValue = currentSkin;
  rt.skinDescStartMs = nowMs;
  const items = getCharSkinGridItems(rt, ctx);
  const idx = items.findIndex((i) => i.skinNum === currentSkin);
  rt.skinGridCursor = idx >= 0 ? idx : 0;
  rt.skinGridScrollRow = 0;
  ctx.onNavigate('options_char_skin');
}

function openMapSkinMenu(
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext,
  isDisableMode: boolean,
  returnRoute: ScreenRoute,
  nowMs: number
): void {
  if (!isDisableMode && ctx.settings.randomMapSkin) {
    rt.modal = {
      kind: 'cannot_change_map_skin',
      message: 'You cannot change the map skin while random map skin is enabled.',
      selectedButton: 0,
      openMs: nowMs,
    };
    return;
  }
  rt.skinIsDisableMode = isDisableMode;
  rt.skinReturnRoute = returnRoute;
  rt.skinInitialValue = ctx.settings.mapSkin;
  const items = getMapSkinGridItems(rt, ctx);
  const idx = items.findIndex((i) => i.skinNum === ctx.settings.mapSkin);
  rt.skinGridCursor = idx >= 0 ? idx : 0;
  rt.skinGridScrollRow = 0;
  ctx.onNavigate('options_map_skin');
}

function activateStartNewGame(
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext,
  skipTutorialCheck: boolean,
  nowMs: number
): void {
  if (ctx.settings.powerupMode === 'classic' && ctx.settings.startWithMushroom) {
    ctx.onUpdateSettings((p) => ({ ...p, startWithMushroom: false }));
  }
  if (!skipTutorialCheck && ctx.settings.tutorials) {
    rt.modal = {
      kind: 'tutorials_are_on',
      message: 'Tutorials are on. Is this okay?',
      buttons: ['no', 'yes'],
      selectedButton: 1,
      openMs: nowMs,
    };
    return;
  }
  resetAllViewedTutorials();
  if (ctx.settings.gameMode === 'random_char') {
    const enabled = CHAR_ORDER.filter((c) => getNormalizedEnabledCharacters(ctx.settings)[c]);
    const randChar = enabled[Math.floor(Math.random() * enabled.length)] || 'mario';
    ctx.onSelectCharacter(randChar);
    ctx.onLaunchGame(randChar);
  } else {
    ctx.onNavigate('char_select', 'start_menu');
  }
}

function executeMenuItemAction(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  itemId: string,
  dir: 1 | -1 | 0,
  ctx: As3MenuAppContext,
  nowMs: number
): void {
  const s = ctx.settings;
  const delta = dir === -1 ? -1 : 1;

  if (itemId === 'back') {
    handleMenuBack(rt, route, ctx);
    return;
  }

  if (route === 'start_menu') {
    if (itemId === 'new_game') {
      soundManager.playSound('coin');
      ctx.onNavigate('new_game');
    } else if (itemId === 'load_game') {
      soundManager.playSound('coin');
      if (ctx.savedRun) {
        rt.modal = {
          kind: 'load_game_choice',
          message: `Quick save found (World ${ctx.savedRun.levelId}). What would you like to load?`,
          buttons: ['quick save', 'save file'],
          selectedButton: 0,
          openMs: nowMs,
        };
      } else {
        ctx.onRequestLoadRunFile();
      }
    } else if (itemId === 'options') {
      soundManager.playSound('coin');
      ctx.onNavigate('options', 'start_menu');
    } else if (itemId === 'level_select') {
      soundManager.playSound('coin');
      ctx.onNavigate('level_select', 'start_menu');
    } else if (itemId === 'links') {
      soundManager.playSound('coin');
      ctx.onNavigate('links');
    }
    return;
  }

  if (route === 'new_game') {
    if (itemId === 'map_pack') {
      soundManager.playSound('cursor');
      const idx = CAMPAIGN_LIST.findIndex((c) => c.id === ctx.campaignId);
      const nextCamp = CAMPAIGN_LIST[stepCursor(idx, delta, CAMPAIGN_LIST.length)];
      ctx.onSelectCampaign(nextCamp.id);
    } else if (itemId === 'map_difficulty') {
      soundManager.playSound('cursor');
      const diffs = ['easy', 'normal', 'hard'] as const;
      ctx.onUpdateSettings((p) => ({
        ...p,
        mapDifficulty: cycleArrayItem(diffs, p.mapDifficulty, delta),
        difficulty: cycleArrayItem(diffs, p.mapDifficulty, delta),
      }));
    } else if (itemId === 'game_mode') {
      soundManager.playSound('cursor');
      const modes: GameModeOption[] = ['standard', 'single_char', 'random_char', 'survival'];
      ctx.onUpdateSettings((p) => ({ ...p, gameMode: cycleArrayItem(modes, p.gameMode, delta) }));
    } else if (itemId === 'powerup_mode') {
      soundManager.playSound('cursor');
      const next: PowerupModeOption = s.powerupMode === 'classic' ? 'modern' : 'classic';
      ctx.onUpdateSettings((p) => ({ ...p, powerupMode: next, classicUpgrades: next === 'classic' }));
    } else if (itemId === 'customize_weapons') {
      if (s.powerupMode === 'classic') {
        soundManager.playSound('coin');
        rt.classicWeaponsReturnRoute = 'new_game';
        ctx.onNavigate('options_classic_weapons');
      }
    } else if (itemId === 'more_settings') {
      soundManager.playSound('coin');
      rt.moreSettingsReturnRoute = 'new_game';
      ctx.onNavigate('options_more');
    } else if (itemId === 'fullscreen') {
      soundManager.playSound('coin');
      ctx.onToggleFullscreen();
    } else if (itemId === 'start_game') {
      soundManager.playSound('coin');
      activateStartNewGame(rt, ctx, false, nowMs);
    }
    return;
  }

  if (route === 'options_more') {
    soundManager.playSound('cursor');
    if (itemId === 'lives') {
      const vals: Array<1 | 3 | 5 | 10 | 99> = [1, 3, 5, 10, 99];
      ctx.onUpdateSettings((p) => ({ ...p, initialLivesCount: cycleArrayItem(vals, p.initialLivesCount, delta) }));
    } else if (itemId === 'start_with_mushroom') {
      ctx.onUpdateSettings((p) => ({ ...p, startWithMushroom: !p.startWithMushroom }));
    } else if (itemId === 'attack_strength') {
      const vals: AttackStrengthOption[] = ['very_weak', 'weak', 'normal', 'strong', 'very_strong'];
      ctx.onUpdateSettings((p) => ({ ...p, attackStrength: cycleArrayItem(vals, p.attackStrength, delta) }));
    } else if (itemId === 'when_hit') {
      if (s.powerupMode === 'classic') {
        const vals: ClassicDamageResponseOption[] = ['instant_death', 'lose_everything', 'lose_current'];
        ctx.onUpdateSettings((p) => ({
          ...p,
          classicDamageResponse: cycleArrayItem(vals, p.classicDamageResponse, delta),
        }));
      } else {
        const vals: DamageResponseOption[] = ['lose_everything', 'lose_some', 'keep'];
        ctx.onUpdateSettings((p) => ({
          ...p,
          damageResponse: cycleArrayItem(vals, p.damageResponse, delta),
        }));
      }
    } else if (itemId === 'item_drop_rate') {
      const vals: ItemDropRateOption[] = ['very_low', 'low', 'normal', 'high', 'very_high'];
      ctx.onUpdateSettings((p) => ({ ...p, itemDropRate: cycleArrayItem(vals, p.itemDropRate, delta) }));
    } else if (itemId === 'piranhas') {
      const vals: PiranhaSpawnOption[] = ['some', 'all', 'green_some', 'green_all', 'red_some', 'red_all'];
      ctx.onUpdateSettings((p) => ({ ...p, piranhaSpawnType: cycleArrayItem(vals, p.piranhaSpawnType, delta) }));
    } else if (itemId === 'replace_goombas') {
      const vals: GoombaReplacementOption[] = [
        'goomba',
        'koopa_green',
        'koopa_red',
        'beetle',
        'spiny',
        'spiketop',
        'hammer_bro',
        'hammer_bro_chase',
      ];
      ctx.onUpdateSettings((p) => ({
        ...p,
        goombaReplacementType: cycleArrayItem(vals, p.goombaReplacementType, delta),
      }));
    } else if (itemId === 'enemy_speed') {
      const vals: EnemySpeedOption[] = ['normal', 'fast'];
      ctx.onUpdateSettings((p) => ({ ...p, enemySpeed: cycleArrayItem(vals, p.enemySpeed, delta) }));
    }
    return;
  }

  if (route === 'options_classic_weapons' && itemId.startsWith('cw_')) {
    soundManager.playSound('cursor');
    const key = itemId.slice(3) as keyof typeof CLASSIC_WEAPON_CHOICES;
    const opts = CLASSIC_WEAPON_CHOICES[key].options;
    ctx.onUpdateSettings((p) => {
      const cur = p.classicWeapons;
      let nextVal = cycleArrayItem(opts, cur[key], delta);
      if (key === 'billFirst') {
        while (nextVal === cur.billSecond || nextVal === 'spread_gun') {
          nextVal = cycleArrayItem(opts, nextVal, delta);
        }
      } else if (key === 'billSecond') {
        while (nextVal === cur.billFirst) {
          nextVal = cycleArrayItem(opts, nextVal, delta);
        }
      } else if (key === 'ryuStart' && nextVal === cur.ryuExtra) {
        nextVal = cycleArrayItem(opts, nextVal, delta);
      } else if (key === 'ryuExtra' && nextVal === cur.ryuStart) {
        nextVal = cycleArrayItem(opts, nextVal, delta);
      } else if (key === 'simonStart' && nextVal === cur.simonExtra) {
        nextVal = cycleArrayItem(opts, nextVal, delta);
      } else if (key === 'simonExtra' && nextVal === cur.simonStart) {
        nextVal = cycleArrayItem(opts, nextVal, delta);
      }
      return {
        ...p,
        classicWeapons: { ...cur, [key]: nextVal },
      };
    });
    return;
  }

  if (route === 'options') {
    soundManager.playSound('coin');
    if (itemId === 'buttons') ctx.onNavigate('options_buttons');
    else if (itemId === 'general') ctx.onNavigate('options_general');
    else if (itemId === 'sound') ctx.onNavigate('options_sound');
    else if (itemId === 'skins') ctx.onNavigate('options_skins');
    else if (itemId === 'cheats') ctx.onNavigate('options_cheats');
    return;
  }

  if (route === 'options_general') {
    soundManager.playSound('cursor');
    if (itemId === 'fullscreen') ctx.onToggleFullscreen();
    else if (itemId === 'disable_characters') ctx.onNavigate('disable_chars');
    else if (itemId === 'classic_special') ctx.onUpdateSettings((p) => ({ ...p, classicSpecialInput: !p.classicSpecialInput }));
    else if (itemId === 'tutorials') ctx.onUpdateSettings((p) => ({ ...p, tutorials: !p.tutorials }));
    else if (itemId === 'cheat_notify') ctx.onUpdateSettings((p) => ({ ...p, cheatNotify: !p.cheatNotify }));
    else if (itemId === 'lock_frame_rate') ctx.onUpdateSettings((p) => ({ ...p, lockFrameRate: !p.lockFrameRate }));
    else if (itemId === 'gb_filter') ctx.onUpdateSettings((p) => ({ ...p, gameBoyFilter: !p.gameBoyFilter }));
    return;
  }

  if (route === 'options_sound') {
    soundManager.playSound('cursor');
    if (itemId === 'sfx') ctx.onUpdateSettings((p) => ({ ...p, sfxEnabled: !p.sfxEnabled }));
    else if (itemId === 'music') ctx.onUpdateSettings((p) => ({ ...p, bgmEnabled: !p.bgmEnabled }));
    else if (itemId === 'music_console') {
      const vals: MusicConsoleOption[] = ['nes', 'snes', 'gb', 'character', 'map', 'random'];
      ctx.onUpdateSettings((p) => ({ ...p, musicConsole: cycleArrayItem(vals, p.musicConsole, delta) }));
    } else if (itemId === 'music_set') {
      const vals: MusicSetOption[] = ['character', 'map', 'random'];
      ctx.onUpdateSettings((p) => ({ ...p, musicSet: cycleArrayItem(vals, p.musicSet, delta) }));
    } else if (itemId === 'coin_sound') {
      const vals: CoinSoundOption[] = ['normal', 'quiet', 'off'];
      ctx.onUpdateSettings((p) => ({ ...p, coinSoundType: cycleArrayItem(vals, p.coinSoundType, delta) }));
    }
    return;
  }

  if (route === 'options_skins') {
    if (itemId === 'change_char_skin') {
      soundManager.playSound('coin');
      openCharSkinMenu(rt, ctx, ctx.selectedChar, false, 'options_skins', nowMs);
    } else if (itemId === 'change_map_skin') {
      soundManager.playSound('coin');
      openMapSkinMenu(rt, ctx, false, 'options_skins', nowMs);
    } else if (itemId === 'disable_skins') {
      soundManager.playSound('coin');
      ctx.onNavigate('disable_skins');
    } else if (itemId === 'random_map_skin') {
      soundManager.playSound('cursor');
      ctx.onUpdateSettings((p) => ({ ...p, randomMapSkin: !p.randomMapSkin }));
    } else if (itemId === 'enemy_skin') {
      soundManager.playSound('cursor');
      const vals = [-1, ...ENEMY_SKIN_NUMS];
      ctx.onUpdateSettings((p) => ({ ...p, enemySkin: cycleArrayItem(vals, p.enemySkin, delta) }));
    } else if (itemId === 'interface_skin') {
      soundManager.playSound('cursor');
      const vals = [-1, ...MAIN_MAP_SKIN_ORDER];
      ctx.onUpdateSettings((p) => ({ ...p, interfaceSkin: cycleArrayItem(vals, p.interfaceSkin, delta) }));
    }
    return;
  }

  if (route === 'disable_skins') {
    if (itemId === 'ds_char_skins') {
      soundManager.playSound('coin');
      ctx.onNavigate('disable_chars_for_skins');
    } else if (itemId === 'ds_map_skins') {
      soundManager.playSound('coin');
      openMapSkinMenu(rt, ctx, true, 'disable_skins', nowMs);
    } else {
      soundManager.playSound('coin');
      const map: Record<string, SkinPresetMode> = {
        ds_enable_all: 'enable_all',
        ds_8bit: '8_bit',
        ds_16bit: '16_bit',
        ds_gb: 'gameboy',
        ds_classic: 'classic',
        ds_classic16: 'classic_16_bit',
        ds_x1: 'sharp_x1',
        ds_atari: 'atari',
      };
      const preset = map[itemId];
      if (preset) {
        ctx.onUpdateSettings((p) => applySkinPresetFilter(p, preset));
      }
    }
    return;
  }

  if (route === 'options_cheats') {
    if (itemId === 'enter_code') {
      if (!rt.enteringCheatCode) {
        soundManager.playSound('coin');
        rt.enteringCheatCode = true;
        rt.cheatCodeIndex = 0;
        rt.konamiCodeBuf = [];
        rt.konamiActionBuf = [];
        rt.cheatCodeMusicWasPlaying = soundManager.isBgmPlaying();
        if (rt.cheatCodeMusicWasPlaying) {
          soundManager.pauseBgm();
        }
        soundManager.setBgm('CONTRA_TITLE', false);
      }
      return;
    }
    if (itemId.startsWith('cheat:')) {
      const key = itemId.slice(6) as CheatItemKey;
      const unlocked = isCheatUnlocked(key, s.cheats, ctx.statProgress);
      if (!unlocked) {
        soundManager.playSound('bump');
        rt.modal = {
          kind: 'locked_cheat',
          message: getLockedCheatUnlockMessage(key, ctx.statProgress),
          selectedButton: 0,
          openMs: nowMs,
        };
        return;
      }
      soundManager.playSound('coin');
      if (key !== 'levelSelect') {
        const ck = key as keyof CheatSettings;
        ctx.onUpdateSettings((p) => ({
          ...p,
          cheats: { ...p.cheats, [ck]: !p.cheats[ck] },
        }));
      }
    }
    return;
  }

  if (route === 'level_select') {
    const camps = CAMPAIGN_LIST.map((c) => c.id);
    const worlds = getCampaignWorlds(rt.levelSelectCampaign, ctx.levelIds);
    if (itemId === 'ls_pack') {
      soundManager.playSound('cursor');
      rt.levelSelectCampaign = cycleArrayItem(camps, rt.levelSelectCampaign, delta);
      rt.levelSelectWorldIdx = 0;
    } else if (itemId === 'ls_diff') {
      soundManager.playSound('cursor');
      const diffs = ['easy', 'normal', 'hard'] as const;
      ctx.onUpdateSettings((p) => ({
        ...p,
        mapDifficulty: cycleArrayItem(diffs, p.mapDifficulty, delta),
        difficulty: cycleArrayItem(diffs, p.mapDifficulty, delta),
      }));
    } else if (itemId === 'ls_world') {
      soundManager.playSound('cursor');
      rt.levelSelectWorldIdx = stepCursor(rt.levelSelectWorldIdx, delta, worlds.length);
    } else if (itemId === 'ls_level') {
      soundManager.playSound('cursor');
      rt.levelSelectStageNum = ((rt.levelSelectStageNum - 1 + delta + 4) % 4) + 1;
    } else if (itemId === 'ls_go') {
      soundManager.playSound('bulletCannon');
      const w = worlds[Math.min(rt.levelSelectWorldIdx, worlds.length - 1)] || '1';
      ctx.onGoToLevelSelectTarget(rt.levelSelectCampaign, `${w}-${rt.levelSelectStageNum}`);
    }
    return;
  }

  if (route === 'links' && itemId.startsWith('link:')) {
    const idx = parseInt(itemId.slice(5), 10);
    const link = AS3_LINKS[idx];
    if (link) {
      soundManager.playSound('coin');
      try {
        void navigator.clipboard?.writeText(link.url).catch(() => {});
      } catch {}
      rt.modal = {
        kind: 'link_copied',
        message: `${link.label}\n\n${link.url}\n\nCopied link to clipboard.`,
        selectedButton: 0,
        openMs: nowMs,
      };
    }
    return;
  }

  if (route === 'pause_menu') {
    if (itemId === 'resume') {
      ctx.onResumeGame();
    } else if (itemId === 'load_save') {
      soundManager.playSound('coin');
      rt.modal = {
        kind: 'load_save',
        message: 'What would you like to do?',
        buttons: ['load', 'save'],
        selectedButton: 0,
        openMs: nowMs,
      };
    } else if (itemId === 'options') {
      soundManager.playSound('coin');
      ctx.onNavigate('options', 'pause_menu');
    } else if (itemId === 'links') {
      soundManager.playSound('coin');
      ctx.onNavigate('links');
    } else if (itemId === 'level_select') {
      soundManager.playSound('coin');
      ctx.onNavigate('level_select', 'pause_menu');
    } else if (itemId === 'back_to_editor') {
      soundManager.playSound('coin');
      ctx.onReturnToEditor();
    } else if (itemId === 'quit_game') {
      soundManager.playSound('coin');
      rt.modal = {
        kind: 'quit_game_confirm',
        message:
          'Are you sure you want to quit the game? This will return you to the title screen and you will lose any unsaved data.',
        buttons: ['no', 'yes'],
        selectedButton: 0,
        openMs: nowMs,
      };
    }
  }
}

function handleMenuBack(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  ctx: As3MenuAppContext
): void {
  soundManager.playSound('bump');
  switch (route) {
    case 'start_menu':
      ctx.onNavigate('title');
      break;
    case 'new_game':
    case 'links':
      ctx.onNavigate(ctx.optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'start_menu');
      break;
    case 'options':
      ctx.onNavigate(ctx.optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'start_menu');
      break;
    case 'options_more':
      ctx.onNavigate(rt.moreSettingsReturnRoute);
      break;
    case 'options_classic_weapons':
      ctx.onNavigate(rt.classicWeaponsReturnRoute);
      break;
    case 'options_buttons':
    case 'options_general':
    case 'options_sound':
    case 'options_skins':
    case 'options_cheats':
      ctx.onNavigate('options');
      break;
    case 'disable_skins':
      ctx.onNavigate('options_skins');
      break;
    case 'disable_chars':
      ctx.onNavigate('options_general');
      break;
    case 'disable_chars_for_skins':
      ctx.onNavigate('disable_skins');
      break;
    case 'options_char_skin':
      if (!rt.skinIsDisableMode) {
        const ch = rt.skinEditChar;
        ctx.onUpdateSettings((p) => ({
          ...p,
          perCharSkin: { ...p.perCharSkin, [ch]: rt.skinInitialValue },
        }));
      }
      ctx.onNavigate(rt.skinReturnRoute);
      break;
    case 'options_map_skin':
      if (!rt.skinIsDisableMode) {
        ctx.onUpdateSettings((p) => ({ ...p, mapSkin: rt.skinInitialValue }));
      }
      ctx.onNavigate(rt.skinReturnRoute);
      break;
    case 'level_select':
      ctx.onNavigate(ctx.optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'start_menu');
      break;
    case 'char_select':
      ctx.onNavigate(ctx.optionsReturnTo === 'pause_menu' ? 'pause_menu' : 'new_game');
      break;
    case 'pause_menu':
      ctx.onResumeGame();
      break;
    default:
      break;
  }
}

function handleModalKey(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  code: string,
  ctx: As3MenuAppContext,
  nowMs: number
): boolean {
  const m = rt.modal;
  if (!m) return false;
  const k = ctx.keyMappings;

  if (m.kind === 'set_buttons_listen') {
    if (code === 'Escape') {
      rt.modal = null;
      soundManager.playSound('bump');
      ctx.onNavigate('options');
      return true;
    }
    const idx = m.remapIndex ?? 0;
    const pending = { ...(m.pendingKeys ?? ctx.keyMappings) };
    // Check conflict against previously bound keys in this wizard pass
    const alreadyBound = SET_BUTTON_ORDER.slice(0, idx).some((entry) => pending[entry.key] === code);
    if (alreadyBound) {
      soundManager.playSound('bump');
      rt.modal = {
        kind: 'set_buttons_error',
        message: 'The button you pressed is already in use.',
        selectedButton: 0,
        openMs: nowMs,
        remapIndex: idx,
        pendingKeys: pending,
      };
      return true;
    }

    pending[SET_BUTTON_ORDER[idx].key] = code;
    soundManager.playSound('coin');
    if (idx + 1 < SET_BUTTON_ORDER.length) {
      const next = SET_BUTTON_ORDER[idx + 1];
      rt.modal = {
        kind: 'set_buttons_listen',
        message: `Press new ${next.label} button.`,
        selectedButton: 0,
        openMs: nowMs,
        remapIndex: idx + 1,
        pendingKeys: pending,
      };
    } else {
      rt.modal = {
        kind: 'set_buttons_end',
        message: buildSetButtonsSummaryText('New buttons:', pending, 'Do you want to keep these new buttons?'),
        buttons: ['no', 'yes'],
        selectedButton: 1,
        openMs: nowMs,
        pendingKeys: pending,
      };
    }
    return true;
  }

  if (m.kind === 'set_buttons_error') {
    const idx = m.remapIndex ?? 0;
    const step = SET_BUTTON_ORDER[idx];
    rt.modal = {
      kind: 'set_buttons_listen',
      message: `Press new ${step.label} button.`,
      selectedButton: 0,
      openMs: nowMs,
      remapIndex: idx,
      pendingKeys: m.pendingKeys,
    };
    return true;
  }

  if (m.buttons && m.buttons.length > 0) {
    const isLeft = code === 'ArrowLeft' || code === k.left;
    const isRight = code === 'ArrowRight' || code === k.right;
    const isUp = code === 'ArrowUp' || code === k.up;
    const isDown = code === 'ArrowDown' || code === k.down;
    const isConfirm = code === 'Enter' || code === 'Space' || code === k.jump;
    const isCancel = code === 'Escape' || code === 'Backspace' || code === k.attack;

    if (isLeft || isRight || isUp || isDown) {
      soundManager.playSound('cursor');
      m.selectedButton = stepCursor(m.selectedButton, isLeft || isUp ? -1 : 1, m.buttons.length);
      return true;
    }
    if (isCancel) {
      soundManager.playSound('bump');
      if (m.kind === 'set_buttons_start' || m.kind === 'set_buttons_end') {
        rt.modal = null;
        ctx.onNavigate('options');
      } else {
        rt.modal = null;
      }
      return true;
    }
    if (m.kind === 'set_buttons_start' && code === 'Tab') {
      soundManager.playSound('coin');
      ctx.onUpdateKeys({ ...DEFAULT_KEY_MAPPINGS });
      m.message = buildSetButtonsSummaryText(
        'Default buttons restored:',
        DEFAULT_KEY_MAPPINGS,
        'Would you like to change these buttons?'
      );
      return true;
    }
    if (isConfirm) {
      activateModalButton(rt, route, m.selectedButton, ctx, nowMs);
      return true;
    }
    return true;
  }

  // Plain dismissable alert box
  if (
    code === 'Enter' ||
    code === 'Space' ||
    code === 'Escape' ||
    code === k.jump ||
    code === k.attack ||
    code === k.run ||
    code === k.start
  ) {
    soundManager.playSound('cursor');
    closeActiveModal(rt, nowMs);
    return true;
  }
  return false;
}

function activateModalButton(
  rt: As3MenuRuntime,
  _route: ScreenRoute,
  btnIdx: number,
  ctx: As3MenuAppContext,
  nowMs: number
): void {
  const m = rt.modal;
  if (!m) return;
  soundManager.playSound('coin');

  if (m.kind === 'tutorials_are_on') {
    rt.modal = null;
    if (btnIdx === 1) {
      activateStartNewGame(rt, ctx, true, nowMs);
    }
  } else if (m.kind === 'load_save') {
    rt.modal = null;
    if (btnIdx === 0) {
      ctx.onRequestLoadRunFile();
    } else {
      ctx.onSaveRunFile();
      rt.modal = {
        kind: 'info_alert',
        message: 'Game progress saved.',
        selectedButton: 0,
        openMs: nowMs,
      };
    }
  } else if (m.kind === 'load_game_choice') {
    rt.modal = null;
    if (btnIdx === 0) {
      ctx.onLoadQuickSave();
    } else {
      ctx.onRequestLoadRunFile();
    }
  } else if (m.kind === 'quit_game_confirm') {
    rt.modal = null;
    if (btnIdx === 1) {
      ctx.onQuitToTitle();
    }
  } else if (m.kind === 'set_buttons_start') {
    if (btnIdx === 1) {
      rt.modal = {
        kind: 'set_buttons_listen',
        message: `Press new ${SET_BUTTON_ORDER[0].label} button.`,
        selectedButton: 0,
        openMs: nowMs,
        remapIndex: 0,
        pendingKeys: { ...ctx.keyMappings },
      };
    } else {
      rt.modal = null;
      ctx.onNavigate('options');
    }
  } else if (m.kind === 'set_buttons_end') {
    if (btnIdx === 1 && m.pendingKeys) {
      ctx.onUpdateKeys(m.pendingKeys);
    }
    rt.modal = null;
    ctx.onNavigate('options');
  }
}

function handleCharSelectActivation(
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext,
  forceRandomSkin: boolean,
  nowMs: number
): void {
  const cells = getCharSelectCells(rt, ctx);
  const cell = cells[Math.min(rt.charSelIndex, cells.length - 1)];
  if (!cell) return;

  if (!cell.selectable) {
    soundManager.playSound('bump');
    return;
  }

  if (cell.kind === 'map_skin') {
    soundManager.playSound('coin');
    openMapSkinMenu(rt, ctx, false, 'char_select', nowMs);
    return;
  }

  let targetChar = cell.charId;
  if (cell.kind === 'random') {
    const heroCells = cells.filter((c) => c.kind === 'hero' && c.charId && c.selectable);
    const pick = heroCells[Math.floor(Math.random() * heroCells.length)];
    targetChar = pick?.charId || 'mario';
  }
  if (!targetChar) return;

  if (rt.charSelBoxTarget === 'disable_chars') {
    const enabledMap = getNormalizedEnabledCharacters(ctx.settings);
    const enabledCount = getEnabledCharacterCount(ctx.settings);
    if (enabledMap[targetChar] && enabledCount <= 1) {
      soundManager.playSound('bump');
      return;
    }
    soundManager.playSound('coin');
    const nextVal = !enabledMap[targetChar];
    ctx.onUpdateSettings((p) => ({
      ...p,
      enabledCharacters: { ...getNormalizedEnabledCharacters(p), [targetChar!]: nextVal },
    }));
    return;
  }

  if (rt.charSelBoxTarget === 'disable_chars_for_skins') {
    soundManager.playSound('coin');
    openCharSkinMenu(rt, ctx, targetChar, true, 'disable_chars_for_skins', nowMs);
    return;
  }

  const reviveMode = isSurvivalReviveMode(rt, ctx);
  if (reviveMode && cell.kind === 'hero' && cell.charId && cell.fallen) {
    soundManager.playSound('powerup');
    ctx.onReviveSurvivalHero?.(cell.charId);
    return;
  }

  // Normal hero select
  const enabledSkins = getEnabledCharSkins(ctx.settings, targetChar);
  if (forceRandomSkin) {
    const randSkin = enabledSkins[Math.floor(Math.random() * enabledSkins.length)] ?? 0;
    ctx.onUpdateSettings((p) => ({
      ...p,
      perCharSkin: { ...p.perCharSkin, [targetChar!]: randSkin },
    }));
    triggerHeroChosenCelebration(rt, ctx, targetChar);
    return;
  }

  if (enabledSkins.length <= 1 || cell.kind === 'random') {
    triggerHeroChosenCelebration(rt, ctx, targetChar);
  } else {
    soundManager.playSound('coin');
    openCharSkinMenu(rt, ctx, targetChar, false, 'char_select', nowMs);
  }
}

function triggerHeroChosenCelebration(
  rt: As3MenuRuntime,
  ctx: As3MenuAppContext,
  charId: CharacterId
): void {
  rt.charSelChoosingChar = charId;
  rt.charSelChooseTimerMs = ctx.optionsReturnTo === 'pause_menu' ? 500 : CHAR_META[charId].charSelEndDur;
  ctx.onSelectCharacter(charId);
  soundManager.setBgm('CHOOSE_CHARACTER', false, {
    charId,
    charSkin: ctx.settings.perCharSkin[charId] ?? 0,
  });
}

export function handleAs3MenuKeyDown(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  code: string,
  ctx: As3MenuAppContext,
  nowMs = performance.now()
): boolean {
  if (route === 'playing') {
    return rt.modal ? handleModalKey(rt, route, code, ctx, nowMs) : false;
  }

  if (rt.modal) {
    return handleModalKey(rt, route, code, ctx, nowMs);
  }

  const k = ctx.keyMappings;

  if (route === 'boot_logo') {
    soundManager.unlock();
    ctx.onNavigate('disclaimer');
    return true;
  }
  if (route === 'disclaimer') {
    soundManager.unlock();
    ctx.onNavigate('title');
    return true;
  }
  if (route === 'title') {
    soundManager.unlock();
    soundManager.playSound('cursor');
    ctx.onNavigate('start_menu');
    return true;
  }
  if (route === 'pre_level') {
    if (code === 'Enter' || code === 'Space' || code === k.jump || code === k.start) {
      ctx.onNavigate('playing');
      return true;
    }
    return false;
  }
  if (route === 'credits') {
    if (
      code === 'Enter' ||
      code === 'Space' ||
      code === 'ArrowDown' ||
      code === k.jump ||
      code === k.attack ||
      code === k.down
    ) {
      rt.fastForwardKeyDown = true;
      rt.creditsFastForward = true;
      return true;
    }
    if (code === 'Escape') {
      ctx.onCreditsFinished();
      return true;
    }
    return false;
  }
  if (route === 'dungeon_rescue') {
    if (!ctx.isFinalCastleRescue && (code === 'Enter' || code === 'Space' || code === k.jump)) {
      ctx.onNavigate('level_clear');
      return true;
    }
    return false;
  }
  if (route === 'game_over') {
    if (!rt.showContinueMenu) return false;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === k.up ||
      code === k.down
    ) {
      soundManager.playSound('cursor');
      rt.continueSel = rt.continueSel === 0 ? 1 : 0;
      return true;
    }
    if (code === 'Enter' || code === 'Space' || code === k.jump) {
      soundManager.playSound('coin');
      if (rt.continueSel === 0) ctx.onContinueAfterGameOver();
      else ctx.onQuitToTitle();
      return true;
    }
    return false;
  }

  // Konami code entry mode in CheatMenu (CheatMenu.as:273-376)
  if (route === 'options_cheats' && rt.enteringCheatCode) {
    let actTok: string | null = null;
    if (code === k.up || code === 'ArrowUp') actTok = 'up';
    else if (code === k.down || code === 'ArrowDown') actTok = 'down';
    else if (code === k.left || code === 'ArrowLeft') actTok = 'left';
    else if (code === k.right || code === 'ArrowRight') actTok = 'right';
    else if (code === k.attack || code === 'KeyB') actTok = 'attack';
    else if (code === k.jump || code === 'KeyA') actTok = 'jump';
    else if (code === 'Escape' || code === 'Backspace' || code === k.run || code === k.start) {
      actTok = 'cancel';
    }

    if (!actTok) return true;

    const expected = KONAMI_ACTION_SEQUENCE[rt.cheatCodeIndex];
    if (actTok === expected) {
      rt.cheatCodeIndex += 1;
      if (rt.cheatCodeIndex === KONAMI_ACTION_SEQUENCE.length) {
        cancelCheatCodeEntry(rt, false);
        rt.cursor = 0;
        soundManager.playSound('1up');
        ctx.onUpdateSettings((p) => ({ ...p, cheats: unlockAllCheats(p.cheats) }));
      }
    } else {
      cancelCheatCodeEntry(rt, true);
    }
    return true;
  }

  const isUp = code === 'ArrowUp' || code === k.up;
  const isDown = code === 'ArrowDown' || code === k.down;
  const isLeft = code === 'ArrowLeft' || code === k.left;
  const isRight = code === 'ArrowRight' || code === k.right;
  const isConfirm = code === 'Enter' || code === 'Space' || code === k.jump;
  const isBack = code === 'Escape' || code === 'Backspace' || code === k.attack;
  const isSpecial = code === k.run;

  if (route === 'pause_menu' && code === k.start) {
    ctx.onResumeGame();
    return true;
  }
  if (
    route === 'start_menu' &&
    code === k.start &&
    code !== 'Enter' &&
    code !== 'Space' &&
    code !== k.jump
  ) {
    soundManager.playSound('bump');
    rt.modal = {
      kind: 'use_arrow_keys',
      message: `Use the arrow keys to navigate and press ${formatKeyCodeLabel(k.jump)} to make a selection.`,
      selectedButton: 0,
      openMs: nowMs,
    };
    return true;
  }

  // Character select 2-row grid
  if (route === 'char_select' || route === 'disable_chars' || route === 'disable_chars_for_skins') {
    if (rt.charSelChoosingChar) return true;
    const cells = getCharSelectCells(rt, ctx);
    const n = cells.length;
    if (n === 0) return false;
    const topCount = Math.ceil(n / 2);

    if (isLeft) {
      soundManager.playSound('cursor');
      if (rt.charSelIndex < topCount) {
        rt.charSelIndex = (rt.charSelIndex - 1 + topCount) % topCount;
      } else {
        const botLen = n - topCount;
        const rel = rt.charSelIndex - topCount;
        rt.charSelIndex = topCount + ((rel - 1 + botLen) % botLen);
      }
      return true;
    }
    if (isRight) {
      soundManager.playSound('cursor');
      if (rt.charSelIndex < topCount) {
        rt.charSelIndex = (rt.charSelIndex + 1) % topCount;
      } else {
        const botLen = n - topCount;
        const rel = rt.charSelIndex - topCount;
        rt.charSelIndex = topCount + ((rel + 1) % botLen);
      }
      return true;
    }
    if (isUp || isDown) {
      soundManager.playSound('cursor');
      if (rt.charSelIndex < topCount) {
        const candidate = topCount + Math.min(rt.charSelIndex, n - topCount - 1);
        if (candidate < n) rt.charSelIndex = candidate;
      } else {
        rt.charSelIndex = Math.min(rt.charSelIndex - topCount, topCount - 1);
      }
      return true;
    }
    if (isConfirm || (isSpecial && route === 'char_select')) {
      handleCharSelectActivation(rt, ctx, isSpecial && route === 'char_select', nowMs);
      return true;
    }
    if (isBack) {
      handleMenuBack(rt, route, ctx);
      return true;
    }
    return false;
  }

  // Skin Grid Menus (`CharacterSkinMenu` & `MapSkinMenu`)
  if (route === 'options_char_skin' || route === 'options_map_skin') {
    const isChar = route === 'options_char_skin';
    const items = isChar ? getCharSkinGridItems(rt, ctx) : getMapSkinGridItems(rt, ctx);
    if (items.length === 0) return false;

    const itemW = isChar ? getSkinPreviewDimensions(rt.skinEditChar).w : 68;
    const itemsPerRow = Math.max(1, Math.floor(420 / (itemW + 8)));
    const cur = Math.min(rt.skinGridCursor, items.length - 1);

    let nextIdx = cur;
    if (isLeft) nextIdx = stepCursor(cur, -1, items.length);
    else if (isRight) nextIdx = stepCursor(cur, 1, items.length);
    else if (isUp) nextIdx = cur - itemsPerRow >= 0 ? cur - itemsPerRow : Math.min(items.length - 1, cur + Math.floor((items.length - 1) / itemsPerRow) * itemsPerRow);
    else if (isDown) nextIdx = cur + itemsPerRow < items.length ? cur + itemsPerRow : cur % itemsPerRow;

    if (nextIdx !== cur) {
      soundManager.playSound('cursor');
      rt.skinGridCursor = nextIdx;
      rt.skinDescStartMs = nowMs;
      if (!rt.skinIsDisableMode) {
        const skinNum = items[nextIdx].skinNum;
        if (isChar) {
          const ch = rt.skinEditChar;
          ctx.onUpdateSettings((p) => ({ ...p, perCharSkin: { ...p.perCharSkin, [ch]: skinNum } }));
        } else {
          ctx.onUpdateSettings((p) => ({ ...p, mapSkin: skinNum }));
        }
      }
      return true;
    }

    if (isSpecial && !rt.skinIsDisableMode) {
      const randItem = items[Math.floor(Math.random() * items.length)];
      if (isChar) {
        const ch = rt.skinEditChar;
        ctx.onUpdateSettings((p) => ({ ...p, perCharSkin: { ...p.perCharSkin, [ch]: randItem.skinNum } }));
        if (rt.skinReturnRoute === 'char_select') {
          rt.pendingCelebrateOnCharSelect = true;
          triggerHeroChosenCelebration(rt, ctx, ch);
          ctx.onNavigate('char_select');
        } else {
          ctx.onNavigate(rt.skinReturnRoute);
        }
      } else {
        ctx.onUpdateSettings((p) => ({ ...p, mapSkin: randItem.skinNum }));
        ctx.onNavigate(rt.skinReturnRoute);
      }
      soundManager.playSound('coin');
      return true;
    }

    if (isConfirm) {
      const chosen = items[cur];
      if (rt.skinIsDisableMode) {
        if (isChar) {
          const ch = rt.skinEditChar;
          const prevDisabled = new Set(ctx.settings.disabledCharSkins?.[ch] ?? []);
          const allCount = CHAR_META[ch].defaultSkins.length;
          if (!prevDisabled.has(chosen.skinNum) && allCount - prevDisabled.size <= 1) {
            soundManager.playSound('bump');
            return true;
          }
          soundManager.playSound('coin');
          if (prevDisabled.has(chosen.skinNum)) prevDisabled.delete(chosen.skinNum);
          else prevDisabled.add(chosen.skinNum);
          ctx.onUpdateSettings((p) => {
            const nextDisabled = Array.from(prevDisabled);
            const active = p.perCharSkin[ch] ?? 0;
            const enabled = getEnabledCharSkins({ ...p, disabledCharSkins: { ...p.disabledCharSkins, [ch]: nextDisabled } }, ch);
            return {
              ...p,
              disabledCharSkins: { ...p.disabledCharSkins, [ch]: nextDisabled },
              perCharSkin: {
                ...p.perCharSkin,
                [ch]: enabled.includes(active) ? active : enabled[0] ?? 0,
              },
            };
          });
        } else {
          const prevDisabled = new Set(ctx.settings.disabledMapSkins ?? [7]);
          if (!prevDisabled.has(chosen.skinNum) && MAP_SKIN_SETS.length - prevDisabled.size <= 1) {
            soundManager.playSound('bump');
            return true;
          }
          soundManager.playSound('coin');
          if (prevDisabled.has(chosen.skinNum)) prevDisabled.delete(chosen.skinNum);
          else prevDisabled.add(chosen.skinNum);
          ctx.onUpdateSettings((p) => {
            const nextDisabled = Array.from(prevDisabled);
            const enabled = getEnabledMapSkins({ ...p, disabledMapSkins: nextDisabled });
            return {
              ...p,
              disabledMapSkins: nextDisabled,
              mapSkin: enabled.includes(p.mapSkin) ? p.mapSkin : enabled[0] ?? 0,
            };
          });
        }
        return true;
      }

      // Apply skin & proceed
      soundManager.playSound('coin');
      if (isChar) {
        const ch = rt.skinEditChar;
        ctx.onUpdateSettings((p) => ({ ...p, perCharSkin: { ...p.perCharSkin, [ch]: chosen.skinNum } }));
        if (rt.skinReturnRoute === 'char_select') {
          rt.pendingCelebrateOnCharSelect = true;
          ctx.onNavigate('char_select');
          triggerHeroChosenCelebration(rt, ctx, ch);
        } else {
          ctx.onNavigate(rt.skinReturnRoute);
        }
      } else {
        ctx.onUpdateSettings((p) => ({ ...p, mapSkin: chosen.skinNum }));
        ctx.onNavigate(rt.skinReturnRoute);
      }
      return true;
    }

    if (isBack) {
      handleMenuBack(rt, route, ctx);
      return true;
    }
    return false;
  }

  // Standard MenuBox vertical navigation + Left/Right setting adjustments
  const { items } = buildMenuItemsForRoute(route, rt, ctx);
  if (items.length > 0) {
    if (isUp || isDown) {
      soundManager.playSound('cursor');
      rt.cursor = moveMenuCursorSkippingDisabled(items, rt.cursor, isDown ? 1 : -1);
      return true;
    }
    const selItem = items[Math.min(rt.cursor, items.length - 1)];
    if (isLeft && selItem?.adjustable) {
      executeMenuItemAction(rt, route, selItem.id, -1, ctx, nowMs);
      return true;
    }
    if (isRight && selItem?.adjustable) {
      executeMenuItemAction(rt, route, selItem.id, 1, ctx, nowMs);
      return true;
    }
    if (isConfirm && selItem && !selItem.disabled) {
      executeMenuItemAction(rt, route, selItem.id, 1, ctx, nowMs);
      return true;
    }
    if (isBack) {
      handleMenuBack(rt, route, ctx);
      return true;
    }
  }

  return false;
}

export function handleAs3MenuKeyUp(rt: As3MenuRuntime, code: string, ctx: As3MenuAppContext): void {
  const k = ctx.keyMappings;
  if (
    code === 'Enter' ||
    code === 'Space' ||
    code === 'ArrowDown' ||
    code === k.jump ||
    code === k.attack ||
    code === k.down
  ) {
    rt.fastForwardKeyDown = false;
  }
}

export function handleAs3MenuPointerMove(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  canvasX: number,
  canvasY: number
): void {
  const hit = rt.lastHitboxes.find(
    (h) => canvasX >= h.x && canvasX <= h.x + h.w && canvasY >= h.y && canvasY <= h.y + h.h
  );
  if (!hit || hit.index === undefined) return;

  if (rt.modal && hit.id.startsWith('btn:')) {
    rt.modal.selectedButton = hit.index;
  } else if (route === 'game_over' && rt.showContinueMenu) {
    rt.continueSel = hit.index === 0 ? 0 : 1;
  } else if (route === 'char_select' || route === 'disable_chars' || route === 'disable_chars_for_skins') {
    rt.charSelIndex = hit.index;
  } else if (route === 'options_char_skin' || route === 'options_map_skin') {
    rt.skinGridCursor = hit.index;
  } else if (hit.side === 'row') {
    rt.cursor = hit.index;
  }
}

export function handleAs3MenuPointerDown(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  canvasX: number,
  canvasY: number,
  ctx: As3MenuAppContext,
  nowMs = performance.now()
): boolean {
  if (route === 'playing' && !rt.modal) return false;

  if (route !== 'playing') {
    if (route === 'boot_logo') {
      soundManager.unlock();
      ctx.onNavigate('disclaimer');
      return true;
    }
    if (route === 'disclaimer') {
      soundManager.unlock();
      ctx.onNavigate('title');
      return true;
    }
    if (route === 'title' && !rt.modal) {
      soundManager.unlock();
      soundManager.playSound('cursor');
      ctx.onNavigate('start_menu');
      return true;
    }
    if (route === 'pre_level') {
      ctx.onNavigate('playing');
      return true;
    }
  }

  const hit = rt.lastHitboxes.find(
    (h) => canvasX >= h.x && canvasX <= h.x + h.w && canvasY >= h.y && canvasY <= h.y + h.h
  );

  if (rt.modal) {
    if (rt.modal.kind === 'set_buttons_listen') return true;
    if (hit && hit.id.startsWith('btn:') && hit.index !== undefined) {
      activateModalButton(rt, route, hit.index, ctx, nowMs);
      return true;
    }
    if (!rt.modal.buttons || rt.modal.buttons.length === 0) {
      soundManager.playSound('cursor');
      closeActiveModal(rt, nowMs);
      return true;
    }
    return true;
  }

  if (route === 'game_over' && rt.showContinueMenu && hit) {
    soundManager.playSound('coin');
    if (hit.id === 'continue_yes') ctx.onContinueAfterGameOver();
    else ctx.onQuitToTitle();
    return true;
  }

  if (route === 'char_select' || route === 'disable_chars' || route === 'disable_chars_for_skins') {
    if (rt.charSelChoosingChar) return true;
    if (hit && hit.index !== undefined) {
      rt.charSelIndex = hit.index;
      handleCharSelectActivation(rt, ctx, false, nowMs);
      return true;
    }
    return false;
  }

  if (route === 'options_char_skin' || route === 'options_map_skin') {
    if (hit && hit.index !== undefined) {
      rt.skinGridCursor = hit.index;
      return handleAs3MenuKeyDown(rt, route, 'Enter', ctx, nowMs);
    }
    return false;
  }

  if (hit) {
    if (hit.id === '__scroll_up') {
      rt.scrollIndex = Math.max(0, rt.scrollIndex - 1);
      return true;
    }
    if (hit.id === '__scroll_down') {
      rt.scrollIndex += 1;
      return true;
    }
    if (hit.index !== undefined) {
      const { items } = buildMenuItemsForRoute(route, rt, ctx);
      const item = items[hit.index];
      if (item && !item.disabled) {
        rt.cursor = hit.index;
        executeMenuItemAction(rt, route, item.id, 1, ctx, nowMs);
        return true;
      }
    }
  } else if (route === 'start_menu') {
    soundManager.playSound('bump');
    rt.modal = {
      kind: 'use_arrow_keys',
      message: `Use the arrow keys to navigate and press ${formatKeyCodeLabel(ctx.keyMappings.jump)} to make a selection.`,
      selectedButton: 0,
      openMs: nowMs,
    };
    return true;
  }

  return false;
}

export function renderAs3ScreenOrMenu(
  ctx2d: CanvasRenderingContext2D,
  rt: As3MenuRuntime,
  route: ScreenRoute,
  app: As3MenuAppContext,
  nowMs = performance.now()
): UiHitbox[] {
  const s = app.settings;
  const effInterfaceSkin = s.interfaceSkin < 0 ? s.mapSkin : s.interfaceSkin;
  const gb = s.gameBoyFilter;
  const hitboxes: UiHitbox[] = [];
  ctx2d.imageSmoothingEnabled = false;

  if (route === 'boot_logo') {
    let scale = 1;
    if (rt.bootElapsedMs <= 0) {
      scale = 0;
    } else if (rt.bootElapsedMs < 143) {
      scale = Math.max(0.01, (rt.bootElapsedMs / 1000) * SCALE_INC);
    } else if (rt.bootElapsedMs > 2643) {
      scale = Math.max(0, 1 - ((rt.bootElapsedMs - 2643) / 1000) * SCALE_INC);
    }
    drawBootLogoScreen(ctx2d, scale);
    rt.lastHitboxes = hitboxes;
    return hitboxes;
  }

  if (route === 'disclaimer') {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, 512, 480);
    const shrinkScale =
      rt.disclaimerElapsedMs > 4143
        ? Math.max(0.01, 1 - ((rt.disclaimerElapsedMs - 4143) / 1000) * SCALE_INC)
        : 1;
    const growScale =
      rt.disclaimerElapsedMs <= 0
        ? 0.01
        : rt.disclaimerElapsedMs < 143
          ? Math.max(0.01, (rt.disclaimerElapsedMs / 1000) * SCALE_INC)
          : 1;
    const res = drawPlainMessageBox(ctx2d, {
      message: AS3_DISCLAIMER_TEXT,
      scale: Math.min(growScale, shrinkScale),
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
      nowMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  if (route === 'pre_level' || route === 'time_up' || route === 'game_over') {
    const livesShown =
      s.gameMode === 'survival'
        ? route === 'pre_level'
          ? 1
          : Math.max(0, getNormalizedEnabledCharactersArrayCount(s) - (app.fallenChars?.length ?? 0))
        : app.playerLives;
    const res = drawInformativeBlackScreen(ctx2d, {
      kind: route,
      charId: app.selectedChar,
      charSkin: s.perCharSkin[app.selectedChar] ?? 0,
      lives: livesShown,
      score: app.playerScore,
      coins: app.playerCoins,
      levelId: app.selectedLevelId,
      timeLeft: app.currentLevelTime ?? 400,
      showContinueMenu: rt.showContinueMenu,
      continueSelection: rt.continueSel,
      settings: s,
      nowMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  if (route === 'credits') {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, 512, 480);
    drawDungeonRescueOverlay(ctx2d, {
      thankText: '',
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
      creditsScrollY: rt.creditsScrollY,
      creditsText: EXACT_CREDITS_TEXT,
    });
    if (rt.modal) {
      const res = drawPlainMessageBox(ctx2d, {
        message: rt.modal.message,
        buttons: rt.modal.buttons,
        selectedButton: rt.modal.selectedButton,
        scale: getBoxGrowScale(rt.modal.openMs, nowMs),
        centerText: rt.modal.centerText,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
        nowMs,
      });
      rt.lastHitboxes = res.hitboxes;
      return res.hitboxes;
    }
    rt.lastHitboxes = hitboxes;
    return hitboxes;
  }

  if (route === 'dungeon_rescue') {
    const meta = CHAR_META[app.rescueCharId];
    const skinDef = meta.defaultSkins.find((sk) => sk.skinNum === app.rescueCharSkin);
    let heroThankName = skinDef?.name.replace(/\s*\(.*?\)\s*$/, '') || meta.dialogName;
    if (app.rescueCharId === 'sophia') {
      if ([3, 4, 5].includes(app.rescueCharSkin)) heroThankName = 'Roddy';
      else if ([6, 9].includes(app.rescueCharSkin)) heroThankName = 'Mino';
      else heroThankName = 'Jason';
    }
    const thankText = `THANK YOU ${heroThankName.toUpperCase()}!`;
    const princessName = skinDef?.princessName || meta.defaultPrincess;
    const secondLineText =
      rt.rescueElapsedMs >= 1500
        ? app.isFinalCastleRescue
          ? 'Your quest is over.'
          : `But ${princessName} is in\nanother castle!`
        : null;
    drawDungeonRescueOverlay(ctx2d, {
      thankText,
      secondLineText,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
    });
    if (rt.modal) {
      const res = drawPlainMessageBox(ctx2d, {
        message: rt.modal.message,
        buttons: rt.modal.buttons,
        selectedButton: rt.modal.selectedButton,
        scale: getBoxGrowScale(rt.modal.openMs, nowMs),
        centerText: rt.modal.centerText,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
        nowMs,
      });
      rt.lastHitboxes = res.hitboxes;
      return res.hitboxes;
    }
    rt.lastHitboxes = hitboxes;
    return hitboxes;
  }

  // Title overlay (drawn over live TitleLevel!)
  if (route === 'title' || route === 'start_menu') {
    drawTitleOverlay(ctx2d, {
      interfaceSkin: effInterfaceSkin,
      mapSkin: s.mapSkin,
      gameBoyFilter: gb,
      titleElapsedMs: rt.titleElapsedMs,
      menuOpen: route !== 'title' || Boolean(rt.modal),
    });
  }

  if (route === 'title' && !rt.modal) {
    rt.lastHitboxes = hitboxes;
    return hitboxes;
  }

  // Character Select / Disable Characters / Disable Char Skins (`9-1a`)
  if (
    (route === 'char_select' || route === 'disable_chars' || route === 'disable_chars_for_skins') &&
    !rt.charSelChoosingChar &&
    !rt.modal
  ) {
    const cells = getCharSelectCells(rt, app);
    const idx = Math.min(rt.charSelIndex, Math.max(0, cells.length - 1));
    const sel = cells[idx];
    const reviveMode = isSurvivalReviveMode(rt, app);
    let topName = 'Random';
    let skinName: string | null = null;
    let bottomText = '';
    if (sel?.kind === 'map_skin') {
      topName = 'Change Map Skin';
      bottomText = getMapSkinShortName(s.mapSkin);
    } else if (sel?.kind === 'hero' && sel.charId) {
      const meta = CHAR_META[sel.charId];
      topName = meta.name;
      bottomText = meta.defaultSkins[0]?.sourceGame || '';
      const sk = meta.defaultSkins.find((x) => x.skinNum === sel.skinNum);
      if (sk && sk.skinNum > 0) {
        skinName = sk.name.replace(/\s*\(.*?\)\s*$/, '');
      }
      if (reviveMode) {
        skinName = sel.fallen ? 'Revive' : 'Alive';
        bottomText = `${app.playerLives} lives remaining`;
      } else if (rt.charSelBoxTarget === 'disable_chars') {
        bottomText = getNormalizedEnabledCharacters(s)[sel.charId] ? 'Enabled' : 'Disabled';
      } else if (rt.charSelBoxTarget === 'disable_chars_for_skins') {
        bottomText = 'Select hero skins to toggle';
      }
    }
    const res = drawCharacterSelectOverlay(ctx2d, {
      cells,
      selectedIndex: idx,
      mode: reviveMode ? 'revive' : 'characterSelect',
      topName,
      skinName,
      bottomText,
      boxScale: getBoxGrowScale(rt.routeEnteredMs, nowMs),
      interfaceSkin: effInterfaceSkin,
      mapSkin: s.mapSkin,
      gameBoyFilter: gb,
      nowMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  // Skin Grid Menus
  if (route === 'options_char_skin' && !rt.modal) {
    const items = getCharSkinGridItems(rt, app);
    const curIdx = Math.min(rt.skinGridCursor, Math.max(0, items.length - 1));
    const sel = items[curIdx];
    const dims = getSkinPreviewDimensions(rt.skinEditChar, app.playerPowerTier);
    const meta = CHAR_META[rt.skinEditChar];
    const skDef = meta.defaultSkins.find((x) => x.skinNum === sel?.skinNum);
    const res = drawGridMenuBox(ctx2d, {
      items,
      selectedIndex: curIdx,
      topText: sel?.topLabel || meta.name,
      bottomText: sel?.bottomLabel || '',
      textDisabled: Boolean(sel?.disabled),
      itemWidth: dims.w,
      itemHeight: dims.h,
      spaceX: 8,
      spaceY: 8,
      scrollRow: rt.skinGridScrollRow,
      scale: getBoxGrowScale(rt.routeEnteredMs, nowMs),
      interfaceSkin: effInterfaceSkin,
      mapSkin: s.mapSkin,
      gameBoyFilter: gb,
      nowMs,
      descriptionText: skDef?.description || null,
      descriptionStartMs: rt.skinDescStartMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  if (route === 'options_map_skin' && !rt.modal) {
    const items = getMapSkinGridItems(rt, app);
    const curIdx = Math.min(rt.skinGridCursor, Math.max(0, items.length - 1));
    const sel = items[curIdx];
    const res = drawGridMenuBox(ctx2d, {
      items,
      selectedIndex: curIdx,
      topText: sel?.topLabel || 'SMB NES',
      bottomText: rt.skinIsDisableMode ? (sel?.disabled ? 'Disabled' : 'Enabled') : null,
      textDisabled: Boolean(sel?.disabled),
      itemWidth: 68,
      itemHeight: 68,
      spaceX: 8,
      spaceY: 8,
      scrollRow: rt.skinGridScrollRow,
      scale: getBoxGrowScale(rt.routeEnteredMs, nowMs),
      interfaceSkin: effInterfaceSkin,
      mapSkin: s.mapSkin,
      gameBoyFilter: gb,
      nowMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  // Standard MenuBox menus (when not hidden by a modal)
  if (!rt.modal && route !== 'options_buttons' && route !== 'playing' && route !== 'char_select') {
    const { items, preText, centerChoices } = buildMenuItemsForRoute(route, rt, app);
    if (items.length > 0) {
      const res = drawMenuBox(ctx2d, {
        items,
        selectedIndex: Math.min(rt.cursor, items.length - 1),
        preText,
        centerChoices,
        isLinksMenu: route === 'links',
        scrollIndex: rt.scrollIndex,
        scale: getBoxGrowScale(rt.routeEnteredMs, nowMs),
        endY: 240,
        interfaceSkin: effInterfaceSkin,
        gameBoyFilter: gb,
        nowMs,
      });
      rt.lastHitboxes = res.hitboxes;
      return res.hitboxes;
    }
  }

  // Modal PlainMessageBox / PlainMessageMenuBox on top
  if (rt.modal) {
    const res = drawPlainMessageBox(ctx2d, {
      message: rt.modal.message,
      buttons: rt.modal.buttons,
      selectedButton: rt.modal.selectedButton,
      scale: getBoxGrowScale(rt.modal.openMs, nowMs),
      centerText: rt.modal.centerText,
      interfaceSkin: effInterfaceSkin,
      gameBoyFilter: gb,
      nowMs,
    });
    rt.lastHitboxes = res.hitboxes;
    return res.hitboxes;
  }

  rt.lastHitboxes = hitboxes;
  return hitboxes;
}

export function getHighlightedCharSelectPreview(
  rt: As3MenuRuntime,
  route: ScreenRoute,
  ctx: As3MenuAppContext
): {
  visible: boolean;
  charId: CharacterId;
  celebrating: boolean;
  highlightFallen: boolean;
  celebrateElapsedMs: number;
} {
  if (rt.charSelChoosingChar) {
    const totalDur =
      ctx.optionsReturnTo === 'pause_menu' ? 500 : CHAR_META[rt.charSelChoosingChar].charSelEndDur;
    return {
      visible: true,
      charId: rt.charSelChoosingChar,
      celebrating: true,
      highlightFallen: false,
      celebrateElapsedMs: Math.max(0, totalDur - rt.charSelChooseTimerMs),
    };
  }
  if (route === 'options_char_skin') {
    return {
      visible: true,
      charId: rt.skinEditChar,
      celebrating: false,
      highlightFallen: false,
      celebrateElapsedMs: 0,
    };
  }
  const cells = getCharSelectCells(rt, ctx);
  const idx = Math.min(rt.charSelIndex, Math.max(0, cells.length - 1));
  const sel = cells[idx];
  if (sel?.kind === 'hero' && sel.charId) {
    return {
      visible: true,
      charId: sel.charId,
      celebrating: false,
      highlightFallen: Boolean(sel.fallen),
      celebrateElapsedMs: 0,
    };
  }
  return {
    visible: false,
    charId: ctx.selectedChar,
    celebrating: false,
    highlightFallen: false,
    celebrateElapsedMs: 0,
  };
}

function getNormalizedEnabledCharactersArrayCount(s: GameSettingsState): number {
  return getEnabledCharacterCount(s);
}
