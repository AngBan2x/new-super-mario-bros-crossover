/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  CHAR_META,
  CHAR_ORDER,
  CHAR_SELECT_GRID_ORDER,
  CharSelectCell,
  DEFAULT_STAT_PROGRESS,
  MAP_SKIN_SETS,
  SCREEN_WIDTH,
  STAT_UNLOCK_THRESHOLDS,
} from '../data/catalog';
import {
  ActionMappings,
  CampaignId,
  CharacterId,
  CheatSettings,
  GameSettingsState,
  GamepadMappings,
  StatDelta,
  StatProgressState,
} from '../types';

export type ScreenRoute =
  | 'boot_logo'
  | 'disclaimer'
  | 'title'
  | 'start_menu'
  | 'new_game'
  | 'options'
  | 'options_buttons'
  | 'options_general'
  | 'options_more'
  | 'options_classic_weapons'
  | 'options_sound'
  | 'options_skins'
  | 'disable_skins'
  | 'disable_chars'
  | 'disable_chars_for_skins'
  | 'options_char_skin'
  | 'options_map_skin'
  | 'options_cheats'
  | 'level_select'
  | 'links'
  | 'char_select'
  | 'pre_level'
  | 'playing'
  | 'pause_menu'
  | 'time_up'
  | 'game_over'
  | 'dungeon_rescue'
  | 'credits'
  | 'level_clear'
  | 'victory';

export type OptionsReturnTarget = 'start_menu' | 'pause_menu' | 'char_select';

export interface SavedRunData {
  campaignId: CampaignId;
  levelId: string;
  character: CharacterId;
  score: number;
  coins: number;
  lives: number;
  difficulty: GameSettingsState['difficulty'];
  gameMode: GameSettingsState['gameMode'];
  powerupMode: GameSettingsState['powerupMode'];
  mapSkin: number;
  savedAt: string;
}

export const STORAGE_SAVED_RUN = 'smbc_saved_run_v3';

export const DEFAULT_KEY_MAPPINGS: ActionMappings = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  jump: 'KeyX',
  attack: 'KeyZ',
  run: 'ShiftLeft',
  start: 'Enter',
  select: 'Tab',
};

export const DEFAULT_GAMEPAD_MAPPINGS: GamepadMappings = {
  left: 14,
  right: 15,
  up: 12,
  down: 13,
  jump: 0,
  attack: 2,
  run: 1,
  start: 9,
  select: 8,
};

export const KONAMI_CODE_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'KeyB',
  'KeyA',
] as const;

export const KONAMI_ACTION_SEQUENCE = [
  'up',
  'up',
  'down',
  'down',
  'left',
  'right',
  'left',
  'right',
  'attack',
  'jump',
] as const;

export const AS3_DISCLAIMER_TEXT =
  'Super Mario Bros. Crossover is a nonprofit fan game created out of love for retro games. Please support the companies that made the games it is based on by buying their current products.';

export function advanceKonamiBuffer(
  buffer: string[],
  token: string,
  sequence: readonly string[] = KONAMI_CODE_SEQUENCE
): { matched: boolean; nextBuffer: string[] } {
  const next = [...buffer, token].slice(-sequence.length);
  if (next.length === sequence.length && sequence.every((code, idx) => code === next[idx])) {
    return { matched: true, nextBuffer: [] };
  }
  return { matched: false, nextBuffer: next };
}

export function stepCursor(index: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return ((index + delta) % count + count) % count;
}

/**
 * 2x6 CharacterSelectBox grid navigation matching AS3 CharacterSelectBox.as:
 * Row 0 (indices 0..5): Mario, Luigi, Link, Samus, Simon, Map Skin
 * Row 1 (indices 6..11): Mega Man, Bass, Bill, Ryu, Sophia, Random
 */
export function moveCharSelectGrid(
  currentIndex: number,
  dir: 'left' | 'right' | 'up' | 'down'
): number {
  const cols = 6;
  const rows = 2;
  const safe = Math.max(0, Math.min(CHAR_SELECT_GRID_ORDER.length - 1, currentIndex));
  const row = Math.floor(safe / cols);
  const col = safe % cols;

  if (dir === 'left') {
    return row * cols + ((col - 1 + cols) % cols);
  }
  if (dir === 'right') {
    return row * cols + ((col + 1) % cols);
  }
  const nextRow = (row + (dir === 'down' ? 1 : -1) + rows) % rows;
  return nextRow * cols + col;
}

export function isCharacterIdCell(cell: CharSelectCell): cell is CharacterId {
  return cell !== 'map_skin' && cell !== 'random';
}

export function pickRandomCharacter(
  exclude?: CharacterId,
  settings?: GameSettingsState
): CharacterId {
  const enabledPool = settings
    ? CHAR_ORDER.filter((c) => settings.enabledCharacters?.[c] ?? true)
    : [...CHAR_ORDER];
  const basePool = enabledPool.length > 0 ? enabledPool : [...CHAR_ORDER];
  const pool = exclude && basePool.length > 1 ? basePool.filter((c) => c !== exclude) : basePool;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function resolveEffectiveAudioVolumes(settings: GameSettingsState): { sfx: number; bgm: number } {
  return {
    sfx: settings.sfxEnabled ? settings.sfxVolume : 0,
    bgm: settings.bgmEnabled ? settings.bgmVolume : 0,
  };
}

export function resolveBackRouteForOptions(
  current: ScreenRoute,
  returnTarget: OptionsReturnTarget
): ScreenRoute {
  switch (current) {
    case 'options_buttons':
    case 'options_general':
    case 'options_sound':
    case 'options_skins':
    case 'options_cheats':
      return 'options';
    case 'options_more':
      return 'options_general';
    case 'options_classic_weapons':
      return 'options_more';
    case 'options_char_skin':
    case 'options_map_skin':
      return returnTarget === 'char_select' ? 'char_select' : 'options_skins';
    case 'options':
      return returnTarget === 'pause_menu' ? 'pause_menu' : 'start_menu';
    default:
      return returnTarget;
  }
}

export function unlockAllCheats(prev: CheatSettings): CheatSettings {
  return {
    ...prev,
    unlockedAll: true,
    levelSelectUnlocked: true,
  };
}

export function advanceTitleCamera(cameraX: number, worldWidth: number, dt: number, speedPxPerSec = 58): number {
  const maxCam = Math.max(0, worldWidth - SCREEN_WIDTH - 32);
  if (maxCam <= 0) return 0;
  const next = cameraX + speedPxPerSec * dt;
  return next >= maxCam ? 0 : next;
}

export function saveRunToStorage(run: SavedRunData): void {
  try {
    localStorage.setItem(STORAGE_SAVED_RUN, JSON.stringify(run));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedRunFromStorage(): SavedRunData | null {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_RUN);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedRunData;
    if (!parsed || !parsed.levelId || !parsed.character || !parsed.campaignId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const STORAGE_STAT_PROGRESS = 'smbc_stat_progress_v3';

export function loadStatProgress(): StatProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_STAT_PROGRESS);
    if (!raw) return { ...DEFAULT_STAT_PROGRESS, beatGameStatus: { ...DEFAULT_STAT_PROGRESS.beatGameStatus } };
    const parsed = JSON.parse(raw) as Partial<StatProgressState>;
    return {
      ...DEFAULT_STAT_PROGRESS,
      ...parsed,
      unlockedCheatKeys: Array.from(
        new Set([...DEFAULT_STAT_PROGRESS.unlockedCheatKeys, ...(parsed.unlockedCheatKeys || [])])
      ),
      beatGameStatus: {
        ...DEFAULT_STAT_PROGRESS.beatGameStatus,
        ...(parsed.beatGameStatus || {}),
      },
    };
  } catch {
    return { ...DEFAULT_STAT_PROGRESS, beatGameStatus: { ...DEFAULT_STAT_PROGRESS.beatGameStatus } };
  }
}

export function saveStatProgress(stats: StatProgressState): void {
  try {
    localStorage.setItem(STORAGE_STAT_PROGRESS, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function getNormalizedEnabledCharacters(settings: GameSettingsState): Record<CharacterId, boolean> {
  const base = {} as Record<CharacterId, boolean>;
  for (const cid of CHAR_ORDER) {
    base[cid] = settings.enabledCharacters?.[cid] ?? true;
  }
  return base;
}

export function getEnabledCharacterCount(settings: GameSettingsState): number {
  const map = getNormalizedEnabledCharacters(settings);
  return CHAR_ORDER.filter((c) => map[c]).length;
}

export function getDisabledCharSkinSet(settings: GameSettingsState, charId: CharacterId): Set<number> {
  return new Set(settings.disabledCharSkins?.[charId] ?? []);
}

export function getEnabledCharSkins(settings: GameSettingsState, charId: CharacterId): number[] {
  const disabled = getDisabledCharSkinSet(settings, charId);
  const all = CHAR_META[charId].defaultSkins.map((s) => s.skinNum);
  const enabled = all.filter((n) => !disabled.has(n));
  return enabled.length > 0 ? enabled : [all[0] ?? 0];
}

export function getDisabledMapSkinSet(settings: GameSettingsState): Set<number> {
  return new Set(settings.disabledMapSkins ?? [7]);
}

export function getEnabledMapSkins(settings: GameSettingsState): number[] {
  const disabled = getDisabledMapSkinSet(settings);
  const enabled = MAP_SKIN_SETS.map((s) => s.skinNum).filter((n) => !disabled.has(n));
  return enabled.length > 0 ? enabled : [0];
}

export type SkinPresetMode =
  | 'enable_all'
  | '8_bit'
  | '16_bit'
  | 'gameboy'
  | 'classic'
  | 'classic_16_bit'
  | 'sharp_x1'
  | 'atari';

/**
 * Exact AS3 `StatManager.enable*SkinsOnly` + `GraphicsManager.changeActiveSkins` preset filters.
 */
export function applySkinPresetFilter(
  prev: GameSettingsState,
  preset: SkinPresetMode
): GameSettingsState {
  const disabledCharSkins: Partial<Record<CharacterId, number[]>> = {};
  const disabledMapSkins: number[] = [];

  const isSkinAllowed = (consoleTag: string, skinNum: number, kind: 'char' | 'map'): boolean => {
    const tag = consoleTag.toUpperCase();
    const isGb = tag === 'GB' || tag === 'GBC';
    const is8Bit = tag === 'NES' || tag === '8B' || tag === 'SMS';
    const is16Bit = tag === 'SNES' || tag === '16B';
    const isAtari = tag === '2600';
    const isX1 = tag === 'X1' || tag === 'PC-88';
    const isInvisible = kind === 'map' && skinNum === 7;

    if (preset === 'enable_all') return !isInvisible;
    if (preset === '8_bit') return (is8Bit || isGb) && !isAtari && !isX1 && !isInvisible;
    if (preset === '16_bit') return is16Bit && !isAtari && !isInvisible;
    if (preset === 'gameboy') return isGb && !isAtari && !isX1 && !isInvisible;
    if (preset === 'classic') return skinNum === 0;
    if (preset === 'classic_16_bit') return skinNum === 1;
    if (preset === 'sharp_x1') return isX1 || (kind === 'map' && skinNum === 14);
    if (preset === 'atari') return isAtari || (kind === 'map' && skinNum === 8);
    return true;
  };

  for (const cid of CHAR_ORDER) {
    const skins = CHAR_META[cid].defaultSkins;
    const disabled = skins
      .filter((s) => !isSkinAllowed(s.consoleTag, s.skinNum, 'char'))
      .map((s) => s.skinNum);
    disabledCharSkins[cid] = disabled.length >= skins.length ? skins.slice(1).map((s) => s.skinNum) : disabled;
  }

  for (const m of MAP_SKIN_SETS) {
    if (!isSkinAllowed(m.consoleTag, m.skinNum, 'map')) {
      disabledMapSkins.push(m.skinNum);
    }
  }
  if (disabledMapSkins.length >= MAP_SKIN_SETS.length) {
    disabledMapSkins.shift();
  }

  const nextSettings: GameSettingsState = {
    ...prev,
    disabledCharSkins,
    disabledMapSkins,
    perCharSkin: { ...prev.perCharSkin },
  };

  // Ensure active hero & map skins are within enabled subset (GraphicsManager.changeActiveSkins)
  for (const cid of CHAR_ORDER) {
    const enabled = getEnabledCharSkins(nextSettings, cid);
    if (!enabled.includes(nextSettings.perCharSkin[cid] ?? 0)) {
      nextSettings.perCharSkin[cid] = enabled[0] ?? 0;
    }
  }
  const enabledMaps = getEnabledMapSkins(nextSettings);
  if (!enabledMaps.includes(nextSettings.mapSkin)) {
    nextSettings.mapSkin = enabledMaps[0] ?? 0;
  }

  return nextSettings;
}

export type CheatItemKey = keyof CheatSettings | 'levelSelect';

export function isCheatUnlocked(
  key: CheatItemKey,
  cheats: CheatSettings,
  stats: StatProgressState
): boolean {
  if (cheats.unlockedAll) return true;
  if (key === 'unlockedAll') return true;
  if (key === 'levelSelect' || key === 'levelSelectUnlocked') {
    return (
      cheats.levelSelectUnlocked ||
      stats.unlockedCheatKeys.includes('levelSelectUnlocked') ||
      stats.unlockedCheatKeys.includes('levelSelect' as keyof CheatSettings) ||
      (stats.beatGameStatus.smb === 'hard' &&
        stats.beatGameStatus.lostLevels === 'hard' &&
        stats.beatGameStatus.special === 'hard')
    );
  }
  if (
    key === 'classicSamus' ||
    key === 'classicScreenScroll' ||
    key === 'classicSimon' ||
    key === 'everyoneCanStomp'
  ) {
    return true;
  }
  return stats.unlockedCheatKeys.includes(key);
}

export function getLockedCheatUnlockMessage(
  key: CheatItemKey,
  stats: StatProgressState
): string {
  const T = STAT_UNLOCK_THRESHOLDS;
  switch (key) {
    case 'allHammerBros':
      return 'To unlock this cheat - \n\nBeat the Super Mario Bros. Special map set.';
    case 'allWeaponsPierce':
      return `To unlock this cheat - \n\nBeat the game once and defeat ${T.armoredDefeated} armored enemies.\n\nCurrent Count: ${stats.armoredEnemiesDefeated}`;
    case 'allGroundIsBricks':
      return 'To unlock this cheat - \n\nBeat the Super Mario Bros. map set.';
    case 'alwaysBreakBricks':
      return `To unlock this cheat - \n\nBeat the game once and break ${T.bricksBroken} bricks.\n\nCurrent Count: ${stats.bricksBroken}`;
    case 'bouncyPits':
      return `To unlock this cheat - \n\nBeat the game once and stomp ${T.enemiesStomped} enemies.\n\nCurrent Count: ${stats.enemiesStomped}`;
    case 'evilHammerBros':
      return `To unlock this cheat - \n\nDefeat ${T.hammerBrosDefeated} Hammer Bros.\n\nCurrent Count: ${stats.hammerBrosDefeated}`;
    case 'infiniteAmmo':
      return `To unlock this cheat - \n\nBeat the game once and collect ${T.ammoPickups} ammo pickups.\n\nCurrent Count: ${stats.ammoPickupsCollected}`;
    case 'infiniteLives':
      return 'To unlock this cheat - \n\nBeat the game without using a continue.';
    case 'infiniteTime':
      return 'To unlock this cheat - \n\nBeat any level.';
    case 'extraCheckpoints':
      return "To unlock this cheat - \n\nBeat Bowser's castle.";
    case 'waterMode':
      return `To unlock this cheat - \n\nBeat the game once and defeat ${T.cheepCheeps} cheep cheeps (fish).\n\nCurrent Count: ${stats.cheepCheepsDefeated}`;
    case 'invincible':
      return `To unlock this cheat - \n\nBeat the game once and defeat ${T.enemiesDefeated} enemies.\n\nCurrent Count: ${stats.enemiesDefeated}`;
    case 'levelSelect':
    case 'levelSelectUnlocked':
      return 'To unlock this cheat - \n\nBeat all map sets on hard.';
    default:
      return 'Keep playing to unlock this cheat.';
  }
}

export function applyStatDeltasAndEvaluateUnlocks(
  prev: StatProgressState,
  delta?: StatDelta,
  event?: {
    stageCleared?: boolean;
    isCastleGoal?: boolean;
    campaignBeaten?: 'smb' | 'lostLevels' | 'special';
    beatDifficulty?: GameSettingsState['difficulty'];
  }
): { next: StatProgressState; newlyUnlocked: Array<keyof CheatSettings> } {
  const next: StatProgressState = {
    ...prev,
    enemiesDefeated: prev.enemiesDefeated + (delta?.enemiesDefeated ?? 0),
    enemiesStomped: prev.enemiesStomped + (delta?.enemiesStomped ?? 0),
    cheepCheepsDefeated: prev.cheepCheepsDefeated + (delta?.cheepCheepsDefeated ?? 0),
    hammerBrosDefeated: prev.hammerBrosDefeated + (delta?.hammerBrosDefeated ?? 0),
    ammoPickupsCollected: prev.ammoPickupsCollected + (delta?.ammoPickupsCollected ?? 0),
    armoredEnemiesDefeated: prev.armoredEnemiesDefeated + (delta?.armoredEnemiesDefeated ?? 0),
    bricksBroken: prev.bricksBroken + (delta?.bricksBroken ?? 0),
    unlockedCheatKeys: [...prev.unlockedCheatKeys],
    beatGameStatus: { ...prev.beatGameStatus },
  };

  if (event?.campaignBeaten && event.beatDifficulty) {
    const rank: Record<StatProgressState['beatGameStatus']['smb'], number> = {
      none: 0,
      easy: 1,
      normal: 2,
      hard: 3,
    };
    const mapped: StatProgressState['beatGameStatus']['smb'] =
      event.beatDifficulty === 'hard'
        ? 'hard'
        : event.beatDifficulty === 'easy'
          ? 'easy'
          : 'normal';
    const cur = next.beatGameStatus[event.campaignBeaten] ?? 'none';
    if (rank[mapped] > rank[cur]) {
      next.beatGameStatus[event.campaignBeaten] = mapped;
    }
  }

  const hasBeatGameOnce =
    next.beatGameStatus.smb !== 'none' ||
    next.beatGameStatus.lostLevels !== 'none' ||
    next.beatGameStatus.special !== 'none';

  const T = STAT_UNLOCK_THRESHOLDS;
  const candidates: Array<keyof CheatSettings> = [];

  if (event?.stageCleared) {
    candidates.push('infiniteTime');
  }
  if (event?.isCastleGoal) {
    candidates.push('extraCheckpoints');
  }
  if (next.hammerBrosDefeated >= T.hammerBrosDefeated) {
    candidates.push('evilHammerBros');
  }
  if (event?.campaignBeaten) {
    if (event.campaignBeaten === 'smb') candidates.push('allGroundIsBricks');
    if (event.campaignBeaten === 'special') candidates.push('allHammerBros');
    if (next.continuesUsed === 0) candidates.push('infiniteLives');
    if (
      next.beatGameStatus.smb === 'hard' &&
      next.beatGameStatus.lostLevels === 'hard' &&
      next.beatGameStatus.special === 'hard'
    ) {
      candidates.push('levelSelectUnlocked');
    }
  }
  if (hasBeatGameOnce) {
    if (next.armoredEnemiesDefeated >= T.armoredDefeated) candidates.push('allWeaponsPierce');
    if (next.bricksBroken >= T.bricksBroken) candidates.push('alwaysBreakBricks');
    if (next.enemiesStomped >= T.enemiesStomped) candidates.push('bouncyPits');
    if (next.ammoPickupsCollected >= T.ammoPickups) candidates.push('infiniteAmmo');
    if (next.cheepCheepsDefeated >= T.cheepCheeps) candidates.push('waterMode');
    if (next.enemiesDefeated >= T.enemiesDefeated) candidates.push('invincible');
  }

  const newlyUnlocked: Array<keyof CheatSettings> = [];
  for (const key of candidates) {
    if (!next.unlockedCheatKeys.includes(key)) {
      next.unlockedCheatKeys.push(key);
      newlyUnlocked.push(key);
    }
  }

  return { next, newlyUnlocked };
}
